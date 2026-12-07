/**
 * Storage backends. In Claude (published artifact) data lives in the artifact's
 * shared database, so phone, laptop and Claude all see the same records.
 * Running locally (npm run dev) it falls back to this browser's localStorage.
 */
import { defaultExercises } from "../engine/session";
import { DEFAULT_SETTINGS, type CollectionName } from "./model";

export type Row = Record<string, unknown> & { id: string };

export interface Backend {
  mode: "cloud" | "local";
  subscribe(collection: CollectionName, next: (rows: Row[], confirmed: boolean) => void, error: (msg: string) => void): () => void;
  set(collection: CollectionName, id: string, data: Record<string, unknown>): Promise<void>;
  /** Merge fields into a document, creating it if missing. */
  merge(collection: CollectionName, id: string, data: Record<string, unknown>): Promise<void>;
  remove(collection: CollectionName, id: string): Promise<void>;
  /**
   * Read the document, change it and write it back, one at a time per document. Used where two quick writes
   * from stale copies would overwrite each other (settings). Fields left undefined are removed.
   */
  update(collection: CollectionName, id: string, fn: (current: Record<string, unknown> | undefined) => Record<string, unknown>): Promise<void>;
}

// ---------- minimal typing of the artifact runtime ----------

interface DbError { code: string; message: string }
interface DocSnap { id: string; exists: boolean; data(): Record<string, unknown> | undefined }
interface QuerySnap { docs: DocSnap[]; metadata: { fromCache: boolean } }
interface DocRef {
  get(): Promise<DocSnap>;
  set(d: Record<string, unknown>): Promise<void>;
  update(d: Record<string, unknown>): Promise<void>;
  delete(): Promise<void>;
}
interface CollRef {
  doc(id: string): DocRef;
  onSnapshot(next: (s: QuerySnap) => void, error: (e: DbError) => void): () => void;
}
export interface ArtifactDb { collection(path: string): CollRef }

declare global {
  interface Window {
    claude?: { use(name: string): Promise<unknown> };
  }
}

/** Serialize writes per document (the store wants one write at a time per doc). */
function queue() {
  const tails = new Map<string, Promise<unknown>>();
  return <T>(key: string, job: () => Promise<T>): Promise<T> => {
    const prev = tails.get(key) ?? Promise.resolve();
    const run = prev.catch(() => {}).then(job);
    tails.set(key, run);
    run.finally(() => {
      if (tails.get(key) === run) tails.delete(key);
    }).catch(() => {});
    return run;
  };
}

function clean(data: Record<string, unknown>): Record<string, unknown> {
  // The store takes plain JSON: drop undefined fields and the id.
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) if (v !== undefined && k !== "id") out[k] = v;
  return JSON.parse(JSON.stringify(out));
}

export function cloudBackend(db: ArtifactDb): Backend {
  const serial = queue();
  // A dropped connection gets three more tries over about 15 s (it used to get one after a second).
  const withRetry = async (fn: () => Promise<void>) => {
    for (let attempt = 0; ; attempt++) {
      try {
        return await fn();
      } catch (e) {
        if ((e as DbError)?.code !== "unavailable" || attempt >= 3) throw e;
        await new Promise((r) => setTimeout(r, [1000, 4000, 10_000][attempt] + Math.random() * 500));
      }
    }
  };
  return {
    mode: "cloud",
    subscribe(collection, next, error) {
      return db.collection(collection).onSnapshot(
        (snap) =>
          next(
            snap.docs.filter((d) => d.exists).map((d) => ({ ...(d.data() ?? {}), id: d.id })),
            !snap.metadata.fromCache
          ),
        (e) => error(dbMessage(e))
      );
    },
    set(collection, id, data) {
      return serial(`${collection}/${id}`, () => withRetry(() => db.collection(collection).doc(id).set(clean(data))));
    },
    merge(collection, id, data) {
      return serial(`${collection}/${id}`, () =>
        withRetry(async () => {
          const ref = db.collection(collection).doc(id);
          const snap = await ref.get();
          if (snap.exists) await ref.update(clean(data));
          else await ref.set(clean(data));
        })
      );
    },
    remove(collection, id) {
      return serial(`${collection}/${id}`, () => withRetry(() => db.collection(collection).doc(id).delete()));
    },
    update(collection, id, fn) {
      return serial(`${collection}/${id}`, () =>
        withRetry(async () => {
          const ref = db.collection(collection).doc(id);
          const snap = await ref.get();
          await ref.set(clean(fn(snap.exists ? snap.data() : undefined)));
        })
      );
    },
  };
}

export function dbMessage(e: unknown): string {
  const code = (e as DbError)?.code;
  switch (code) {
    case "quota_exceeded":
      return "The database is full. Export a backup and delete old logs.";
    case "resource_exhausted":
      return "Too many changes at once. Wait a moment and try again.";
    case "revoked":
      return "Access to this app's data ended. Reopen it in Claude.";
    case "invalid_argument":
      return "That change wasn't allowed. You may only have view access.";
    default:
      return "Couldn't reach your data. Check your connection.";
  }
}

// ---------- local fallback ----------

const LOCAL_PREFIX = "garage-log:v2:";

