import { useMemo, useState } from "react";
import { BarChart, LineChart, Meter } from "../components/Charts";
import { useData } from "../data/store";
import { addDays, localToday } from "../engine/dates";
import { readyForTwoSet } from "../engine/progression";
import { activeDays, progressWarmupDaysLeft, strengthSeries, weekCompletion, weeklyMiles } from "../engine/stats";
import { KM_PER_MI } from "../data/model";
import { kgToLiftUnit, liftLabel, showDistance, showWeight } from "../lib/units";
import { dailyReadings, isStale, latestAverage, projectTarget } from "../engine/body";
import { formatDay } from "../engine/dates";
import { goalProgress, raceReadiness, GOAL_MEASURES } from "../engine/plan";
import { TenQualitiesCard } from "../components/TestDay";
import { useLadder } from "../components/Foundation";
import { painFreeDays, pullupNumber } from "../engine/tests";
import { progressInsights } from "../engine/insights";
import { BenchmarksCard, LoadCard } from "../components/Coach";
import "./Progress.css";

export default function Progress({ onOpenBody }: { onOpenBody: () => void }) {
  const { state } = useData();
  const { logs, items, exercises, settings } = state;
  const today = localToday();
  const [exId, setExId] = useState<string | null>(null);
  // Open on a lift that has logs, not an empty chart.
  const ex = exercises.find((e) => e.id === exId) ?? exercises.find((e) => logs.some((l) => l.kind === "strength" && l.exerciseId === e.id)) ?? exercises[0];

  // Training days in the last 4 weeks. No streaks: missing a day isn't a failure.
  const recent = useMemo(() => {
    const from = addDays(today, -27);
    return [...activeDays(logs, items)].filter((d) => d >= from && d <= today).length;
  }, [logs, items, today]);
  const week = useMemo(() => weekCompletion(items, logs, today), [items, logs, today]);
  const miles = useMemo(() => weeklyMiles(logs, today, 12), [logs, today]);
  const weightAvg = useMemo(() => latestAverage(dailyReadings(logs, "weightLb")), [logs]);
  const fatReadings = useMemo(() => dailyReadings(logs, "bodyFatPct"), [logs]);
  const fatAvg = latestAverage(fatReadings);
  const fatTarget = settings.targets?.bodyFatPct;
  const fatProj = fatTarget != null ? projectTarget(fatReadings, fatTarget) : null;
  const series = useMemo(() => (ex ? strengthSeries(logs, ex.id, ex.isPullup) : { tests: [], work: [] }), [logs, ex]);

  const pull = exercises.find((e) => e.isPullup);
  const dip = exercises.find((e) => e.id === "dips") ?? exercises.find((e) => /dip/i.test(e.name));
  const maxOf = (e?: typeof pull) => (e?.state.method === "bodyweight" ? (e === pull ? pullupNumber(logs, exercises, today)?.value : e.state.testedMax) ?? 0 : null);
  const unlocked = pull?.state.method === "two-set" || readyForTwoSet(maxOf(pull), maxOf(dip));

  const km = settings.distanceUnit === "km";
  const ready = useMemo(() => raceReadiness(logs, items, today), [logs, items, today]);
  const insights = useMemo(
    () => progressInsights({ logs, items, exercises, today, weightUnit: settings.weightUnit, distanceUnit: settings.distanceUnit }),
    [logs, items, exercises, today, settings.weightUnit, settings.distanceUnit]
  );
  // First week: only cards with something in them (plus the benchmarks), so a new user isn't met by a wall of dashes.
  const warmup = progressWarmupDaysLeft(logs, today);
  const full = warmup === 0;
  const hasStrength = logs.some((l) => l.kind === "strength");
  const hasRuns = miles.some((w) => w.miles > 0);
  const hasBody = !!weightAvg || !!fatAvg;
  const hasMaxes = (maxOf(pull) ?? 0) > 0 || (maxOf(dip) ?? 0) > 0;

  return (
    <section>
      <h1>Progress</h1>

      <article className="card insights">
        <p className="eyebrow">How it's going</p>
        {insights.length ? (
          <ul>
            {insights.map((s) => <li key={s}>{s}</li>)}
          </ul>
        ) : full ? (
          <p className="muted">Log a few sessions and weigh-ins and this fills in with how you're trending.</p>
        ) : null}
        {!full && (
          <p className="muted">
            Your trends fill in after a week of logging: {warmup} {warmup === 1 ? "day" : "days"} to go. Until then you'll see the benchmarks and any card that already has something in it.
          </p>
        )}
      </article>

      <GoalsStrip />

      {/* Philosophy measures: pain free first, then the foundation, then body fat (goals in their fixed order). */}
      <PhilosophyStats today={today} fat={fatAvg?.value ?? null} fatTarget={fatTarget ?? null} />
      <TenQualitiesCard today={today} />

      {ready.length > 0 && (
        <article className="card">
          <h2 style={{ fontSize: "var(--fs-xl)" }}>Race readiness</h2>
          <p className="muted">Longest run in the last 4 weeks against each race.</p>
          {ready.map((r) => (
            <Meter key={r.id} label={`${r.title} · ${r.days} days`} value={km ? Math.round(r.longest * KM_PER_MI * 10) / 10 : r.longest} target={km ? Math.round(r.miles * KM_PER_MI * 10) / 10 : r.miles} suffix={` ${settings.distanceUnit}`} />
          ))}
        </article>
      )}

      {full && <LoadCard today={localToday()} />}

      {full && (
      <div className="stat-grid">
        <div className="stat-cell"><span className="eyebrow">Training days</span><span className="stat-num">{recent}</span><span className="stat-sub">last 4 weeks</span></div>
        <div className="stat-cell"><span className="eyebrow">Sessions</span><span className="stat-num">{week.done}/{week.planned}</span><span className="stat-sub">this week</span></div>
        <div className="stat-cell"><span className="eyebrow">Running</span><span className="stat-num">{showDistance(miles[miles.length - 1]?.miles ?? 0, settings)}</span><span className="stat-sub">this week</span></div>
        <div className="stat-cell"><span className="eyebrow">Weight</span><span className="stat-num">{weightAvg ? showWeight(weightAvg.value, settings) : "–"}</span><span className="stat-sub">{isStale(weightAvg, today) ? `last ${formatDay(weightAvg!.date, false)}` : "7-day average"}</span></div>
      </div>
      )}

      <BenchmarksCard today={localToday()} />

      {(full || hasMaxes) && (
      <article className="card">
        <h2>Road to the 2-Set Method</h2>
        {/* Design C: the number that unlocks the next method, big */}
        <div className="goal-hero">
          <span className="goal-big">{maxOf(pull) ?? 0}</span>
          <span className="goal-of">of 15 pull-ups in one set</span>
        </div>
        {unlocked ? (
          <p className="saved">Unlocked. Switch exercises to 2-Set in Settings.</p>
        ) : (
          <p className="muted">Bodyweight Method until 15 pull-ups and 20 dips in one set.</p>
        )}
        <Meter label="Pull-ups max" value={maxOf(pull) ?? 0} target={15} />
        <Meter label="Dips max" value={maxOf(dip) ?? 0} target={20} />
      </article>
      )}

      {(full || hasStrength) && (
      <article className="card">
        <h2>Strength</h2>
        <div className="chips-row">
          {exercises.map((e) => (
            <button key={e.id} aria-pressed={e.id === ex?.id} className={e.id === ex?.id ? "chip on" : "chip"} onClick={() => setExId(e.id)}>{e.name}</button>
          ))}
        </div>
        {ex && (
          <LineChart
            title={`${ex.name} over time`}
            unit={ex.state.method === "two-set" ? settings.weightUnit : "reps"}
            series={[
              ...(series.work.length
                ? [{
                    name: ex.state.method === "two-set" ? `Top set (${settings.weightUnit})` : "Working reps / set",
                    // Stored in kg; drawn in the user's unit, labelled like Log ("230 lb × 10").
                    points: series.work.map((p) =>
                      ex.state.method === "two-set"
                        ? { x: p.date, y: kgToLiftUnit(p.value, settings.weightUnit), label: p.label.replace(/^[\d.]+ kg/, liftLabel(p.value, settings.weightUnit)) }
                        : { x: p.date, y: p.value, label: p.label }
                    ),
                  }]
                : []),
              ...(series.tests.length ? [{ name: "Tested max", points: series.tests.map((p) => ({ x: p.date, y: p.value, label: p.label })) }] : []),
            ]}
          />
        )}
      </article>
      )}

      {(full || hasRuns) && (
      <article className="card">
        <h2>Running</h2>
        <p className="muted">{km ? "Kilometres" : "Miles"} per week, last 12 weeks</p>
        <BarChart
          title="Weekly running distance"
          unit={settings.distanceUnit}
          points={miles.map((w) => {
            const v = km ? Math.round(w.miles * KM_PER_MI * 10) / 10 : w.miles;
            return { x: w.week, y: v, label: `${v} ${settings.distanceUnit}` };
          })}
        />
      </article>
      )}

      {(full || hasBody) && (
      <button className="card link" onClick={onOpenBody}>
        <div className="row-between">
          <p className="eyebrow">Body fat · 7-day avg</p>
          <span className="chev mono">Body →</span>
        </div>
        <div className="headline">
          <span className="headline-num">{fatAvg ? fatAvg.value : "–"}</span>
          <span className="headline-unit">%{weightAvg ? ` · ${showWeight(weightAvg.value, settings)} weight` : ""}{isStale(fatAvg, today) ? ` · last weigh-in ${formatDay(fatAvg!.date, false)}` : ""}</span>
        </div>
        {fatTarget != null && (
          <p className="projection">
            Target {fatTarget}%
            {fatProj === "reached" ? " · reached" : fatProj ? ` · on pace for ${formatDay(fatProj.date, false)}` : " · projection after 2 weeks of weigh-ins"}
          </p>
        )}
        {!fatAvg && <p className="muted">Log a weigh-in on Today. Weight, fat, water and muscle trends live in Body.</p>}
      </button>
      )}
      {!full && !hasBody && (
        // Empty Progress still points to Body, where photos, posture and scale trends live.
        <button className="card link" onClick={onOpenBody}>
          <div className="row-between">
            <p className="eyebrow">Body</p>
            <span className="chev mono">Open →</span>
          </div>
          <p className="muted">Progress photos, a posture check and your scale trends. Start with a weigh-in or a posture check.</p>
        </button>
      )}
    </section>
  );
}

