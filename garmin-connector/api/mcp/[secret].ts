/**
 * MCP endpoint: https://<project>.vercel.app/api/mcp/<CONNECTOR_SECRET>
 * The secret in the path is the only gate, so keep the URL private (it lives in your claude.ai connector settings).
 */
import { timingSafeEqual } from "node:crypto";
import { handleBody } from "../../lib/mcp.js";

function secretOk(request: Request): boolean {
  const expected = process.env.CONNECTOR_SECRET ?? "";
  let given: string;
  try {
    given = decodeURIComponent(new URL(request.url).pathname.split("/").filter(Boolean).pop() ?? "");
  } catch {
    return false; // badly encoded address
  }
  if (expected.length < 24) return false; // refuse to run with a weak or missing secret
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

export async function POST(request: Request): Promise<Response> {
  if (!secretOk(request)) return json({ error: "not found" }, 404);
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400);
  }
  const out = await handleBody(body, { apiKey: process.env.GARMIN_API_KEY });
  return out === null ? new Response(null, { status: 202 }) : json(out);
}

/** No server-to-client stream: this server only answers requests. */
export function GET(request: Request): Response {
  if (!secretOk(request)) return json({ error: "not found" }, 404);
  return new Response(null, { status: 405, headers: { Allow: "POST" } });
}

export function DELETE(request: Request): Response {
  return GET(request);
}