export function localBackend(): Backend {
  const listeners = new Map<CollectionName, Set<(rows: Row[], confirmed: boolean) => void>>();
  const read = (c: CollectionName): Record<string, Row> => {
    try {
      return JSON.parse(localStorage.getItem(LOCAL_PREFIX + c) ?? "{}");
    } catch {
      return {};
    }
  };
  const write = (c: CollectionName, map: Record<string, Row>) => {
    // A failed write (quota, private mode) throws, so the screen shows the error instead of looking saved.
    localStorage.setItem(LOCAL_PREFIX + c, JSON.stringify(map));
    const rows = Object.values(map);
    listeners.get(c)?.forEach((fn) => fn(rows, true));
  };

  // First run on this device: starter exercises and settings.
  if (!localStorage.getItem(LOCAL_PREFIX + "exercises")) {
    write("exercises", Object.fromEntries(defaultExercises().map((e) => [e.id, e as unknown as Row])));
  }
  if (!localStorage.getItem(LOCAL_PREFIX + "settings")) {
    write("settings", { app: { ...DEFAULT_SETTINGS } as unknown as Row });
  }

  return {
    mode: "local",
    subscribe(collection, next) {
      if (!listeners.has(collection)) listeners.set(collection, new Set());
      listeners.get(collection)!.add(next);
      queueMicrotask(() => next(Object.values(read(collection)), true));
      return () => listeners.get(collection)?.delete(next);
    },
    async set(collection, id, data) {
      const map = read(collection);
      map[id] = { ...(clean(data) as Row), id };
      write(collection, map);
    },
    async merge(collection, id, data) {
      const map = read(collection);
      map[id] = { ...(map[id] ?? {}), ...(clean(data) as Row), id };
      write(collection, map);
    },
    async remove(collection, id) {
      const map = read(collection);
      delete map[id];
      write(collection, map);
    },
    async update(collection, id, fn) {
      const map = read(collection);
      map[id] = { ...(clean(fn(map[id])) as Row), id };
      write(collection, map);
    },
  };
}

// ---------- connection ----------

export interface Runtime {
  backend: Backend;
  mcp: McpLike | null;
  user: UserLike | null;
  /** Claude inside the app (artifact `sample` capability), or null outside Claude / not granted. */
  sample?: SampleLike | null;
  /** Why the app is on local storage, if it is. */
  localReason?: string;
}

export interface McpLike {
  callTool(server: string, tool: string, input?: unknown): Promise<{ payload?: unknown }>;
}
export interface SampleLike {
  (input: string, opts?: { images?: Blob[]; modelTier?: "quick" | "default" | "complex"; cache?: boolean }): Promise<{ text: string; truncated?: boolean }>;
  json(input: string, opts?: { images?: Blob[]; modelTier?: "quick" | "default" | "complex"; cache?: boolean }): Promise<unknown>;
  limits?(): Promise<{ images?: boolean }>;
}
export interface UserLike {
  me(): Promise<{ id: string | null; name: string; avatarUrl: string; isOwner: boolean }>;
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([p, new Promise<null>((r) => setTimeout(() => r(null), ms))]);
}

async function waitForClaude(ms: number): Promise<Window["claude"] | undefined> {
  const start = Date.now();
  while (Date.now() - start < ms) {
    if (typeof window.claude?.use === "function") return window.claude;
    await new Promise((r) => setTimeout(r, 50));
  }
  return window.claude;
}

const TIMED_OUT = Symbol("timed out");

/** Resolves to the value, or TIMED_OUT if it takes longer than `ms` (the promise keeps running). */
function within<T>(p: Promise<T>, ms: number): Promise<T | typeof TIMED_OUT> {
  return Promise.race([p, new Promise<typeof TIMED_OUT>((r) => setTimeout(() => r(TIMED_OUT), ms))]);
}

const isLocalDev = () => typeof location !== "undefined" && /^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])$/.test(location.hostname);

export async function connect(): Promise<Runtime> {
  // Only `npm run dev` on this machine runs without Claude; hosted, a slow start waits instead of going local.
  const claude = await waitForClaude(isLocalDev() ? 1500 : 15_000);
  if (!claude) return { backend: localBackend(), mcp: null, user: null, localReason: "dev" };

  const dbP = claude.use("db").catch(() => null);
  const [first, mcp, user, sample] = await Promise.all([
    within(dbP, 10_000),
    withTimeout(claude.use("mcp").catch(() => null), 10_000),
    withTimeout(claude.use("user").catch(() => null), 10_000),
    withTimeout(claude.use("sample").catch(() => null), 10_000),
  ]);
  // A slow database is not a missing one: keep waiting (the app says "Still loading") rather than switching to
  // phone-only storage, where logs would never reach Claude, the laptop or the Sheet (audit, Dec 2026).
  const db = first === TIMED_OUT ? await dbP : first;
  if (!db) {
    return {
      backend: localBackend(),
      mcp: mcp as McpLike | null,
      user: user as UserLike | null,
      sample: sample as SampleLike | null,
      localReason: "signed-out",
    };
  }
  return { backend: cloudBackend(db as ArtifactDb), mcp: mcp as McpLike | null, user: user as UserLike | null, sample: sample as SampleLike | null };
}
