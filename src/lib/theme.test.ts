import { describe, expect, it } from "vitest";
import { applyTheme, readTheme, THEME_KEY } from "./theme";

function mem(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
}

function fakeDoc() {
  const meta = { content: "#121316", setAttribute(_: string, v: string) { this.content = v; } };
  const doc = { documentElement: { dataset: {} as Record<string, string> }, querySelector: () => meta };
  return { doc: doc as unknown as Document, html: doc.documentElement, meta };
}

describe("theme", () => {
  it("defaults to Garage Bold", () => {
    expect(readTheme(mem())).toBe("garage");
    expect(readTheme(mem({ [THEME_KEY]: "neon" }))).toBe("garage");
    expect(readTheme({ getItem: () => { throw new Error("blocked"); } })).toBe("garage");
  });

  it("reads a saved choice", () => {
    expect(readTheme(mem({ [THEME_KEY]: "daylight" }))).toBe("daylight");
  });

  it("applies to the page, the browser bar colour and storage", () => {
    const { doc, html, meta } = fakeDoc();
    const s = mem();
    applyTheme("daylight", doc, s);
    expect(html.dataset.theme).toBe("daylight");
    expect(meta.content).toBe("#F3F4F1");
    expect(s.m.get(THEME_KEY)).toBe("daylight");
  });

  it("still applies when storage throws", () => {
    const { doc, html } = fakeDoc();
    applyTheme("calm", doc, { setItem: () => { throw new Error("full"); } });
    expect(html.dataset.theme).toBe("calm");
  });
});
