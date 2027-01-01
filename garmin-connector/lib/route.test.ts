import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { GET, POST } from "../api/mcp/[secret]";

declare const process: { env: Record<string, string | undefined> };
const SECRET = "test-only-secret-0123456789";
const post = (path: string) => POST(new Request(`https://x.test/api/mcp/${path}`, { method: "POST", body: '{"jsonrpc":"2.0","id":1,"method":"ping"}' }));

describe("connector address", () => {
  const before = process.env.CONNECTOR_SECRET;
  beforeEach(() => void (process.env.CONNECTOR_SECRET = SECRET));
  afterEach(() => {
    if (before === undefined) delete process.env.CONNECTOR_SECRET;
    else process.env.CONNECTOR_SECRET = before;
  });

  it("answers only the right secret", async () => {
    expect((await post(SECRET)).status).toBe(200);
    expect((await post("wrong")).status).toBe(404);
    expect((await post(SECRET.replace("9", "8"))).status).toBe(404);
    expect(GET(new Request("https://x.test/api/mcp/wrong")).status).toBe(404);
  });
  it("says not found to a badly encoded address", async () => {
    expect((await post("%E0%A4%A")).status).toBe(404);
  });
  it("refuses to run with a short or missing secret", async () => {
    process.env.CONNECTOR_SECRET = "short";
    expect((await post("short")).status).toBe(404);
    delete process.env.CONNECTOR_SECRET;
    expect((await post("")).status).toBe(404);
  });
});
