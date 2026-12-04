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
- Rest 5–7 min (default). An exercise can set its own rest range (`restMinutes`, e.g. 3–4 min for walking lunges and hamstring curls).
- **Find your weight** (gym lifts with no working weight yet, e.g. hack squat, cable row, incline bench in Week 1 of the 4-week plan): work up to a weight that goes about 10 reps with 2 left; the app stores it as lifted (converted to kg, not rounded: a 90 lb stack stays 90 lb) as the set-1 weight; prescriptions round only for display. The 4-week plan uses a +2.27 kg (5 lb) jump for these lifts ("+5 lb (2.27 kg)" in Setup). If the logged reps are more than 2 off the target (outside 8–12 for 10), the app warns that the weight is likely too heavy/light and offers "Save anyway" (soft check, never blocks). Over 500 lb (227 kg) it asks the same way. A find entry with 0 reps or no weight saves nothing. "Fix weight" on today's find replaces that log (no duplicate) and overwrites the working weight; deleting a find log restores the weight before it (none for a first find) unless the weight has changed since.
- Weights are stored in kg and shown in the user's unit (whole pounds by default).
- 5-day cycle: Pull / Rest / Push / Legs / Rest.

## Warm-ups
Percent of the first working-set weight: 50%, 70%. Legs: 20%, 50%, 70%.

## Readiness, pain and lighter days
(`src/engine/readiness.ts`, tested in `src/engine/coach.test.ts`.)
- A 20-second check on Today (sleep, energy, pain) sets the day's intensity: good → 100%, slightly off → about 85% (2-Set working sets about 10% lighter), wiped → about 60% (2-Set lifts become a deload).
- ≤ 6 h sleep → no intense skill session; the app keeps a max test on the plan but says to move it to a better-rested day, and treats the day as 85%.
- Pain or a "weird" feeling after the warm-up: fine once warm → −5 kg; last warm-up set felt off → −10 kg; bad → −15–20 kg (the app takes 15). Train lighter, don't skip; stop a lift where pain goes above 3/10.
- "Not feeling 100%" mode (3, 7 or 14 days): with no check that day, the day counts as wiped; with a check, at most 85% and no max tests.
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
- Every done 2-Set working set (and the last Bodyweight set) takes "left in the tank" 0 / 1 / 2 / 3+. Progression still reads only the last Bodyweight set's RIR (2+ adds a rep); the others are kept for review.

## Missed sessions
- Barseagle: a missed session moves to the next day; never log a skip. From the first missed session (app rule: "never miss twice"; it used to wait for 3), Today offers to pick up: one open session gets a calm "still open" card with "Do it today" and "I did it, just didn't log it"; 2+ get "Pick up from today": the first missed session moves to today and every later open session shifts by the same days (spacing kept; races, routines and the weekly review stay put).

## Not encoded yet
- Skill structures: Beast (80% strength), Skill Mastery 9-day (80% skills), Skill Legend (100% skills); daily intensity 50/80/100%.
- 5-Set Method and Powerlifting Method set/rep rules (only in videos so far).

## How sessions map to exercises
A plan session's exercises come from its `exercises` list when set; otherwise from its title:
"pull" → pull exercises, "push"/"dip" → push, "leg"/"squat"/"lunge"/"pistol" → legs.
A title containing "test" or "re-test" prescribes a max test for Bodyweight Method exercises. When the variation is a ladder-step choice ("Your ladder step: …"), the test copy asks to pick the hardest step done for 3+ clean reps first.
(`src/engine/session.ts`, tested in `session.test.ts`.)

