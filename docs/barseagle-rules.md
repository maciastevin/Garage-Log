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
- Hit both → +5 kg next time (later +2.5 kg, or +2.27 kg = 5 lb; switch per exercise in Setup). Miss → same weight.
- The step counts from the weight set 1 was actually lifted at (fixed Dec 2026: it used to add to the prescription whatever was on the bar). Within half a plate (1.25 kg) of the prescription counts as the prescription. Hit both lighter than prescribed → the prescription stays (no step up). Hit both heavier → next time is what you lifted + the step.
- Rest 5–7 min (default). An exercise can set its own rest range (`restMinutes`, e.g. 3–4 min for walking lunges and hamstring curls).
- **Find your weight** (gym lifts with no working weight yet, e.g. hack squat, cable row, incline bench in Week 1 of the 4-week plan): work up to a weight that goes about 10 reps with 2 left; the app stores it as lifted (converted to kg, not rounded: a 90 lb stack stays 90 lb) as the set-1 weight; prescriptions round only for display. The 4-week plan uses a +2.27 kg (5 lb) jump for these lifts ("+5 lb (2.27 kg)" in Setup). If the logged reps are more than 2 off the target (outside 8–12 for 10), the app warns that the weight is likely too heavy/light and offers "Save anyway" (soft check, never blocks). Over 500 lb (227 kg) it asks the same way. A find entry with 0 reps or no weight saves nothing. "Fix weight" on today's find replaces that log (no duplicate) and overwrites the working weight; deleting a find log restores the weight before it (none for a first find) unless the weight has changed since.
- Weights are stored in kg and shown in the user's unit (whole pounds by default).
- 5-day cycle: Pull / Rest / Push / Legs / Rest.

## Warm-ups
Percent of the first working-set weight: 50%, 70%. Legs: 20%, 50%, 70%.

## Readiness, pain and lighter days
(`src/engine/readiness.ts`, tested in `src/engine/coach.test.ts`.)
- A 20-second check on Today (sleep, energy, pain) sets the day's intensity: good → 100%, slightly off → a lighter day (2-Set working sets about 10% lighter; the app says "about 10% lighter", never "85%"), wiped → a deload day (2-Set lifts 7.5 kg lighter and stopped about 5 reps short; the app calls it an easy day, not "60%", because the cut is in reps as much as weight).
- Bodyweight Method lifts follow the day too (added Dec 2026; before, only 2-Set lifts changed): slightly off → 1 rep fewer per working set; wiped → about 40% fewer reps per set; pain → 1 rep fewer and a note to use an easier ladder step on anything that loads the sore spot. Logged as `light`, so reps per set never move up on that day.
- Runs: slightly off → keep it easy under the HR cap and cut it 10–20% if it feels hard; wiped → swap for an easy 20–30 min walk or jog, or rest; ≤ 6 h sleep → no intervals or tempo today. Shown on the run on Today.
- ≤ 6 h sleep → no intense skill session; the app keeps a max test on the plan but says to move it to a better-rested day, and treats the day as 85%.
- Pain or a "weird" feeling after the warm-up: fine once warm → −5 kg; last warm-up set felt off → −10 kg; bad → −15–20 kg (the app takes 15). Train lighter, don't skip; stop a lift where pain goes above 3/10.
- Slightly off and a pain cut on the same day stack: the working weight is first 10% lighter (85% day), then the pain cut comes off that (fixed Dec 2026: before, the pain cut replaced the 85% and could make the lift heavier than "slightly off" alone).
- Lighter sessions (was "Not feeling 100%" mode; today only, 3, 7 or 14 days; reason sick, run down, labs or doctor, niggle or injury, busy): with no check that day, the day counts as wiped (deload); with a check, at most 85% and no max tests. Started from Today ("Take it easy today"), Settings → Training → Lighter sessions, or a lighter readiness check; ended any time with End now. App-only addition (Dec 2026), not from the program.
- A lighter lift is logged as kind `light`: the working weight never moves on a lighter day, and the lift card and summary say why.

