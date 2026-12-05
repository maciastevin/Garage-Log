import { formatNum } from "../lib/units";
import { useData } from "../data/store";
import { candidatesFor } from "../engine/garminMatch";
import type { Workout } from "../engine/workout";
import type { GarminActivity } from "../data/model";

const line = (a: Pick<GarminActivity, "durationMin" | "movingMin" | "avgHr" | "maxHr" | "calories">) =>
  [
    a.movingMin ?? a.durationMin ? `${Math.round((a.movingMin ?? a.durationMin)!)} min` : "",
    a.avgHr ? `avg ${a.avgHr} bpm` : "",
    a.maxHr ? `max ${a.maxHr}` : "",
    a.calories ? `${formatNum(a.calories)} kcal` : "",
  ]
    .filter(Boolean)
    .join(" · ");

/**
 * Item 2: put a Garmin activity (strength, yoga…) on this workout instead of keeping a separate entry.
 * Shows the attached one, or the day's fitting activities to choose from.
 */
export function GarminAttach({ workout }: { workout: Workout }) {
  const { state, actions } = useData();
  const live = state.workouts.find((w) => w.id === workout.id) ?? workout;
  const attached = live.garmin;
  const cands = candidatesFor(live, state.garmin);
  if (!attached && cands.length === 0) return null;
  return (
    <article className="card garmin-card">
      <p className="eyebrow">From Garmin</p>
      {attached ? (
        <div className="row-between">
          <div>
            <strong>{attached.title}</strong>
            <p className="mono muted">{attached.startTimeLocal ? `${attached.startTimeLocal.slice(11, 16)} · ` : ""}{line(attached)}</p>
          </div>
          <button
            className="link-btn"
            onClick={() => {
              const a = state.garmin.find((g) => g.activityId === attached.activityId);
              if (a) actions.linkGarmin(a, null);
            }}
          >
            Unlink
          </button>
        </div>
      ) : (
        <>
          <p className="muted">Recorded on your watch today. Attach it so it counts as this workout, not a separate entry.</p>
          {cands.map((a) => (
            <div className="row-between garmin-cand" key={a.id}>
              <div>
                <strong>{a.title}</strong>
                <p className="mono muted">{a.startTimeLocal.slice(11, 16)} · {line(a)}</p>
              </div>
              <button onClick={() => actions.linkGarmin(a, { workoutId: live.id })}>Attach</button>
            </div>
          ))}
        </>
      )}
    </article>
  );
}

/** Log: Garmin activities not attached to anything yet, with the day's workouts to attach them to. */
export function UnlinkedGarmin() {
  const { state, actions } = useData();
  const list = state.garmin.filter((a) => !a.linkedTo && !/run/i.test(a.typeKey)).sort((a, b) => b.startTimeLocal.localeCompare(a.startTimeLocal));
  if (!list.length) return null;
  return (
    <article className="card garmin-card">
      <p className="eyebrow">From Garmin · not attached</p>
      {list.map((a) => {
        const workouts = state.workouts.filter((w) => w.date === a.date);
        return (
          <div key={a.id} className="garmin-cand">
            <div className="row-between">
              <div>
                <strong>{a.title}</strong>
                <p className="mono muted">{a.date} {a.startTimeLocal.slice(11, 16)} · {line(a)}</p>
              </div>
            </div>
            <div className="actions" style={{ marginTop: 6 }}>
              {workouts.map((w) => (
                <button key={w.id} onClick={() => actions.linkGarmin(a, { workoutId: w.id })}>Attach to {w.title}</button>
              ))}
              {workouts.length === 0 && <span className="muted">No workout that day. Start one from the session to attach this.</span>}
              <button className="link-btn" onClick={() => actions.linkGarmin(a, { ignore: true })}>Keep separate</button>
            </div>
          </div>
        );
      })}
    </article>
  );
}
