/**
 * One name and one short definition per training term, shown by "What's this?" where the term first appears.
 * Week 1's lift tests have two names only: "max test" (bodyweight lifts) and "find your weight" (2-Set lifts).
 * A session holding them is a "test day". Keep these in step with docs/barseagle-rules.md.
 */
export const TERMS = {
  maxTest: {
    ask: "What's a max test?",
    name: "max test",
    text: "One all-out set of clean reps, stopping when form breaks. Your working sets are built from that number: 4 sets at about half of it.",
  },
  findWeight: {
    ask: "How do I find my weight?",
    name: "find your weight",
    text: "Work up in sets until a weight goes about 10 reps with 2 left in the tank. That becomes your working weight for the next sessions.",
  },
  twoSet: {
    ask: "What's the 2-Set Method?",
    name: "2-Set Method",
    text: "For weighted lifts: one heavy set to failure (target 10), then a set about 20–25% lighter (target 15). Hit both and the weight goes up next time.",
  },
  bodyweight: {
    ask: "What's the Bodyweight Method?",
    name: "Bodyweight Method",
    text: "For pull-ups, dips, push-ups and similar: 4 sets of the same reps, set from your max test. When the last set has 2+ reps to spare, every set gets a rep.",
  },
  testDay: {
    ask: "What's a test day?",
    name: "test day",
    text: "Week 1 sets your starting numbers: bodyweight lifts get a max test, weighted lifts find your weight. Weeks 2–4 are working sets built from them.",
  },
  readiness: {
    ask: "What's readiness?",
    name: "readiness",
    text: "A 20-second check of sleep, energy and pain before you train. It can make today's weights about 10% lighter, move a max test, or keep a run easy. It never adds work.",
  },
} as const;

export type Term = keyof typeof TERMS;

/** The one way the app describes local mode (opened outside Claude): header tooltip and Settings say the same. */
export const LOCAL_LINE = "Saved on this phone only. Open Garage Log in Claude to sync across devices.";

