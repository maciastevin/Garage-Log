/**
 * A minimal, stateless MCP server over Streamable HTTP (JSON responses only).
 * Tools: garmin_recent_runs, garmin_recent_activities. Enough for claude.ai custom connectors and the Garage Log page.
 */
import { recentActivities, recentRuns } from "./garmin.js";

export const SERVER_INFO = { name: "garage-log-garmin", version: "0.1.0" };
export const TOOL = "garmin_recent_runs";
export const ACTIVITIES_TOOL = "garmin_recent_activities";

const TOOLS = [
  {
    name: TOOL,
    title: "Recent Garmin runs",
    description:
      "Runs recorded on the user's Garmin in the last N days (default 14, max 60), newest first: date, title, distance in miles, duration in minutes, average heart rate. Read-only.",
    inputSchema: {
      type: "object",
      properties: { days: { type: "integer", minimum: 1, maximum: 60, description: "How many days back (default 14)." } },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  {
    name: ACTIVITIES_TOOL,
    title: "Recent Garmin activities",
    description:
      "Every activity on the user's Garmin in the last N days (default 14, max 60), newest first: type (strength_training, running, yoga, walking…), date, title, elapsed and moving minutes, distance in miles, average and max heart rate, calories. Read-only.",
    inputSchema: {
      type: "object",
      properties: { days: { type: "integer", minimum: 1, maximum: 60, description: "How many days back (default 14)." } },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
];

type Rpc = { jsonrpc: "2.0"; id?: string | number | null; method: string; params?: Record<string, unknown> };
type Deps = { apiKey: string | undefined; fetchImpl?: typeof fetch; now?: () => Date };

const ok = (id: Rpc["id"], result: unknown) => ({ jsonrpc: "2.0", id, result });
const fail = (id: Rpc["id"], code: number, message: string) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

export async function handleRpc(msg: Rpc, deps: Deps): Promise<object | null> {
  if (!msg || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") return fail(msg?.id, -32600, "Invalid request");
  if (msg.id === undefined) return null; // notification: nothing to answer
  switch (msg.method) {
    case "initialize":
      return ok(msg.id, {
        protocolVersion: typeof msg.params?.protocolVersion === "string" ? msg.params.protocolVersion : "2025-06-18",
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVER_INFO,
        instructions: "Reads the user's own Garmin activities for Garage Log. Read-only.",
      });
    case "ping":
      return ok(msg.id, {});
    case "tools/list":
      return ok(msg.id, { tools: TOOLS });
    case "tools/call": {
      const name = msg.params?.name;
      if (name !== TOOL && name !== ACTIVITIES_TOOL) return fail(msg.id, -32602, `Unknown tool: ${String(name)}`);
      const args = (msg.params?.arguments ?? {}) as { days?: unknown };
      const days = Math.min(60, Math.max(1, Math.round(Number(args.days ?? 14)) || 14));
      if (!deps.apiKey) {
        return ok(msg.id, { isError: true, content: [{ type: "text", text: "GARMIN_API_KEY is not set on the connector." }] });
      }
      try {
        const now = deps.now?.() ?? new Date();
        const result =
          name === ACTIVITIES_TOOL
            ? { activities: await recentActivities(deps.apiKey, days, deps.fetchImpl ?? fetch, now), days, fetchedAt: now.toISOString() }
            : { runs: await recentRuns(deps.apiKey, days, deps.fetchImpl ?? fetch, now), days, fetchedAt: now.toISOString() };
        return ok(msg.id, { content: [{ type: "text", text: JSON.stringify(result) }], structuredContent: result });
      } catch (e) {
        return ok(msg.id, { isError: true, content: [{ type: "text", text: e instanceof Error ? e.message : "Garmin request failed." }] });
      }
    }
    default:
      return fail(msg.id, -32601, `Method not found: ${msg.method}`);
  }
}

export async function handleBody(body: unknown, deps: Deps): Promise<object | object[] | null> {
  if (Array.isArray(body)) {
    const out = (await Promise.all(body.map((m) => handleRpc(m as Rpc, deps)))).filter((r): r is object => r !== null);
    return out.length ? out : null;
  }
  return handleRpc(body as Rpc, deps);
}