- Weekly check-in (app rule, not from the program): shows on Sunday, and Monday if missed, only when the week had something logged in it (a brand-new user gets none until there is a week to review).
- Garmin recovery (app rule, not from the program): the readiness card leads with one verdict. Flags: HRV status low/poor/unbalanced, or HRV under 85% of its 7-day average; resting HR 5+ above the previous week; under 6 hours of sleep. No flags → "Recovery looks normal: train as planned"; one → "train, but don't push extra"; two or more → "go a little easier". Advice only; the check's answers still set the day.
- Progress "How it's going" (app rule): judged on sessions due so far (past days, and today's once done), not the whole week. Training days count lifts, runs, mobility and benchmarks only. Weight change = 7-day average now vs a week ago, the same number Fuel shows.
- Weeks on plan (app rule, not from the program): consistency is counted in weeks, not days, because rest days are part of the plan. A week is on plan when at most one planned training session was missed (skipped sessions and the weekly review don't count as planned). This week counts once it's on plan and never breaks the run while it's still going; a week with nothing planned is skipped. Shown on the finish screen and the "Day done" card from 2 weeks up. (`src/engine/habit.ts`)
- Weekly check-in if-then plan (app rule): the check-in asks for an optional plan for a hard day ("If work runs late, I'll do the short version at 6 pm"). It shows on Today through the 7 days after the reviewed week. Answering the check-in also ticks that week's Review session.
- Posture check (app feature, not from the program; `src/engine/posture.ts`): a screening aid from one photo, not a diagnosis. MediaPipe Pose finds joints on the phone (model + runtime ship in `/pose`, see `docs/pose-model.md`); if it can't start, Claude places the joints and the result is marked rough. Only measurements are saved (log kind `posture`), never the photo. A non-standing pose (a knee bent more than 25°, or feet wider than 2.2× the hips) isn't graded: it asks for a retake. Thresholds (mild / work on this):
  - Front/back: shoulder height 1.5° / 3°; hip height 1.5° / 3°; head tilt (front only) 2° / 4°; weight shift (mid-shoulders vs mid-ankles) 5% / 10% of shoulder width; knee in or out of the hip–ankle line 4° / 8°. Feet tilted more than 3° → "phone may be tilted" warning.
  - Side (the side nearer the camera): head forward (shoulder→ear angle from vertical) 12° / 20°; shoulders ahead of hips 2.5% / 5% of height; hips ahead of the shoulder–ankle line 1.5% / 3%; knees locked back past straight 3° / 6°.
  - Limits tightened Dec 4 after Tevin's first front/back/side checks all read OK (hip tilt 1.7°, hips forward 1.9% passed the first limits); he asked for less tolerance. Each row shows its "OK under" limit. Turned toward the camera → warning.
  - Each finding maps to 2–3 garage drills (`DRILLS`), 3× a week, re-check in 4 weeks. "Ask Claude to add to my plan" leaves a request; plan changes still go through the plan doc + app.
- 3D body view (app feature, not from the program; `src/engine/anatomy.ts`): the BodyParts3D anatomy model (real bone and muscle shapes, `docs/anatomy-model.md`), posed segment by segment on MediaPipe's 3D joint estimates (world landmarks, saved with each on-device posture check as 99 numbers; no photo). Depth from one photo is an estimate. Muscles are coloured by the posture findings, using the upper/lower crossed patterns (Janda) and common physio teaching, as likely patterns, not a diagnosis:
  - Head forward → upper traps and SCM tight; deep neck flexors and mid back weak. Shoulders forward → chest and lats tight; mid back weak. Hips forward (sway) → hamstrings tight; glute max, abs and hip flexors weak. Knees locked back → quads and calves tight; hamstrings weak.
  - Low shoulder (side S) → lat S tight, upper trap on the other side tight. High hip (S) → QL S tight, glute med on the other side weak. Head tilt toward S → upper trap and SCM S tight. Leaning over foot S → glute med on the other side weak, QL S tight. Knee in (S) → glute med and max S weak, adductors S tight. Knee out (S) → adductors S weak, glute med S tight.
  - The figure combines the current check with the latest saved check of each other view. When two findings disagree on a muscle, the more important finding wins.
- Camera angle (app rule): the floor is level. 2D: the heel-to-heel line (front/back) or heel-to-toe line (side) gives the phone's tilt; up to 6° (front/back) or 8° (side) is rotated out before measuring and reported; more asks for a retake. 3D: depth guessed from one photo is never used. The figure takes left–right and height from the latest front (or back) check and forward–back from the latest side check, using the photo's own landmarks (`posture.image`, the points the 2D measurements use; MediaPipe's 3D estimate only for checks saved before Dec 4 2026, because it misplaces the feet enough to tip the figure against the photo), each levelled in its own image plane on the floor line (up to 8°). A direction with no check comes from the anatomy model's neutral stance (the view says to add that check). Neck and head pivot on C7; each shoulder girdle (collarbone, shoulder blade, rotator cuff, pec minor) turns on its sternoclavicular joint to reach the measured shoulder; feet hang flat from the ankles, arms are shown relaxed (arm position isn't posture).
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
- 3D reference lines (app rule): a dashed plumb line straight up from between the ankles and dashed level lines at shoulder and hip height, drawn over the body; your own shoulder and hip lines and the middle of your head, shoulders and hips in amber.
- Before and after (app feature, `src/engine/compare.ts`): pick two dates; each date uses the latest check of every view (front, side, back, feet) on or before it. A view not retaken between the two dates is left out. Per finding: a change of severity decides (OK → mild = worse); at the same severity the value decides, counting changes under 1° / 1 % / 0.5 cm as the same (below what a phone photo tells apart). Every value is a distance from the line, so smaller = better; feet ratings score flat 3, low or high 2, heel leaning 1. Flagged before and gone after = fixed; new after = new. The 3D view morphs the figure between the two dates' fused joints (slider, or Play change), muscle colours switch at the halfway point, and bone offsets show before → after. "Share summary" sends a plain-text list of what changed.
- Bone offsets (app feature): how far each joint sits from the reference body after both are scaled to the same shoulder height, 0 = the textbook stack. From the side check: ears over shoulders, shoulders over hips, hips on the shoulder–ankle line. From the front/back check: shoulder and hip height difference, trunk over the feet, head tilt (°), each knee against its hip–ankle line. Centimetres use the height in Settings (shoulder height ≈ 0.818 × stature, ankle ≈ 0.039 × stature); without a height, the reference body's size. Rows are flagged with the matching finding's severity.
