/**
 * Appearance trial (Dec 2026): three looks from the redesign canvas, chosen per device in Settings.
 * Only tokens change (colour, type, radius, tab bar); layouts are shared. See DESIGN.md §10.
 */
export type ThemeId = "garage" | "calm" | "daylight";

export const THEMES: { id: ThemeId; name: string; themeColor: string }[] = [
  { id: "garage", name: "Garage Bold", themeColor: "#121316" },
  { id: "calm", name: "Calm Signal", themeColor: "#101418" },
  { id: "daylight", name: "Daylight", themeColor: "#F3F4F1" },
];

export const THEME_KEY = "garage-log:theme";

export function isThemeId(v: unknown): v is ThemeId {
  return THEMES.some((t) => t.id === v);
}

/** Saved choice, or Garage Bold when nothing is saved or storage is blocked. */
export function readTheme(storage: Pick<Storage, "getItem"> | undefined = safeStorage()): ThemeId {
  try {
    const v = storage?.getItem(THEME_KEY);
    return isThemeId(v) ? v : "garage";
  } catch {
    return "garage";
  }
}

/** Sets the look on the page and remembers it on this device. Storage errors are ignored. */
export function applyTheme(id: ThemeId, doc: Document = document, storage: Pick<Storage, "setItem"> | undefined = safeStorage()): void {
  doc.documentElement.dataset.theme = id;
  const meta = doc.querySelector('meta[name="theme-color"]');
  meta?.setAttribute("content", THEMES.find((t) => t.id === id)!.themeColor);
  try {
    storage?.setItem(THEME_KEY, id);
  } catch {
    /* private mode or blocked storage: the look still applies until reload */
  }
}

function safeStorage(): Storage | undefined {
  try {
    return typeof localStorage === "undefined" ? undefined : localStorage;
  } catch {
    return undefined;
  }
}
