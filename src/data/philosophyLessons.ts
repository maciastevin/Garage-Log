import type { Lesson } from "./lessons";

/**
 * The philosophy series (Dec 2026, mockup E1): always in the app, merged with the lessons collection (a db card
 * with the same id wins). No program or author names in shown text.
 */
export const PHILOSOPHY_SERIES = ["ph-start-true", "ph-correct-first", "ph-pain-rules", "ph-test-week"];

/** Cards for an area while it sits at Correct. */
export const AREA_LESSONS: Record<"upper" | "hips" | "ankles", string> = {
  upper: "ph-shoulders-wait",
  hips: "ph-squat-waits",
  ankles: "ph-ankle-rocks",
};

export const PHILOSOPHY_LESSONS: Lesson[] = [
  {
    id: "ph-start-true", order: 100.1, title: "Start true: why we evaluate first", qualities: ["mobility"], minutes: 3, exerciseIds: [],
    summary: "Every block starts with the foundation screen, so nothing heavy lands on a weak spot.",
    keyRules: [
      "The screen is 13 checks: 8 for mobility, 5 for how you move. Each scores 3 (clean), 1 (minor flaw) or 0 (pain or can't do it).",
      "Each area (upper body, hips and legs, ankles and feet) starts where its weakest check puts it.",
      "Your goals keep a fixed order: pain free, healthy, aesthetic, then strong and fast. When they conflict, the earlier one wins.",
    ],
    cues: ["Film each check and watch it back before you score it.", "Score what you see, not what you hoped for."],
    mistakes: ["Skipping the screen because you feel fine.", "Scoring a 3 when a heel lifted."],
  },
  {
    id: "ph-correct-first", order: 100.2, title: "Correct before you load", qualities: ["mobility", "strength"], minutes: 3, exerciseIds: [],
    summary: "An area at Correct gets drills every session and lighter lifts until it passes a retest.",
    keyRules: [
      "The ladder: Evaluate, Correct, Build, Intensity, Specialize. Each area climbs on its own.",
      "At Correct, the drills go first in every warm-up and the lifts that load that area go lighter. Your working numbers don't move.",
      "Retest after 2 weeks. Pass and the area moves up to Build.",
    ],
    cues: ["Slow down: 3 seconds on the way down.", "Full range beats more weight."],
    mistakes: ["Loading a squat that still drifts: you train the drift.", "Dropping the drills once it feels better, before the retest."],
  },
  {
    id: "ph-pain-rules", order: 100.3, title: "The pain rules: 2/10 and the 5/10/15 cut", qualities: ["strength"], minutes: 3, exerciseIds: [],
    summary: "Train where pain stays at 2/10 or less; above 3/10, stop the lift.",
    keyRules: [
      "Up to 2/10 is fine to train through. Above 2 on the screen puts that area at Correct.",
      "During a lift, above 3/10 means stop that lift. The area goes back to Correct until a retest passes.",
      "A niggle takes 5 kg off; a warm-up that felt off takes 10; bad pain takes 15. Train lighter, don't skip.",
      "Sharp pain, numbness, swelling, or pain that lasts past 2 weeks: see a physical therapist.",
    ],
    cues: ["Rate pain honestly, every time.", "Note where it hurts, so the pattern shows."],
    mistakes: ["Pushing through a 5/10 to finish the set.", "Skipping the whole session instead of going lighter."],
  },
  {
    id: "ph-test-week", order: 100.4, title: "How test week works", qualities: ["power", "speed", "cardio"], minutes: 4, exerciseIds: [],
    summary: "One test per quality over 3 days, under the same conditions every time.",
    keyRules: [
      "Day 1: the screen retest, then jump, sprint and shuttle while fresh, then the 60 s all-out. Day 2: pull-ups, dips, L-sit, push-ups. Day 3: the 12-minute run.",
      "Same conditions: 48 h rest for the area (72 h for legs), the same warm-up, clean reps only, filmed.",
      "Headline tests every block; the full battery twice a year. Retest once before reacting to a drop of more than 10%.",
      "A test that loads an area still at Correct waits until it passes.",
    ],
    cues: ["Write down the conditions with the result.", "Best of 2 or 3 where the test says so."],
    mistakes: ["Testing tired, then reading it as a loss.", "Counting a rep that wasn't full range."],
  },
  {
    id: "ph-squat-waits", order: 100.5, title: "Why the squat waits", qualities: ["mobility"], minutes: 2, exerciseIds: [], areas: ["Mobility"],
    summary: "When a knee drifts in or a heel lifts, loading the squat now trains the drift.",
    keyRules: [
      "Squats and lunges stay bodyweight at a slow tempo while hips and legs are at Correct.",
      "Hip and hamstring drills join every warm-up: resting squat, pigeon hold, active lunge.",
      "Retest the deep squat after 2 weeks. Heels down and knees over toes for 30 s is a pass.",
    ],
    cues: ["Knees track over the second toe.", "Heels stay heavy."],
    mistakes: ["Adding weight because bodyweight feels easy."],
  },
  {
    id: "ph-ankle-rocks", order: 100.6, title: "Ankle rocks and the knee-to-wall test", qualities: ["mobility"], minutes: 2, exerciseIds: [], areas: ["Mobility", "Run"],
    summary: "What a pass looks like, and how to get there.",
    keyRules: [
      "Pass: knee touches the wall with the toes 10 cm (4 in) away and the heel down.",
      "Daily: ankle rocks 2 × 10 each side, calf stretch 2 × 45 s, short-foot drill 2 × 30 s.",
      "Runs stay easy until the ankles pass their retest.",
    ],
    cues: ["Heel glued down.", "Knee over the little toes, not caving in."],
    mistakes: ["Letting the heel lift to reach the wall."],
  },
  {
    id: "ph-shoulders-wait", order: 100.7, title: "Shoulders before load", qualities: ["mobility", "strength"], minutes: 2, exerciseIds: [],
    summary: "When overhead reach or the behind-the-back check falls short, pushing and pulling stay easier.",
    keyRules: [
      "Pushing and pulling stay at an easier step and 3 s down while upper body is at Correct.",
      "Shoulder and wrist drills go first: active cat stretch, bridge hold, table rocks, the wrist routine.",
      "Retest after 2 weeks: thumbs to the wall with the lower back flat is a pass.",
    ],
    cues: ["Ribs down as the arms go up.", "Elbows locked on the wrist lean."],
    mistakes: ["Arching the lower back to fake overhead reach."],
  },
];

/** The lessons collection plus the philosophy cards (a db card with the same id wins). */
export function withPhilosophy(lessons: Lesson[]): Lesson[] {
  const have = new Set(lessons.map((l) => l.id));
  return [...lessons, ...PHILOSOPHY_LESSONS.filter((l) => !have.has(l.id))];
}
