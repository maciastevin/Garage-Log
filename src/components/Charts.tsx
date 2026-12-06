import { formatNum } from "../lib/units";
import { useState } from "react";
import { formatDay } from "../engine/dates";

/** Series colors validated for the dark surface (dataviz palette, slots 1–2). */
/** Chalk for the headline series, Endurance blue for the second; they differ in lightness, not hue alone. */
export const SERIES = ["var(--series-1)", "var(--series-2)"];

export interface ChartPoint {
  x: string; // YYYY-MM-DD or category
  y: number;
  label: string;
}

const W = 600;
const H = 200;
const PAD = { l: 36, r: 12, t: 12, b: 26 };

function ticks(min: number, max: number, n = 4): number[] {
  if (min === max) return [min];
  const step = (max - min) / n;
  const mag = Math.pow(10, Math.floor(Math.log10(step)));
  const nice = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= step) ?? step;
  const out: number[] = [];
  for (let v = Math.ceil(min / nice) * nice; v <= max + 1e-9; v += nice) out.push(Math.round(v * 100) / 100);
  return out;
}

/** Line chart over dates. One axis; each series one colour; hover readout. */
export function LineChart({
  series,
  unit,
  title,
}: {
  series: { name: string; points: ChartPoint[] }[];
  unit: string;
  title: string;
}) {
  const [hover, setHover] = useState<{ s: number; i: number } | null>(null);
  const all = series.flatMap((s) => s.points);
  if (all.length === 0) return <p className="muted empty-chart">No data yet.</p>;

  const dates = [...new Set(all.map((p) => p.x))].sort();
  const x0 = Date.parse(dates[0]);
  const x1 = Date.parse(dates[dates.length - 1]);
  const ys = all.map((p) => p.y);
  let yMin = Math.min(...ys);
  let yMax = Math.max(...ys);
  if (yMin === yMax) {
    yMin = Math.max(0, yMin - 1);
    yMax = yMax + 1;
  }
  const padY = (yMax - yMin) * 0.1;
  yMin = Math.max(0, yMin - padY);
  yMax += padY;
  const sx = (x: string) => (x1 === x0 ? (PAD.l + W - PAD.r) / 2 : PAD.l + ((Date.parse(x) - x0) / (x1 - x0)) * (W - PAD.l - PAD.r));
  const sy = (y: number) => H - PAD.b - ((y - yMin) / (yMax - yMin)) * (H - PAD.t - PAD.b);
  const yt = ticks(yMin, yMax);
  const xt = dates.length <= 4 ? dates : [dates[0], dates[Math.floor(dates.length / 2)], dates[dates.length - 1]];
  const h = hover ? series[hover.s].points[hover.i] : null;

  return (
    <figure className="chart">
      {series.length > 1 && (
        <div className="legend">
          {series.map((s, i) => (
            <span key={s.name}>
              <i style={{ background: SERIES[i] }} />
              {s.name}
            </span>
          ))}
        </div>
      )}
      <div className="readout" aria-live="polite">
        {h ? `${formatDay(h.x)} · ${h.label}` : `Tap a point · ${unit}`}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title} onMouseLeave={() => setHover(null)}>
        {yt.map((v) => (
          <g key={v}>
            <line x1={PAD.l} x2={W - PAD.r} y1={sy(v)} y2={sy(v)} className="grid" />
            <text x={PAD.l - 6} y={sy(v) + 4} className="axis" textAnchor="end">
              {v}
            </text>
          </g>
        ))}
        {xt.map((d, i) => (
          <text key={d} x={sx(d)} y={H - 6} className="axis" textAnchor={xt.length === 1 ? "middle" : i === 0 ? "start" : i === xt.length - 1 ? "end" : "middle"}>
            {formatDay(d, false)}
          </text>
        ))}
        {series.map((s, si) => {
          const pts = [...s.points].sort((a, b) => a.x.localeCompare(b.x));
          return (
            <g key={s.name}>
              {pts.length > 1 && (
                <polyline
                  fill="none"
                  style={{ stroke: SERIES[si] }}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  points={pts.map((p) => `${sx(p.x)},${sy(p.y)}`).join(" ")}
                />
              )}
              {s.points.map((p, i) => (
                <g key={i} onMouseEnter={() => setHover({ s: si, i })} onClick={() => setHover({ s: si, i })}>
                  <circle cx={sx(p.x)} cy={sy(p.y)} r={14} fill="transparent" />
                  <circle
                    cx={sx(p.x)}
                    cy={sy(p.y)}
                    r={hover?.s === si && hover.i === i ? 6 : 4}
                    style={{ fill: SERIES[si] }}
                    stroke="var(--surface)"
                    strokeWidth={2}
                  />
                </g>
              ))}
            </g>
          );
        })}
      </svg>
      <details className="table-view">
        <summary>Show as table</summary>
        <table>
          <thead>
            <tr><th>Date</th>{series.length > 1 && <th>Series</th>}<th>Value</th></tr>
          </thead>
          <tbody>
            {series.flatMap((s) =>
              s.points.map((p, i) => (
                <tr key={s.name + i}>
                  <td>{p.x}</td>{series.length > 1 && <td>{s.name}</td>}<td>{p.label}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

/** Vertical bars, one series, baseline at zero. */
export function BarChart({ points, unit, title }: { points: ChartPoint[]; unit: string; title: string }) {
  const [hover, setHover] = useState<number | null>(null);
  if (points.length === 0) return <p className="muted empty-chart">No data yet.</p>;
  const max = Math.max(1, ...points.map((p) => p.y));
  const yt = ticks(0, max);
  const top = Math.max(max, yt[yt.length - 1]);
  const bw = (W - PAD.l - PAD.r) / points.length;
  const sy = (y: number) => H - PAD.b - (y / top) * (H - PAD.t - PAD.b);
  const h = hover != null ? points[hover] : null;
  return (
    <figure className="chart">
      <div className="readout" aria-live="polite">{h ? `Week of ${formatDay(h.x, false)} · ${h.label}` : `Tap a bar · ${unit}`}</div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title} onMouseLeave={() => setHover(null)}>
        {yt.map((v) => (
          <g key={v}>
            <line x1={PAD.l} x2={W - PAD.r} y1={sy(v)} y2={sy(v)} className="grid" />
            <text x={PAD.l - 6} y={sy(v) + 4} className="axis" textAnchor="end">{v}</text>
          </g>
        ))}
        {points.map((p, i) => {
          const x = PAD.l + i * bw + 1;
          const w = Math.max(2, bw - 2);
          const y = sy(p.y);
          const hgt = H - PAD.b - y;
          const r = Math.min(4, w / 2, hgt);
          return (
            <g key={p.x} onMouseEnter={() => setHover(i)} onClick={() => setHover(i)}>
              <rect x={PAD.l + i * bw} y={PAD.t} width={bw} height={H - PAD.t - PAD.b} fill="transparent" />
              {p.y > 0 && (
                <path
                  d={`M${x},${H - PAD.b} V${y + r} q0,-${r} ${r},-${r} H${x + w - r} q${r},0 ${r},${r} V${H - PAD.b} Z`}
                  style={{ fill: SERIES[0] }}
                  opacity={hover == null || hover === i ? 1 : 0.55}
                />
              )}
              {(i === 0 || i === points.length - 1 || i === Math.floor(points.length / 2)) && (
                <text x={i === 0 ? x : i === points.length - 1 ? x + w : x + w / 2} y={H - 6} className="axis" textAnchor={i === 0 ? "start" : i === points.length - 1 ? "end" : "middle"}>{formatDay(p.x, false)}</text>
              )}
            </g>
          );
        })}
      </svg>
      <details className="table-view">
        <summary>Show as table</summary>
        <table>
          <thead><tr><th>Week of</th><th>Value</th></tr></thead>
          <tbody>{points.map((p) => <tr key={p.x}><td>{p.x}</td><td>{p.label}</td></tr>)}</tbody>
        </table>
      </details>
    </figure>
  );
}

/** Progress bar toward a target, with a text label (never colour alone). */
export function Meter({ label, value, target, suffix = "" }: { label: string; value: number; target: number; suffix?: string }) {
  const pct = Math.max(0, Math.min(100, (value / target) * 100));
  return (
    <div className="meter">
      <div className="meter-head">
        <span>{label}</span>
        <span className="meter-num">{value}{suffix} / {target}{suffix}</span>
      </div>
      <div className="meter-track" role="progressbar" aria-valuemin={0} aria-valuemax={target} aria-valuenow={value} aria-label={label}>
        <div className="meter-fill" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

/**
 * Scale trend (GL-6): faint daily dots under a bold 7-day average line, optional dashed target line.
 * Values are already in display units.
 */
export function TrendChart({
  daily,
  average,
  target,
  unit,
  title,
}: {
  daily: { x: string; y: number }[];
  average: { x: string; y: number }[];
  target?: number;
  unit: string;
  title: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  if (daily.length === 0) return <p className="muted empty-chart">No readings yet. Weigh-ins that include this number show here.</p>;
  const dates = daily.map((p) => p.x);
  const x0 = Date.parse(dates[0]);
  const x1 = Date.parse(dates[dates.length - 1]);
  const ys = [...daily.map((p) => p.y), ...(target != null ? [target] : [])];
  let yMin = Math.min(...ys);
  let yMax = Math.max(...ys);
  if (yMin === yMax) {
    yMin -= 1;
    yMax += 1;
  }
  const padY = (yMax - yMin) * 0.12;
  yMin -= padY;
  yMax += padY;
  const sx = (x: string) => (x1 === x0 ? (PAD.l + W - PAD.r) / 2 : PAD.l + ((Date.parse(x) - x0) / (x1 - x0)) * (W - PAD.l - PAD.r));
  const sy = (y: number) => H - PAD.b - ((y - yMin) / (yMax - yMin)) * (H - PAD.t - PAD.b);
  const yt = ticks(yMin, yMax);
  const xt = dates.length <= 3 ? dates : [dates[0], dates[Math.floor(dates.length / 2)], dates[dates.length - 1]];
  const h = hover != null ? { d: daily[hover], a: average[hover] } : null;

  return (
    <figure className="chart">
      <div className="readout" aria-live="polite">
        {h ? `${formatDay(h.d.x)} · ${formatNum(h.d.y, 1)} ${unit} · 7-day avg ${h.a ? formatNum(h.a.y, 1) : "–"} ${unit}` : `Tap a day · ${unit}`}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title} onMouseLeave={() => setHover(null)}>
        {yt.map((v) => (
          <g key={v}>
            <line x1={PAD.l} x2={W - PAD.r} y1={sy(v)} y2={sy(v)} className="grid" />
            <text x={PAD.l - 6} y={sy(v) + 4} className="axis" textAnchor="end">{v}</text>
          </g>
        ))}
        {xt.map((d, i) => (
          <text key={d} x={sx(d)} y={H - 6} className="axis" textAnchor={xt.length === 1 ? "middle" : i === 0 ? "start" : i === xt.length - 1 ? "end" : "middle"}>
            {formatDay(d, false)}
          </text>
        ))}
        {target != null && (
          <line x1={PAD.l} x2={W - PAD.r} y1={sy(target)} y2={sy(target)} className="target-line" />
        )}
        {daily.map((p, i) => (
          <g key={p.x} onMouseEnter={() => setHover(i)} onClick={() => setHover(i)}>
            <circle cx={sx(p.x)} cy={sy(p.y)} r={14} fill="transparent" />
            <circle cx={sx(p.x)} cy={sy(p.y)} r={hover === i ? 5 : 3.5} className="daily-dot" />
          </g>
        ))}
        {average.length > 1 && (
          <polyline className="avg-line" fill="none" points={average.map((p) => `${sx(p.x)},${sy(p.y)}`).join(" ")} />
        )}
      </svg>
      <details className="table-view">
        <summary>Show as table</summary>
        <table>
          <thead><tr><th>Date</th><th>Reading</th><th>7-day avg</th></tr></thead>
          <tbody>
            {daily.map((p, i) => (
              <tr key={p.x}><td>{formatDay(p.x, false)}</td><td>{formatNum(p.y, 1)} {unit}</td><td>{average[i] ? `${formatNum(average[i].y, 1)} ${unit}` : "–"}</td></tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