- Garmin recovery (when the connector sends it): last night's sleep prefills the check's sleep chip (<5.5 h → ≤5, <6.5 → 6, <7.5 → 7, else 8+). HRV status LOW / POOR / UNBALANCED, or a resting heart rate 5+ above the previous 7 days' average, adds a line suggesting "Slightly off". Advice only; Tevin's answers decide the day. (`src/engine/recovery.ts`.)

- Physical-therapy additions (Dec 2026, not Barseagle): "Bad" pain also lists red flags (numbness or tingling, swelling, pain at rest or at night, a pop when it started) → skip training it and get it checked. The same sore spot 3+ times in 14 days, or pain on 4+ of the last 7 checks → "get it checked by a physio or doctor; train around it, not through it". Pain during a 2-Set lift → "Pain? Go lighter": the sets not done yet are 10 kg lighter (the warm-up-off rule), logged as `light`.

## In-session deload (2-Set)
- If set 1 goes badly (3+ reps under its target), the app offers to deload the rest of the lift: 7.5 kg lighter (the program says 5–10), about 5 reps short of failure, then 3 days before that lift again. Logged as `light`.

## Stalls and drops (2-Set)
(`src/engine/stalls.ts`.) Shown on the lift card; advice only.
- Stalled: 3 sessions in a row at the same set-1 weight, all short of the target → deload next time, 5–7.5 kg lighter.
- Dropped: set 1 down 3+ reps from the session before at the same or a lighter weight → deload next time, 10–12.5 kg lighter.
- Lighter days are left out of both checks.

## Reps in reserve
- Every done 2-Set working set (and the last Bodyweight set) takes "left in the tank" 0 / 1 / 2 / 3+. Progression still reads only the last Bodyweight set's RIR (2+ adds a rep); the others are kept for review. The last Bodyweight set shows the choice before it's done ("2+ adds a rep"). Not tapped: reps done past the target count as reserve (target 7, did 9 → 2 left), so a missed tap doesn't stall progression.

## Missed sessions
- Barseagle: a missed session moves to the next day; never log a skip. From the first missed session (app rule: "never miss twice"; it used to wait for 3), Today offers to pick up: one open session gets a calm "still open" card with "Do it today" (moves only that session, to today or, if today already has a workout, the next day without one, named on the button: "Do it Mon Dec 7"; the rest of the plan stays) and "I did it, just didn't log it"; 2+ get "Pick up from today": the first missed session moves to today and every later open session shifts by the same days (spacing kept; races, routines, the weekly review and benchmark days stay put, so benchmark comparisons keep their spacing).

## Logging (app rules)
- Plan edits do only what they say: a routine that runs every day (Morning) is skipped one day at a time ("Skip Mon Dec 7 only"), and has no Move; copying a week names both weeks and is offered only for a week with sessions; Garage/Gym is locked while that session's workout is open, and the session and workout titles follow the place ("Legs (garage)"). Garage swaps offered in Settings are bodyweight or garage lifts only.
- One number per fact: Today's lift line is read from the same readiness-adjusted workout Start workout opens ("lighter today" when it is). A weight or body-fat average whose last weigh-in is over 7 days old shows as "last <date>", drives no trend sentence and no goal progress. Weekly running tiles are calendar weeks; the training-load card says "last 7 days". Every weight, distance and change is shown in the user's units with a real minus sign.
- Typed numbers are checked the same way on every form (`src/engine/inputs.ts`): a meal 0–5,000 kcal (asks first above 2,500), macros 0–300 g, nothing negative; a weigh-in 60–700 lb, body fat 2–70 %, water 20–90 %, muscle under body weight; a run up to 100 mi, 24 h, heart rate 30–230. A bad number shows a message; nothing is silently changed to 0.
- Log's edit forms show weights and distances in your units; a field you don't touch keeps its stored value exactly. "Save to my foods" starts off.
- Workouts log on the day they're done. Today: Start workout. A future day: no Start, no Mark done, no run log; a single-day session offers "Move to today". A past day: "Log it for <day>" asks first, since it sets the next weights. Log's add form can't pick a future date.
- One way to log a planned or unplanned lift today: the workout screen (readiness, rest, test and reps-in-reserve guards). The short per-lift form stays only for past days and Log's add form; there a max test needs reps above 0 and a blank "left in tank" counts reps past the target as reserve.
- Finishing a workout where no lift would save a result (no set has reps) asks first: "No lifts will be logged". A max-test set can't be ticked without its reps. Discard asks once more before deleting.
- Editing a logged lift keeps the stored kg unless the weight text was changed (no drift from converting to lb and back).
- Deleting a Garmin-imported run remembers its Garmin id (the last 200), so the next sync doesn't bring it back.
- Switching a Bodyweight lift to 2-Set in Settings asks first, takes the start weight in your unit, and writes an activity line.

