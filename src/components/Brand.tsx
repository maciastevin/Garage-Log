/** Brand pieces shared across screens (see claude/garage-log-brand.md). */
import { QUALITY_LABEL, type Quality } from "../engine/qualities";

/** The mark: pull-up bar over garage-door panels in a rounded square. */
export function Mark({ size = 28, variant = "amber" }: { size?: number; variant?: "amber" | "dark" | "chalk" }) {
  // amber follows the theme accent (DESIGN.md §10); dark and chalk are fixed brand colours
  const bg = variant === "amber" ? "var(--accent)" : variant === "dark" ? "#121316" : "#F1EEE6";
  const ink = variant === "amber" ? "var(--accent-ink)" : variant === "dark" ? "#F2B33D" : "#121316";
  return (
    <svg width={size} height={size} viewBox="0 0 112 112" aria-hidden="true">
      <rect x="4" y="4" width="104" height="104" rx="22" style={{ fill: bg }} />
      <rect x="22" y="26" width="68" height="7" rx="3.5" style={{ fill: ink }} />
      <rect x="30" y="33" width="5" height="16" style={{ fill: ink }} />
      <rect x="77" y="33" width="5" height="16" style={{ fill: ink }} />
      <rect x="22" y="58" width="68" height="5" rx="2.5" style={{ fill: ink }} />
      <rect x="22" y="70" width="68" height="5" rx="2.5" style={{ fill: ink }} />
      <rect x="22" y="82" width="68" height="5" rx="2.5" style={{ fill: ink }} />
    </svg>
  );
}

export type { Quality } from "../engine/qualities";

/** Plain labels for the non-training areas. */
const AREA_TAG: Record<string, string> = { Review: "Review", Race: "Race", Plan: "Plan", App: "App" };

/** Mono label + small square. The label always shows; the color is only a hint. */
export function QualityTag({ quality }: { quality: Quality }) {
  return <span className={`tag q-${quality}`}>{QUALITY_LABEL[quality] ?? quality}</span>;
}

/** Quality tags (from data, GL-1); a plain area label for non-training items; plus extra plain labels. */
export function Tags({ qualities, area, extra }: { qualities: Quality[]; area?: string; extra?: string[] }) {
  return (
    <span className="tags">
      {qualities.length > 0
        ? qualities.map((q) => <QualityTag key={q} quality={q} />)
        : area && <span className="tag plain">{AREA_TAG[area] ?? area}</span>}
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
