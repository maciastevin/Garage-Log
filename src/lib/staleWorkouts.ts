import { useEffect, useRef } from "react";
import { useData } from "../data/store";
import { localToday } from "../engine/dates";
import { staleWorkouts } from "../engine/workout";

/** Once per app open, after data loads: tidy workouts left open on past days (`staleWorkouts`). */
export function useStaleWorkouts(): void {
  const { loading, state, actions, runtime } = useData();
  const done = useRef(false);
  useEffect(() => {
    if (loading || !runtime || done.current) return;
    done.current = true;
    const { discard, finish } = staleWorkouts(state.workouts, localToday());
    void (async () => {
      try {
        for (const id of discard) await actions.discardWorkout(id);
        for (const w of finish) await actions.finishWorkout(w);
      } catch {
        /* shown by the store's error banner; tried again next open */
      }
    })();
  }, [loading, runtime, state.workouts, actions]);
}