- Food targets (app rule): calories and protein, plus optional carbs and fat goals in grams. Fuel draws a bar for each goal that's set; a blank goal is just tracked. The targets calculator fills carbs and fat too (fat 0.3 g per lb of body weight, carbs the calories left after protein and fat). Settings warns, without blocking, when protein × 4 + carbs × 4 + fat × 9 is more than 5% over the calorie goal (`macroGoalCheck`).

- Portions (app rule): Claude's meal estimate and every logged meal take "How much did you eat?" ¼, ½, ¾, 1, 1½ or 2 servings. Calories, protein, carbs and fat scale from the full serving (`scaleMeal`, whole kcal and grams) and the meal keeps its `portion`, so changing ½ to 1½ later scales from the original serving, not from the half. The full-serving numbers are stored with the meal (`serving`, `mealAtPortion`), so ¼ and back to 1 gives the original numbers (fixed Dec 2026: it rescaled already-rounded numbers and drifted, 3 g protein became 4).
- Macro goals (app rule, Dec 2026): if protein, carb and fat goals add up to more than the calorie goal (over 5%), Fuel says so with a link to rework targets. When the weekly check-in moves calories, carbs move by the same calories (fat if there's no carb goal); protein stays.
- Same food, different calories (app rule, Dec 2026): a saved food whose name (same words, any order) matches a meal logged in the last 30 days at over 20% different calories shows a card on Fuel to keep the saved number or take the meal's; the choice is remembered (`confirmedAt`).

- Finisher sets (app rule): a finisher step whose target reads sets × amount ("3 × 15+ · 2 min rest", "4 × 40 m") gets set rows in the workout with the same big controls as a lift: optional weight, then reps or metres, Done set, and the rest from the target (60 s if none). The next set starts at the weight just used. Sets are kept in the workout and added to the session's results ("Calf raises 3 × 15 @ 45 lb"); they never feed progression. Other finisher steps (a timed jog) stay check boxes. Workouts already open when this shipped get the set rows on open (`withStepSets`).

## Foundation screen and ladder (app rule, Dec 2026)
(`src/engine/foundation.ts`, tested in `src/engine/foundation.test.ts`. From the Training Philosophy doc; not from the program except the upper-body gates.)
- Evaluate first: before any heavy work, a foundation screen of 13 checks (8 mobility, 5 movements), each scored 0 (pain or can't do it), 1 (minor flaw) or 3 (clean). Max 39; the mobility checks alone (max 24) are the Mobility headline. Pass bars are Garage Log's own starting bars.
- A pain map (9 spots, 0–10) comes first. Pain above 2/10 puts that spot's area at Correct; above 3/10 the app suggests a physical therapist if it's sharp or lasts past 2 weeks.
- Three areas: upper body, hips and legs, ankles and feet. Each sits on a 5-step ladder: Evaluate → Correct → Build → Intensity → Specialize.
  - Any check not scored → Evaluate (easy sessions only).
  - Any check at 0 or 1, area pain above 2/10, flagged arches from the latest feet check (ankles), or training pain above 3/10 → Correct, retest 14 days after the area was last scored.
  - Otherwise Build. Upper body moves to Intensity once pull-ups and dips pass the Bodyweight Method gate (15 and 20, or already on the 2-Set Method), and to Specialize at +20 kg pull-ups and +40 kg dips. Hips and ankles have no gate yet and stay at Build.
- A retest scores only the weak checks in areas at Correct; every other score carries over from the last screen.
- Saved as a `screen` log (scores and pain map only; the check videos are never saved).

## Quality tests (app rule, Dec 2026)
(`src/engine/tests.ts`, tested in `src/engine/tests.test.ts`. From the Training Philosophy doc; targets without a source are Garage Log's own.)
- One headline test per quality, over a 3-day test week: Day 1 screen retest, broad jump (power, target ≈ height), 40 m sprint (speed), 5-10-5 shuttle (agility), 60 s all-out with heart rate at the finish and 1 min later (anaerobic, target a 30+ bpm drop). Day 2 strict pull-ups (strength, 15) and dips (20), L-sit (gymnastics, 30 s), push-ups nonstop (endurance, 25). Day 3 the 12-minute run (cardio; VO2 max = (metres − 504.9) / 44.73, target 50).
- Mobility = the 8 mobility checks of the latest screen (out of 24). Muscle size = normalised FFMI from the 7-day weight and body fat and the height in Settings (lean kg / m² + 6.1 × (1.8 − m), target 20).
- Every result saves the conditions ticked (rested 48 h, 72 h for legs; same warm-up; clean reps; filmed), so retests compare like with like.
- A test that loads an area still at Evaluate or Correct waits (jump, sprint and shuttle need hips and ankles; the 60 s all-out and the 12-minute run need ankles).
- Strength shows the newest of the test-day pull-up result and the Bodyweight Method's tested max; a test-day result doesn't change the method's working sets.
- Pain-free days (Progress) = days in the last 30 whose readiness check said no pain, out of days checked.
- Saved as `benchmark` logs with ids `t-…` and `LogEntry.test`.

## The ladder in training (app rule, Dec 2026)
(`src/engine/foundation.ts` `withLadder`, `liftPain`, `trainingPain`; `src/engine/block.ts`; tested in `foundation.test.ts` and `block.test.ts`.)
- Nothing changes until the first foundation screen is saved.
- Areas at Correct: up to 3 Correct drills (weakest check first, flagged arches too) start every workout's warm-up.
- Lifts that load an area at Correct (leg lifts → hips and legs; push and pull → upper body) are lighter days, logged as `light` so working numbers never move: 2-Set leg lifts go to bodyweight (0 added, loaded warm-up sets dropped), 3 s down; Bodyweight Method lifts lose 1 rep per set. Max tests are never changed.
- "Pain during this set?" in the workout asks 0–10. Up to 3/10: carry on (2-Set lifts 10 kg lighter, as before). Above 3/10: stop the lift; after the workout its area drops back to Correct until a retest passes (counted from workouts after the latest screen).
- Readiness asks about soreness: very sore makes a full day a lighter one (85%), like ≤ 6 h sleep.
- Today's first ring is pain-free days (last 7 days of readiness checks); steps moved to a line under the rings.
- Plan's block card labels each week of the current phase: Evaluate (a screen or baseline session), Test week (a test or benchmark session), Break (every session is a break or easy-movement session), Not planned yet (no sessions), else Correct and build (any area at Correct) or Build.
- The weekly check-in shows pain-free days and what the ladder says: a retest due within 7 days, or which areas are still at Correct.

## Philosophy screens elsewhere (app rule, Dec 2026)
- Learn opens with the philosophy series (4 cards, `src/data/philosophyLessons.ts`, always in the app; a db card with the same id wins), then a card for each area at Correct.
- The workout finish asks "Any pain now?" (saved on the workout as `afterPain`) and lists areas at Correct with their retest dates, and pull-ups toward 15 while upper body is at Build.
- Change program shows the method ladder: Bodyweight Method → 2-Set Method (gate 15 pull-ups + 20 dips) → strength methods and skills (gate +20 kg × 10 pull-ups, +40 kg × 10 dips), and each lift with its area's rung.
- Settings: height (for FFMI, the jump target and the tape estimate); "Foundation and testing" (the rules, redo the screen, test day); Goals shows the four goals in fixed order above number goals.
- Body shows the muscle index (FFMI) next to the scale tiles.
- Data check flags quality tests saved without conditions and screens with checks missing.

## Why lines, Fuel why, shuttle sides, Season, About, pass marks (app rule, Dec 11 2026)
- **Why lines** (`src/engine/liftWhy.ts`): one line under each lift on Today. The ladder first (an area at Correct says so); then test days, first max test, find your weight; then the lift's last log: lighter day → numbers held; Bodyweight Method +1 rep (with the reps left) or same (with the reps left, 2 needed); 2-Set up (by how much, both targets hit) or same (which set fell short).
- **Fuel "Why these numbers"** (`fuelWhy` in `src/engine/targets.ts`): maintenance (measured from logs, else estimated from lean mass and activity), the deficit and weekly pace toward the body fat goal, protein about 1 g per lb of goal weight, fat and carbs; says when the calculator would now give a number 100+ kcal away; food follows the goals in order.
- **Shuttle sides** (`sideGap` in `src/engine/tests.ts`): the 5-10-5 is timed both ways (best of 2 each); the result is the faster; a gap of 0.2 s or more is noted, tied to hips and legs when they're at Correct.
- **Posture → ladder** (`postureLinks` in `src/engine/foundation.ts`): flagged findings are grouped by area (shoulders, head and neck → upper body; hips, weight shift, knees → hips and legs; feet → ankles and feet). They never move an area by themselves (flagged arches aside); the result screen says what they change.
- **Season** (`phaseStep`, `seasonNote` in `src/engine/block.ts`): each block's step from its name (correct/evaluate/screen → Correct; build/base/starter → Build; intensity/weighted/intervals/power → Intensity; peak/taper/race prep → Specialize). A coming Intensity block while an area is at Correct gets a note that the area stays at Build.
- **About** (`healthRows` in `src/engine/dataCheck.ts`): data check count, screen complete, test conditions saved, Garmin sync, backup within 8 days.
- **Pass marks** (`screenItems` in `src/engine/foundation.ts`, `settings.passMarks`): your own pass text per check, used by the screen and retests; scoring stays 0/1/3. Each change leaves a note for Claude to update the Training Philosophy doc.

## Adding exercises before or during a workout (app rule, Dec 16 2026)
App-only addition, not from the program (Tevin: "I need to be able to add exercise during a workout and before a workout easily"). Engine: `src/engine/addExercise.ts`.
- **From your list:** the lift is added to the session (before: the plan's lift list; during: right after the last lift). It is set up like planned lifts — ladder, readiness or lighter sessions, weights rounded to the plate step — and feeds progression like any lift.
- **Something else (sets × reps):** 2–5 sets (1–10 accepted), 1–100 reps, 60 s rest, optional weight per set. Logged in the workout and added to the session's results ("Bicep curls 3 × 10 @ 20 lb"); never progression. Before the workout it is saved as a finisher step with `added: true` and listed under the lifts on Today.
- **Track progress:** makes a new exercise (movement + Weighted/Bodyweight); weighted starts by finding your weight, bodyweight with a max test.
- **Remove:** an added exercise comes out again while none of its sets is done (Today: until the session is done).
- **Keep in the plan:** during a workout, an opt-in box also adds it to that session's plan. Every plan change leaves a "Plan changed in the app" note for Claude.

## Not encoded yet
- Skill structures: Beast (80% strength), Skill Mastery 9-day (80% skills), Skill Legend (100% skills); daily intensity 50/80/100%.
- 5-Set Method and Powerlifting Method set/rep rules (only in videos so far).

## How sessions map to exercises
A plan session's exercises come from its `exercises` list when set; otherwise from its title:
"pull" → pull exercises, "push"/"dip" → push, "leg"/"squat"/"lunge"/"pistol" → legs.
A title containing "test" or "re-test" prescribes a max test for Bodyweight Method exercises. When the variation is a ladder-step choice ("Your ladder step: …"), the test copy asks to pick the hardest step done for 3+ clean reps first.
(`src/engine/session.ts`, tested in `session.test.ts`.)

- Weekly check-in (app rule, not from the program): shows on Sunday, and Monday if missed, only when the week had something logged in it (a brand-new user gets none until there is a week to review). Food intake is averaged over the 7 days before today (today is still being eaten, so a half-logged Sunday never drags the average down); measured maintenance leaves today out for the same reason. Days that look partly logged (under half the median of the logged days) are left out of both, so one snack entered isn't read as a 300 kcal day. Measured maintenance fits a line through the 7-day weight averages (not just the first and last), so one water-heavy week can't swing it, and it can propose a change even when intake was off target; without it, the 100 kcal nudges still wait until the target is hit (Dec 2026 fixes).
- Garmin recovery (app rule, not from the program): the readiness card leads with one verdict. Flags: HRV status low/poor/unbalanced, or HRV under 85% of its 7-day average; resting HR 5+ above the previous week; under 6 hours of sleep. No flags → "Recovery looks normal: train as planned"; one → "train, but don't push extra"; two or more → "go a little easier". Advice only; the check's answers still set the day.
- Progress "How it's going" (app rule): judged on sessions due so far (past days, and today's once done), not the whole week. Training days count lifts, runs, mobility and benchmarks only. Weight change = 7-day average now vs a week ago, the same number Fuel shows; none when the latest weigh-in is more than 3 days old or there's none within 3 days of a week ago (a gap never shows an old difference as "this week").
- Weeks on plan (app rule, not from the program): consistency is counted in weeks, not days, because rest days are part of the plan. A week is on plan when at most one planned training session was missed (skipped sessions and the weekly review don't count as planned). This week counts once it's on plan and never breaks the run while it's still going; a week with nothing planned is skipped. Shown on the finish screen and the "Day done" card from 2 weeks up. (`src/engine/habit.ts`)
- Weekly check-in if-then plan (app rule): the check-in asks for an optional plan for a hard day ("If work runs late, I'll do the short version at 6 pm"). It shows on Today through the 7 days after the reviewed week. Answering the check-in also ticks that week's Review session.
- Posture check measurement rules (thresholds, steady reading, last check/aligned figure, neck angle, set-up checks, hip height, camera angle) live with the shared package: `@sunbranch/posture-check`, `docs/rules.md` in the private posture-check repo (moved Dec 11 2026). Garage Log adds what follows: drills are offered 3× a week with a re-check in 4 weeks, and "Ask Claude to add to my plan" leaves a request; plan changes still go through the plan doc + app.
- 3D body view (app feature, not from the program; `src/engine/anatomy.ts`): the BodyParts3D anatomy model (real bone and muscle shapes, `docs/anatomy-model.md`), posed segment by segment on MediaPipe's 3D joint estimates (world landmarks, saved with each on-device posture check as 99 numbers; no photo). Depth from one photo is an estimate. Muscles are coloured by the posture findings, using the upper/lower crossed patterns (Janda) and common physio teaching, as likely patterns, not a diagnosis:
  - Head forward → upper traps and SCM tight; deep neck flexors and mid back weak. Shoulders forward → chest and lats tight; mid back weak. Hips forward (sway) → hamstrings tight; glute max, abs and hip flexors weak. Knees locked back → quads and calves tight; hamstrings weak.
  - Low shoulder (side S) → lat S tight, upper trap on the other side tight. High hip (S) → QL S tight, glute med on the other side weak. Head tilt toward S → upper trap and SCM S tight. Leaning over foot S → glute med on the other side weak, QL S tight. Knee in (S) → glute med and max S weak, adductors S tight. Knee out (S) → adductors S weak, glute med S tight.
  - The figure combines the current check with the latest saved check of each other view. When two findings disagree on a muscle, the more important finding wins.
- Posture warm-up (app rule; `src/engine/postureWarmup.ts`, setting `postureWarmup`): from the latest check of each view, flagged lines with "work on this" first, one drill each (the first not already picked), at most 3 (about 6 minutes). When on, they're added first in the warm-up of every workout started after (as check-off steps "Posture: …", dose as the target); workouts already started keep what they had. Shown on Plan with the on/off switch; checks older than 6 weeks ask for a re-check. Turned on from Plan or "Add to my warm-ups" on a posture result.
- Soft tissue between segments bends instead of breaking (app rule): lower back (spine, abs, obliques, erectors, QL, lats) blends pelvis → trunk between the hip joints and L1; upper traps and levator scapulae blend neck → shoulder girdle, splenius neck → trunk, around C7; the chest blends trunk → girdle from the breastbone out; hip muscles (glutes, deep rotators, hip flexors) blend pelvis → thigh at the hip joint; hamstrings, quads, sartorius and IT band blend thigh → shank at the knee; calf, Achilles, tibialis, peroneals and the long toe muscles blend shank → foot at the ankle.
- Walking view (app feature, not from the program; `src/engine/gait.ts`): the figure walks in place from the measured standing posture, so everything found standing is carried through the step. Normal joint curves are simplified typical adult walking data (Perry, Winter): thigh angle from vertical 21° at heel strike to −17° at 50 %, knee peak 63° at 70 %, ankle −16° at toe-off; stance 0–62 %. Normal pelvic drop on the swing side 4°, pelvic turn ±4°, trunk counter-turn, arm swing ±16°. A toe-clearance step adds up to 18° of swing hip flexion (with matching knee and ankle) so the swing toe sits ~2 cm above the standing foot mid-swing. Changes the findings add (mild ×1, notable ×1.75; "Exaggerate" ×2.5):
  - Glute med flagged weak on side S (from a hip tilt, weight shift or knee in) → in S stance (12–50 %), the other hip drops 4° more and the trunk leans over S (Trendelenburg).
  - Knee in (S) → the knee caves in a further 6° during S loading (4–50 %); knee out → pushes out 4°.
  - Knees lock back → the standing knee goes 4° past straight at midstance (14–46 %).
  - Hips forward (sway) → at the end of stance (38–58 %) the hip stays 3° more flexed and the trunk leans back 2.5°.
  - Shoulders forward → arm swing cut to 70 % (mild) or 45 % (notable).
  - Head forward, head tilt, low shoulder and weight shift aren't changed by walking: they ride along from the standing pose.
- Walking view, how the body works (app rule): the pelvis shifts 2 cm toward the standing leg; the neck takes back 80 % of the trunk's tilt and turn so the head stays level; arms swing from 20° back to 12° forward; the kneecap follows the shin (70 %). "Working muscles" glows each muscle while it's active in a typical step, by % of that leg's cycle (typical walking EMG, after Perry): shin muscle and toe extensors 56–12; quads 90–18; hamstrings 78–8; glute max 95–25; glute med and min 96–40; TFL 20–45; adductors 46–70; hip flexors 50–72; sartorius 55–70; calf 8–50; Achilles 20–54; tibialis posterior 5–50; peroneals 15–50; long toe flexors 25–54; arch muscles 20–58; erectors around each heel strike; QL 60–100. A muscle flagged weak is shown at 60 %. It's the textbook pattern, not a measurement of your muscles.
- Pain areas and causes (app feature, not from the program; `src/engine/postureEffects.ts`): for each flagged finding, where that pattern commonly causes pain and the usual reasons it develops, following standard physio teaching; shown as places to watch, not a diagnosis, with "see a physio or doctor" for sharp, spreading pain or numbness/tingling. Head forward → neck, base of skull (tension headaches), top of shoulders, jaw. Shoulders forward → front of shoulder (pinch overhead), between the blades, neck. Hips forward → low back, front of hip, back of thigh. Knees locked back → back of knee, front of knee, low back. Low shoulder (S) → top of the high shoulder, neck, low back S. High hip (S) → low back S, SI joint S, outside of the other hip, other IT band. Head tilt toward S → neck S, base of skull. Leaning over foot S → outside of hip S, low back S. Knee in (S) → front of knee, inside of knee, IT band, arch, all S. Knee out (S) → outside of knee, IT band S.
- Feet (app feature, not from the program):
  - Foot turn-out, from a front or back photo (`footAngle` in `src/engine/posture.ts`): the sideways gap between heel and toe, against the foot length your height implies (foot ≈ 0.152 × stature; shoulder − ankle ≈ 0.779 × stature), plus 6° because MediaPipe marks the big toe and the foot's axis runs to the second toe, after undoing the camera's perspective on the toe (foot 0.26 m, phone 2.5 m: toe drawn 10.5 % nearer or further). 0–18° out is OK; 18° mild, 28° notable. Turned in past straight: 3° mild, 10° notable. Needs heel and toe points (on-device detection only).
  - Feet check (`feetFindings`): a full-body photo can't see the arch, so each foot is rated: arch flat / low / normal / high, heel from behind leans in / straight / leans out. Claude suggests the rating from a close-up photo taken from behind (that photo is sent to Claude, not saved) and you confirm or correct it; or you rate by hand with the finger-under-the-arch guide. Flat arch, or low arch with the heel leaning in → notable "low arch, rolls in"; low arch or heel in alone → mild. High arch with heel out → notable; either alone → mild. Saved as a posture log, view `feet`.
  - Muscles: low arch (S) → tibialis posterior, arch muscles (foot intrinsics) and long toe flexors weak; peroneals, calf and Achilles tight; glute med S weak. High arch (S) → arch muscles, tibialis posterior and calf tight; peroneals weak. Foot out (S) → deep hip rotators and calf tight; glute med and tibialis posterior weak. Foot in (S) → TFL/IT band and adductors tight; deep rotators and glute max weak. Knee in (S) also flags tibialis posterior and arch muscles weak. Head forward also flags suboccipitals tight; knees locked back, Achilles tight.
  - 3D: a rated arch rolls that standing foot about its long axis, heel on the floor: 5° mild, 9° notable (in for low, out for high). An illustration of the rating, not a measured angle.
  - Walking: low arch (S) → in S stance (4–56 %) the foot rolls in 7° more and the knee follows (45 % of it). High arch → rolls out 5° (0–50 %). Foot out → rolls off the inner big toe at push-off, 4° (38–64 %). Foot in → lands on the outer edge, 3° (0–30 %). Mild ×1, notable ×1.75. Toes bend at the ball of the foot from 30 % to toe-off so they stay down while the heel lifts.
  - Pain areas: low arch (S) → arch, under the heel (plantar fascia), inside of the ankle, shin, big-toe joint, inside and front of the knee, outside of the hip, all S, and low back. High arch (S) → under the heel, ball of the foot, outside of the ankle, Achilles, shin, IT band. Foot out (S) → big-toe joint, arch, inside of the knee, outside of the hip, Achilles. Foot in (S) → front of the knee, outside of the ankle, front of the hip.
  - Drills: low arch → short foot, slow single-leg calf raise, toe yoga, tripod-foot balance, knee-to-wall calf stretch. High arch → roll the sole, calf stretch, band eversion, balance. Foot out → 90/90 hip switches, figure-4 stretch, knee-to-wall ankle mobilisation, toes-forward goblet squat. Foot in → banded clamshells, lateral band walks, hip-flexor/TFL stretch.
- 3D view start (app rule, Dec 10 2026): the 3D view always opens on the front, including from a feet check; the Front / Side / Back / Feet buttons move the camera.
- 3D reference lines (app rule): a dashed plumb line straight up from between the ankles and dashed level lines at shoulder and hip height, drawn over the body; your own shoulder and hip lines and the middle of your head, shoulders and hips in amber.
- Before and after (app feature, `src/engine/compare.ts`): pick two dates; each date uses the latest check of every view (front, side, back, feet) on or before it. A view not retaken between the two dates is left out. A view checked on only one of the two dates is listed apart ("Not measured on <date>: side") and kept out of the counts and the shared text. The same size on the other side of the line (18° out → 18° in) counts as "switched side", a change. Per finding: a change of severity decides (OK → mild = worse); at the same severity the value decides, counting changes under 1° / 1 % / 0.5 cm as the same (below what a phone photo tells apart). Every value is a distance from the line, so smaller = better; feet ratings score flat 3, low or high 2, heel leaning 1. Flagged before and gone after = fixed; new after = new. The 3D view morphs the figure between the two dates' fused joints (slider, or Play change), muscle colours switch at the halfway point, and bone offsets show before → after. "Share summary" sends a plain-text list of what changed.
- Bone offsets (app feature): how far each joint sits from the reference body after both are scaled to the same shoulder height, 0 = the textbook stack. From the side check: ears over shoulders, shoulders over hips, hips on the shoulder–ankle line. From the front/back check: shoulder and hip height difference, trunk over the feet, head tilt (°), each knee against its hip–ankle line. Centimetres use the height in Settings (shoulder height ≈ 0.818 × stature, ankle ≈ 0.039 × stature); without a height, the reference body's size. Rows are flagged with the matching finding's severity.
