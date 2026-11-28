import type { AppData } from "../engine/session";

export default function History({ data }: { data: AppData }) {
  const sessions = [...data.sessions].reverse();

  if (sessions.length === 0) {
    return (
      <section>
        <h1>History</h1>
        <p className="muted">Nothing logged yet. Your baseline tests will show up here.</p>
      </section>
    );
  }

  return (
    <section>
      <h1>History</h1>
      <ul className="history">
        {sessions.map((s) => (
          <li key={s.id} className="card">
            <div className="card-head">
              <h2>{s.exerciseName}</h2>
              <span className="muted">{s.date}</span>
            </div>
            <p>
              {s.kind === "test"
                ? `Test: ${s.sets[0]?.reps ?? 0} reps`
                : s.sets
                    .map((x) => `${x.reps}${x.weightKg != null ? ` @ ${x.weightKg} kg` : ""}`)
                    .join(" · ")}
            </p>
            <p className="muted">{s.outcome}</p>
            {s.note && <p className="note-text">{s.note}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}
