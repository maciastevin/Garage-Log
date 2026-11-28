import { describe, expect, it } from "vitest";
import { defaultData, logSession } from "./session";

describe("logSession", () => {
  it("test → work → progress flows through state and history", () => {
    let d = defaultData();
    d = logSession(d, "pullups", "test", [{ reps: 10 }], "2026-11-30").data;
    const pu = d.exercises.find((e) => e.id === "pullups")!;
    expect(pu.state).toMatchObject({ testedMax: 10, repsPerSet: 5 });

    const r = logSession(
      d,
      "pullups",
      "work",
      [{ reps: 5 }, { reps: 5 }, { reps: 5 }, { reps: 5, rir: 3 }],
      "2026-12-05"
    );
    expect(r.data.exercises.find((e) => e.id === "pullups")!.state).toMatchObject({ repsPerSet: 6 });
    expect(r.data.sessions).toHaveLength(2);
    expect(r.outcome).toMatch(/\+1 rep/);
  });

  it("does not mutate the input", () => {
    const d = defaultData();
    logSession(d, "dips", "test", [{ reps: 12 }], "2026-12-02");
    expect(d.sessions).toHaveLength(0);
    expect(d.exercises[1].state).toMatchObject({ testedMax: null });
  });
});
