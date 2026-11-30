/** Brand pieces shared across screens (see claude/garage-log-brand.md). */

/** The mark: pull-up bar over garage-door panels in a rounded square. */
export function Mark({ size = 28, variant = "amber" }: { size?: number; variant?: "amber" | "dark" | "chalk" }) {
  const bg = variant === "amber" ? "#F2B33D" : variant === "dark" ? "#121316" : "#F1EEE6";
  const ink = variant === "dark" ? "#F2B33D" : "#121316";
  return (
    <svg width={size} height={size} viewBox="0 0 112 112" aria-hidden="true">
      <rect x="4" y="4" width="104" height="104" rx="22" fill={bg} />
      <rect x="22" y="26" width="68" height="7" rx="3.5" fill={ink} />
      <rect x="30" y="33" width="5" height="16" fill={ink} />
      <rect x="77" y="33" width="5" height="16" fill={ink} />
      <rect x="22" y="58" width="68" height="5" rx="2.5" fill={ink} />
      <rect x="22" y="70" width="68" height="5" rx="2.5" fill={ink} />
      <rect x="22" y="82" width="68" height="5" rx="2.5" fill={ink} />
    </svg>
  );
}

export type Quality = "strength" | "gymnastics" | "mobility" | "power" | "speed" | "cardio" | "endurance";

/** Training qualities a plan area counts toward. Areas that aren't training (Review, Race, Plan, App) have none. */
const AREA_QUALITIES: Record<string, Quality[]> = {
  Strength: ["strength"],
  Run: ["endurance"],
  Morning: ["mobility"],
  Mobility: ["mobility"],
};

/** Plain labels for the non-training areas. */
const AREA_TAG: Record<string, string> = {
  Review: "Review",
  Race: "Race",
  Plan: "Plan",
  App: "App",
};

export function qualitiesFor(area: string, title = ""): Quality[] {
  const base = AREA_QUALITIES[area] ?? [];
  const extra: Quality[] = [];
  if (/ring|handstand|l-sit|skill|muscle-up/i.test(title) && !base.includes("gymnastics")) extra.push("gymnastics");
  if (/sprint|stride|interval/i.test(title) && area === "Run") extra.push("speed");
  if (/jump|plyo|explosive/i.test(title)) extra.push("power");
  return [...base, ...extra];
}

/** Mono label + small square. The label always shows; the color is only a hint. */
export function QualityTag({ quality }: { quality: Quality }) {
  return <span className={`tag q-${quality}`}>{quality}</span>;
}

/** All tags for a plan item: its qualities, or a plain area label for non-training items. */
export function AreaTags({ area, title, extra }: { area: string; title?: string; extra?: string[] }) {
  const qs = qualitiesFor(area, title);
  return (
    <span className="tags">
      {qs.length > 0 ? qs.map((q) => <QualityTag key={q} quality={q} />) : <span className="tag plain">{AREA_TAG[area] ?? area}</span>}
      {extra?.map((e) => (
        <span key={e} className="tag plain">{e}</span>
      ))}
    </span>
  );
}

/** Label on anything Claude produced that you haven't approved. */
export function ClaudeLabel({ children = "Claude" }: { children?: string }) {
  return <span className="claude-label">{children}</span>;
}
