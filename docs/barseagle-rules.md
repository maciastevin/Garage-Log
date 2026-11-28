# Barseagle rules encoded in the app

Source: Barseagle Athlete program (customer center courses + workout PDFs), extracted 2026-11-28.
The rules live in `src/engine/progression.ts` and are covered by `src/engine/progression.test.ts`.

## Levels
1. **Bodyweight Method** — until 15 pull-ups and 20 dips.
2. **2-Set Method** — until 10 reps at +20 kg pull-ups and +40 kg dips.
3. **Skills + 5-Set or Powerlifting Method** — not built yet (see below).

## Bodyweight Method
- 4 working sets at 40–60% of the tested max (the app starts at 50%).
- When the last set leaves 2+ reps in reserve, add 1 rep to every set next time.
- At 4×15, move to a harder variation and re-test.
- Rest 3–4 min between sets.

## 2-Set Method
- Set 1 to failure, target 10 (pull-ups 8).
- Set 2 about 20–25% lighter (the app uses 22.5%, rounded to 2.5 kg), to failure, target 15 (pull-ups 12).
- Hit both → +5 kg next time (later +2.5 kg; switch per exercise in Setup). Miss → same weight.
- Rest 5–7 min.
- 5-day cycle: Pull / Rest / Push / Legs / Rest.

## Warm-ups
Percent of the first working-set weight: 50%, 70%. Legs: 20%, 50%, 70%.

## Not encoded yet
- Skill structures: Beast (80% strength), Skill Mastery 9-day (80% skills), Skill Legend (100% skills); daily intensity 50/80/100%.
- 5-Set Method and Powerlifting Method set/rep rules (only in videos so far).

## How sessions map to exercises
A plan session's exercises come from its `exercises` list when set; otherwise from its title:
"pull" → pull exercises, "push"/"dip" → push, "leg"/"squat"/"lunge"/"pistol" → legs.
A title containing "test" or "re-test" prescribes a max test for Bodyweight Method exercises.
(`src/engine/session.ts`, tested in `session.test.ts`.)
