import type { McpLike } from "../data/backend";
import { DRIVE } from "./mcp";

export const PHOTOS_FOLDER = "Garage Log Photos";

/** Shrink a camera photo to a JPEG at most `max` px on the long side (keeps uploads small). */
export async function shrinkImage(file: Blob, max = 1280, quality = 0.82): Promise<Blob> {
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) return file;
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale);
  const h = Math.round(bmp.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  canvas.getContext("2d")?.drawImage(bmp, 0, 0, w, h);
  bmp.close?.();
  return await new Promise<Blob>((res) => canvas.toBlob((b) => res(b ?? file), "image/jpeg", quality));
}

export async function blobToBase64(b: Blob): Promise<string> {
  const buf = new Uint8Array(await b.arrayBuffer());
  let bin = "";
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(bin);
}

export function base64ToBlob(b64: string, type = "image/jpeg"): Blob {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return new Blob([out], { type });
}

function findId(p: unknown): string | null {
  if (!p || typeof p !== "object") return null;
  const o = p as Record<string, unknown>;
  if (typeof o.id === "string") return o.id;
  for (const k of Object.keys(o)) {
    const v = o[k];
    if (v && typeof v === "object" && !Array.isArray(v)) {
      const inner = findId(v);
      if (inner) return inner;
    }
  }
  return null;
}

/** First string that looks like base64 content in a download payload. */
function findBase64(p: unknown): string | null {
  if (!p || typeof p !== "object") return null;
  const o = p as Record<string, unknown>;
  for (const k of ["blob", "base64Content", "content", "data", "contentBase64"]) {
    if (typeof o[k] === "string" && (o[k] as string).length > 100) return o[k] as string;
  }
  for (const v of Object.values(o)) {
    if (v && typeof v === "object") {
      const inner = findBase64(v);
      if (inner) return inner;
    }
  }
  return null;
}

/** The "Garage Log Photos" folder: reuse the saved id, else find it by name, else create it. */
export async function ensurePhotosFolder(mcp: McpLike, savedId?: string): Promise<string> {
  if (savedId) return savedId;
  const found = await mcp.callTool(DRIVE, "search_files", {
    query: `title = '${PHOTOS_FOLDER}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
    excludeContentSnippets: true,
    pageSize: 1,
  });
  const files = (found.payload as { files?: { id?: string }[] } | undefined)?.files;
  if (files?.[0]?.id) return files[0].id;
  const made = await mcp.callTool(DRIVE, "create_file", { title: PHOTOS_FOLDER, contentMimeType: "application/vnd.google-apps.folder" });
  const id = findId(made.payload);
  if (!id) throw { code: "tool_error", message: "Drive made the folder but didn't return its id." };
  return id;
}

/** Upload one JPEG into the folder; returns the Drive file id. */
export async function uploadPhoto(mcp: McpLike, folderId: string, title: string, jpeg: Blob): Promise<string> {
  const res = await mcp.callTool(DRIVE, "create_file", {
    title,
    parentId: folderId,
    base64Content: await blobToBase64(jpeg),
    contentMimeType: "image/jpeg",
    disableConversionToGoogleType: true,
  });
  const id = findId(res.payload);
  if (!id) throw { code: "tool_error", message: "Drive saved the photo but didn't return its id." };
  return id;
}

const cache = new Map<string, Promise<Blob>>();
/** Download a photo from Drive (memoized for this session). */
export function loadPhoto(mcp: McpLike, fileId: string): Promise<Blob> {
  let p = cache.get(fileId);
  if (!p) {
    p = mcp.callTool(DRIVE, "download_file_content", { fileId }).then((r) => {
      // The tool answers with a file resource ({resource: {blob, mimeType}}); look anywhere in the result.
      const b64 = findBase64(r);
      if (!b64) throw { code: "tool_error", message: "Drive returned no image." };
      return base64ToBlob(b64);
    });
    p.catch(() => cache.delete(fileId));
    cache.set(fileId, p);
  }
  return p;
}

export const driveViewUrl = (fileId: string) => `https://drive.google.com/file/d/${encodeURIComponent(fileId)}/view`;