/** PR-4: each active goal with its measure, target, date and progress. */
function GoalsStrip() {
  const { state } = useData();
  const today = localToday();
  const goals = state.goals.filter((g) => g.status === "active");
  if (!goals.length) return null;
  return (
    <div className="goals-strip">
      {goals.map((g) => {
        const p = goalProgress(g, state.logs, state.exercises, today);
        const m = GOAL_MEASURES.find((x) => x.id === g.measure);
        const unit = g.unit ?? m?.unit ?? "";
        return (
          <div key={g.id} className="goal">
            <span className="eyebrow">{g.title}</span>
            <span className="goal-num">
              {p.current ?? "–"}
              <small> / {g.target}{unit ? ` ${unit}` : ""}</small>
            </span>
            <div className="meter-track"><div className="meter-fill" style={{ width: `${p.pct}%` }} /></div>
            <span className="mono muted">{m?.label ?? g.measure}{g.date ? ` · by ${formatDay(g.date, false)}` : ""}</span>
          </div>
        );
      })}
    </div>
  );
}

/** D1 top row: pain-free days, foundation score, body fat. */
function PhilosophyStats({ today, fat, fatTarget }: { today: string; fat: number | null; fatTarget: number | null }) {
  const { state } = useData();
  const l = useLadder(today);
  const pf = useMemo(() => painFreeDays(state.logs, today, 30), [state.logs, today]);
  return (
    <div className="stat-grid three" aria-label="Pain free, foundation and body fat">
      <div className="stat-cell"><span className="eyebrow">Pain free</span><span className="stat-num">{pf.checked ? `${pf.free}/${pf.checked}` : "–"}</span><span className="stat-sub">{pf.checked ? "days checked · 30 days" : "rate readiness on Today"}</span></div>
      <div className="stat-cell"><span className="eyebrow">Foundation</span><span className="stat-num">{l.screened ? `${l.totals.score}/${l.totals.max}` : "–"}</span><span className="stat-sub">{l.screened ? "screen" : "not screened yet"}</span></div>
      <div className="stat-cell"><span className="eyebrow">Body fat</span><span className="stat-num">{fat != null ? `${fat}%` : "–"}</span><span className="stat-sub">{fatTarget != null ? `goal ${fatTarget}%` : "7-day average"}</span></div>
    </div>
  );
}
