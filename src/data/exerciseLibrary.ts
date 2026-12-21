/**
 * The exercise library (Dec 21, 2026): every exercise and drill Garage Log uses, with how to do it and why, from
 * the knowledge base in Drive (Fitness Resources: Barseagle program notes 02, 07, 08, 12; the Basic Loaded
 * Mobility Routine; Recipe for Rebar for the hinge work) and the Exercise Knowledge Base doc. Exercise records in
 * the database hold progress; this holds the knowledge. Same id = same exercise.
 *
 * Styles follow the program: pull-ups and dips explosive; second lifts and legs controlled (1–2 s down, fast up);
 * isolation every other session after the two main lifts (1 warm-up set, 1–2 sets to failure); mobility pulsed
 * before training and held after it. No program or author names in shown text.
 */
import type { Quality } from "../engine/qualities";
import type { BodyArea } from "../engine/foundation";

export type ExerciseKind = "lift" | "isolation" | "core" | "mobility" | "movement";
export type ExerciseStyle = "explosive" | "controlled" | "isolation" | "strict" | "mobility";

export interface ExerciseInfo {
  id: string;
  name: string;
  kind: ExerciseKind;
  /** The ladder area it loads or corrects. */
  area: BodyArea;
  style: ExerciseStyle;
  setup: string;
  do: string;
  /** When a rep (or hold) counts. */
  rep: string;
  stop: string;
  why: string;
  does: string;
  muscles: string[];
  qualities: Quality[];
  /** Easier → harder steps for ladder exercises. */
  steps?: string[];
  /** Mobility: how much, before and after training. */
  dose?: { before: string; after: string };
  where: "gym" | "garage" | "both";
}

/** One line on how every set of this style is done (shown on the lift in the workout and in How). */
export const STYLE_CUE: Record<ExerciseStyle, string> = {
  explosive: "Explosive up, full range. The way down needs no slow tempo. Only clean reps count.",
  controlled: "Controlled: 1–2 s down, up fast, full range, no cheating.",
  isolation: "Isolation: 1 warm-up set, then 1–2 sets to failure. Every other session, after the two main lifts.",
  strict: "Strict and slow: no swinging, no kipping.",
  mobility: "Before training: pulse in and out, light to firm, never hold. After training: the holds.",
};

export const STYLE_LABEL: Record<ExerciseStyle, string> = {
  explosive: "Explosive",
  controlled: "Controlled",
  isolation: "Isolation",
  strict: "Strict",
  mobility: "Mobility",
};

const PULSE = "3 × 5 pulses, light → firm, no holds";
const HOLD = "2–3 × 30–60 s hold, or 5–10 reps with a 10–20 s hold";

export const EXERCISE_LIBRARY: ExerciseInfo[] = [
  // ---------- Pull ----------
  {
    id: "pullups", name: "Pull-up", kind: "lift", area: "upper", style: "explosive", where: "both",
    setup: "Hands just wider than shoulders, wrists slightly over the bar, legs together and relaxed.",
    do: "From a full dead hang, pull up fast and hard in one movement. Lower without a slow tempo.",
    rep: "Dead hang to chin over the bar, clean. If the next rep would be bad, pause 2–3 s in the hang instead of grinding.",
    stop: "Sharp elbow or shoulder pain, or pain above 2/10.",
    why: "First pull lift and the strength headline test. 15 opens weighted work; +20 kg × 10 opens skills.",
    does: "Pulling strength and a wide back; explosive reps build speed toward muscle-ups.",
    muscles: ["Lats", "Rhomboids", "Middle and lower traps", "Rear delts", "Biceps", "Brachialis", "Forearms (grip)", "Core"],
    qualities: ["strength", "gymnastics"],
    steps: ["Band-assisted pull-up", "Negative pull-up (jump up, 5 s down)", "Pull-up"],
  },
  {
    id: "cableRow", name: "Seated cable row", kind: "lift", area: "upper", style: "controlled", where: "gym",
    setup: "Feet on the platform, knees soft, sit tall.",
    do: "Pull the handle to the lower ribs, squeeze the shoulder blades, return under control.",
    rep: "Straight arms to handle at the ribs, no torso rocking.",
    stop: "Lower-back or elbow pain above 2/10.",
    why: "Second pull lift, always the same exercise, so progress compares.",
    does: "Horizontal pulling strength; balances all the pressing for shoulder health and posture.",
    muscles: ["Rhomboids", "Middle traps", "Lats", "Rear delts", "Biceps", "Spinal erectors (holding)"],
    qualities: ["strength"],
  },
  {
    id: "gRingRow", name: "Ring row", kind: "lift", area: "upper", style: "controlled", where: "garage",
    setup: "Rings about chest height, body rigid head to heels.",
    do: "Pull the chest to the rings, squeeze, lower under control.",
    rep: "Straight arms to rings touching the chest; hips never sag.",
    stop: "Elbow or shoulder pain above 2/10.",
    why: "Garage stand-in for the cable row.",
    does: "The same horizontal pull, with the trunk working to stay rigid; rings let the wrists turn freely.",
    muscles: ["Rhomboids", "Middle traps", "Lats", "Rear delts", "Biceps", "Core and glutes (plank)"],
    qualities: ["strength", "gymnastics"],
    steps: ["Body at 45°", "Feet walked forward (flatter)", "Feet up on a cinder block"],
  },
  // ---------- Push ----------
  {
    id: "dips", name: "Dip", kind: "lift", area: "upper", style: "explosive", where: "both",
    setup: "Legs straight and slightly in front, quads and abs braced, slight forward lean.",
    do: "Lower under control, drive up hard. Down never faster than up.",
    rep: "Back of the shoulder level with the elbow (about 90°), then full lockout. Shallow reps don't count.",
    stop: "Front-of-shoulder pain, or pain above 2/10.",
    why: "First push lift. 20 opens weighted work; +40 kg × 10 opens skills. Start only after 4 × 15–20 push-ups.",
    does: "Pressing strength through a big range; carries over to handstand push-ups and the top of a muscle-up.",
    muscles: ["Lower chest", "Front delts", "Triceps", "Serratus and lower traps (control)"],
    qualities: ["strength", "gymnastics"],
    steps: ["Negative dip (3–5 s down)", "Dip"],
  },
  {
    id: "inclineBench", name: "Incline bench or chest press", kind: "lift", area: "upper", style: "controlled", where: "gym",
    setup: "Bench about 30°, feet flat, shoulder blades pinched.",
    do: "Lower to the upper chest with elbows about 45°, press.",
    rep: "Touches the upper chest without bouncing, arms straight at the top.",
    stop: "Front-of-shoulder pain above 2/10.",
    why: "Second push lift, never swapped: easier to load and safer for the wrists than push-ups.",
    does: "Loadable pressing for upper-chest size and strength alongside dips.",
    muscles: ["Upper chest", "Front delts", "Triceps"],
    qualities: ["strength", "hypertrophy"],
  },
  {
    id: "pushups", name: "Push-up", kind: "lift", area: "upper", style: "controlled", where: "both",
    setup: "Hands under shoulders, body straight from head to heels, glutes and abs tight.",
    do: "Lower with elbows about 45° from the body, push up.",
    rep: "Chest within a fist of the floor, arms straight at the top, hips in line.",
    stop: "Wrist or shoulder pain above 2/10 (fists or handles for wrists).",
    why: "Endurance test (25+ nonstop) and the base for dips.",
    does: "Pressing endurance and shoulder-blade control; the trunk stays braced like a moving plank.",
    muscles: ["Chest", "Front delts", "Triceps", "Serratus anterior", "Abs"],
    qualities: ["strength", "endurance", "gymnastics"],
    steps: ["Knee push-up", "Incline push-up (hands on a bench or block)", "Push-up"],
  },
  {
    id: "gDeficitPushup", name: "Deficit push-up on blocks", kind: "lift", area: "upper", style: "controlled", where: "garage",
    setup: "Hands on two cinder blocks shoulder-width apart, straight plank.",
    do: "Lower until the chest sinks just below the hands, push up.",
    rep: "Chest below hand level, arms straight at the top, body straight. Only as deep as stays pain-free.",
    stop: "Front-of-shoulder pain.",
    why: "Garage stand-in for incline bench.",
    does: "A deeper chest stretch than a floor push-up, making bodyweight harder and building size.",
    muscles: ["Chest", "Front delts", "Triceps", "Serratus anterior", "Abs"],
    qualities: ["strength", "hypertrophy"],
  },
  // ---------- Legs ----------
  {
    id: "hackSquat", name: "Hack squat (or goblet squat)", kind: "lift", area: "hips", style: "controlled", where: "gym",
    setup: "Back flat on the pad, feet shoulder-width, mid-platform.",
    do: "1–2 s down, up as fast as possible. Warm up at about 20%, 50%, 70% once the weight is heavy.",
    rep: "Thighs at least parallel, heels down, back on the pad. After a bad leg day, leave about 2 reps in reserve.",
    stop: "Knee or lower-back pain above 2/10.",
    why: "First leg lift: the most stable heavy squat, so progress is easy to measure. Never skip leg day.",
    does: "Leg strength and size with little lower-back load; the base for hills and jumping.",
    muscles: ["Quads (main)", "Glutes", "Adductors", "Hamstrings and calves (assist)"],
    qualities: ["strength", "hypertrophy", "power"],
  },
  {
    id: "lunges", name: "Walking lunges", kind: "lift", area: "hips", style: "controlled", where: "gym",
    setup: "Dumbbells at your sides, stand tall. Log the total weight held.",
    do: "Long step, 1–2 s down, drive up and step through.",
    rep: "Back knee just above the floor, front heel down. Reps per leg.",
    stop: "Knee pain above 2/10.",
    why: "Second leg lift: single-leg strength and balance for trail races and obstacles.",
    does: "Each leg works alone, so a weak side can't hide; trains balance and hip control.",
    muscles: ["Quads", "Glutes (max and medius)", "Adductors", "Hamstrings", "Calves", "Core"],
    qualities: ["strength", "endurance"],
  },
  {
    id: "hamCurl", name: "Hamstring curl (machine)", kind: "lift", area: "hips", style: "controlled", where: "gym",
    setup: "Face down, pad just above the heels, hips pressed into the bench.",
    do: "Curl, pause, lower about twice as slow as you lift.",
    rep: "Full curl with the hips down.",
    stop: "Cramp or knee pain.",
    why: "Third leg lift: balances the quads and protects the knees.",
    does: "Knee-flexion strength; helps guard against hamstring strains when sprinting.",
    muscles: ["Hamstrings", "Calves (gastrocnemius)"],
    qualities: ["strength", "speed"],
  },
  {
    id: "squats", name: "Bodyweight squat", kind: "lift", area: "hips", style: "controlled", where: "both",
    setup: "Feet shoulder-width, toes slightly out.",
    do: "Sit the hips back and down, stand up fast.",
    rep: "Hips below knees, heels flat, full stand.",
    stop: "Knee or hip pain above 2/10.",
    why: "The bodyweight leg lift while hips and legs are at Correct, and part of the screen's movement check.",
    does: "Grooves a deep, even squat and full hip and ankle range before load.",
    muscles: ["Quads", "Glutes", "Adductors", "Calves", "Core"],
    qualities: ["mobility", "strength"],
  },
  {
    id: "gSplitSquat", name: "Bulgarian split squat", kind: "lift", area: "hips", style: "controlled", where: "garage",
    setup: "Rear foot on a cinder block, front foot about two feet ahead.",
    do: "1–2 s straight down, drive up fast through the front heel.",
    rep: "Back knee near the floor, front heel down, full stand. Reps per leg.",
    stop: "Front-knee pain above 2/10.",
    why: "Garage stand-in for the hack squat.",
    does: "Heavy single-leg work with only bodyweight; shows any left/right gap; stretches the rear hip flexor.",
    muscles: ["Quads", "Glutes", "Adductors", "Hip flexors (stretched, rear leg)"],
    qualities: ["strength", "mobility"],
  },
  {
    id: "gReverseLunge", name: "Reverse lunge with block", kind: "lift", area: "hips", style: "controlled", where: "garage",
    setup: "Hug a cinder block at your chest.",
    do: "Step back, 1–2 s down, push through the front heel to stand.",
    rep: "Back knee just above the floor, torso upright. Reps per leg.",
    stop: "Knee pain above 2/10.",
    why: "Garage stand-in for walking lunges.",
    does: "Single-leg strength that's kinder on the knees than a forward lunge.",
    muscles: ["Glutes", "Quads", "Adductors", "Hamstrings", "Upper back (holding the block)"],
    qualities: ["strength"],
  },
  {
    id: "gRingCurl", name: "Ring hamstring curl", kind: "lift", area: "hips", style: "controlled", where: "garage",
    setup: "On your back, heels in low rings, hips lifted into a straight bridge.",
    do: "Curl the heels toward the glutes with the hips high; take 3 s to straighten.",
    rep: "Hips up the whole rep, legs fully straight at the end.",
    stop: "Hamstring cramp or lower-back pain.",
    why: "Garage stand-in for the hamstring curl.",
    does: "Hamstrings work at the knee and the hip, with the slow lowering that builds strain resistance.",
    muscles: ["Hamstrings", "Glutes", "Calves", "Lower back (bridge hold)"],
    qualities: ["strength", "speed"],
    steps: ["Hips-up curl", "Slow curl (3 s out)", "Single-leg curl"],
  },
  {
    id: "calfRaise", name: "Seated calf raise", kind: "lift", area: "ankles", style: "controlled", where: "gym",
    setup: "Pad on the lower thighs, balls of the feet on the edge.",
    do: "Full stretch at the bottom, pause, rise as high as you can.",
    rep: "Heel below the step to full rise. Pick a weight where 8–10 are hard; aim for 15+.",
    stop: "Achilles pain.",
    why: "The program's fourth leg item: 3 sets of 15+ on leg day.",
    does: "Calf and Achilles strength for running, jumping and trail descents.",
    muscles: ["Soleus", "Gastrocnemius"],
    qualities: ["strength", "endurance"],
  },
  {
    id: "gCalfRaise", name: "Single-leg calf raise on a block", kind: "lift", area: "ankles", style: "controlled", where: "garage",
    setup: "Ball of one foot on a cinder block, hand on the wall for balance.",
    do: "Lower the heel into a full stretch, rise as high as you can, knee straight.",
    rep: "Heel below the block to full rise. Reps per leg; hold a weight once 20 is easy.",
    stop: "Achilles pain.",
    why: "Garage calf work, and it shows a left/right gap.",
    does: "Calf and Achilles strength on each leg alone; ankle range at the bottom.",
    muscles: ["Gastrocnemius", "Soleus", "Foot muscles"],
    qualities: ["strength", "endurance", "mobility"],
  },
  // ---------- Isolation (every other session, after the two main lifts) ----------
  {
    id: "backExtensions", name: "Back extension", kind: "isolation", area: "hips", style: "isolation", where: "both",
    setup: "Hips on the pad, feet locked. Tense the lower back fully before the first rep.",
    do: "Lower with a flat back, come up fairly fast to a straight line. Hold a plate once bodyweight is easy.",
    rep: "Full range to a straight body, no hyperextending.",
    stop: "Lower-back pain above 2/10.",
    why: "Pull-day isolation for a strong, healthy lower back.",
    does: "Lower-back and glute strength that protects the spine on deadlifts, carries and skills.",
    muscles: ["Spinal erectors", "Glutes", "Hamstrings"],
    qualities: ["strength"],
  },
  {
    id: "shrugs", name: "Dumbbell shrug", kind: "isolation", area: "upper", style: "isolation", where: "both",
    setup: "Dumbbells at your sides (cinder blocks in the garage), arms straight.",
    do: "Shrug straight up toward the ears, pause, lower fully.",
    rep: "Full shrug up and full stretch down, no rolling.",
    stop: "Neck pain.",
    why: "Pull-day isolation: untrained traps cause neck pain and spasms later on skills.",
    does: "Upper-trap strength and size; steadier neck and shoulders.",
    muscles: ["Upper traps", "Levator scapulae", "Forearms (grip)"],
    qualities: ["strength", "hypertrophy"],
  },
  {
    id: "wristCurls", name: "Wrist curl", kind: "isolation", area: "upper", style: "isolation", where: "both",
    setup: "Forearms on a bench, palms up, wrists over the edge.",
    do: "Curl up quickly, lower slowly into the stretch.",
    rep: "Full stretch to full curl.",
    stop: "Wrist or elbow pain.",
    why: "Pull-day isolation for the forearms and grip.",
    does: "Stronger grip and wrists for hanging, carries and the obstacle course.",
    muscles: ["Wrist flexors", "Forearms"],
    qualities: ["strength", "endurance"],
  },
  {
    id: "tricepsPushdown", name: "Triceps pushdown", kind: "isolation", area: "upper", style: "isolation", where: "both",
    setup: "Rope or band at head height, elbows pinned at your sides.",
    do: "Push down to straight arms, spread the rope, return until the forearms pass parallel.",
    rep: "Full lockout, elbows don't move.",
    stop: "Elbow pain.",
    why: "Push-day isolation for the triceps.",
    does: "Lockout strength for dips and pressing; arm size.",
    muscles: ["Triceps"],
    qualities: ["strength", "hypertrophy"],
  },
  {
    id: "lateralRaise", name: "Lateral raise", kind: "isolation", area: "upper", style: "isolation", where: "both",
    setup: "Light dumbbells (or a band under the feet), slight bend in the elbows.",
    do: "Raise out to the sides to shoulder height, lower slowly.",
    rep: "Arms reach shoulder height, no swinging.",
    stop: "Pinching at the top of the shoulder.",
    why: "Optional push-day isolation for the side delts.",
    does: "Shoulder width and balanced delts.",
    muscles: ["Side delts", "Upper traps"],
    qualities: ["hypertrophy"],
  },
  {
    id: "hipThust", name: "Hip thrust", kind: "isolation", area: "hips", style: "isolation", where: "gym",
    setup: "Upper back on a bench, bar padded over the hips, feet flat, shins vertical at the top.",
    do: "Drive the hips up, squeeze the glutes, ribs down; lower with control.",
    rep: "Hips fully extended, no arching the lower back.",
    stop: "Lower-back pain.",
    why: "Added by you: extra glute work. Keep it after the three leg lifts so they still progress.",
    does: "Glute strength and size for sprinting, jumping and a healthy lower back.",
    muscles: ["Glutes", "Hamstrings", "Adductors"],
    qualities: ["strength", "hypertrophy", "power"],
  },
  // ---------- Core ----------
  {
    id: "hangingLegRaise", name: "Hanging leg raise", kind: "core", area: "hips", style: "strict", where: "both",
    setup: "Dead hang, shoulders active, legs together.",
    do: "Raise the knees or legs without swinging, lower slowly.",
    rep: "Knees above the hips (or toes to bar height on the hardest step), no swing.",
    stop: "Lower-back or shoulder pain.",
    why: "Core and hip-flexor strength toward the L-sit test, plus grip for obstacles.",
    does: "Trunk control, compression strength and grip endurance.",
    muscles: ["Abs", "Hip flexors", "Obliques", "Lats and forearms (hang)"],
    qualities: ["gymnastics", "strength"],
    steps: ["Hanging knee raise", "Hanging leg raise to 90°", "Toes to bar"],
  },
  // ---------- Correct drills (mobility) ----------
  {
    id: "m-active-cat", name: "Active cat stretch", kind: "mobility", area: "upper", style: "mobility", where: "both",
    setup: "Kneel, hands far ahead on the floor or a low box.", do: "Sink the chest toward the floor with straight arms, push away; pulse in and out.",
    rep: "Arms straight the whole time, lower back not sagging.", stop: "Shoulder pinching.",
    why: "Overhead reach check: opens overhead without arching the lower back.", does: "More shoulder flexion and upper-back extension.",
    muscles: ["Lats", "Chest", "Triceps", "Mid back"], qualities: ["mobility"], dose: { before: PULSE, after: HOLD },
  },
  {
    id: "m-bridge-hold", name: "Bridge hold", kind: "mobility", area: "upper", style: "mobility", where: "both",
    setup: "On your back, hands by the ears, feet flat (on a box if needed).", do: "Press up into a bridge: hips tucked, core tight, push the shoulders over the hands.",
    rep: "Arms straight, shoulders pushed toward the hands.", stop: "Lower-back or wrist pain.",
    why: "Overhead reach check: loads the overhead position actively.", does: "Strength at the end of shoulder and spine extension.",
    muscles: ["Shoulders", "Triceps", "Upper back", "Glutes", "Hip flexors (lengthened)"], qualities: ["mobility", "gymnastics"],
    dose: { before: "2 × 10 s easy", after: "2–3 × 30 s hold" },
  },
  {
    id: "m-shoulder-dislocates", name: "Shoulder dislocates", kind: "mobility", area: "upper", style: "mobility", where: "both",
    setup: "Wide grip on a band or dowel.", do: "Straight arms, sweep it from the hips over the head to behind you and back.",
    rep: "Arms locked the whole time; narrow the grip as it gets easy.", stop: "Sharp shoulder pain.",
    why: "Overhead reach check: full-circle shoulder range.", does: "Shoulder flexion, rotation and extension under light load.",
    muscles: ["Rotator cuff", "Delts", "Chest and lats (lengthened)"], qualities: ["mobility"], dose: { before: "2 × 5–10 slow", after: "2–3 × 5–10" },
  },
  {
    id: "m-table-rocks", name: "Table rocks", kind: "mobility", area: "upper", style: "mobility", where: "both",
    setup: "Sit, hands behind you with fingers back.", do: "Lift the hips into a tabletop, rock forward and back; squeeze the shoulder blades back and down.",
    rep: "Arms locked, chest open.", stop: "Front-of-shoulder pain.",
    why: "Behind-the-back check: shoulder extension for dips.", does: "More shoulder extension and front-of-shoulder length.",
    muscles: ["Front delts", "Chest", "Biceps", "Glutes and triceps (holding)"], qualities: ["mobility"], dose: { before: PULSE, after: HOLD },
  },
  {
    id: "m-thoracic-bridge", name: "Thoracic bridge", kind: "mobility", area: "upper", style: "mobility", where: "both",
    setup: "Crab position.", do: "Lift the hips, reach one arm over and rotate onto that hand and both feet; alternate.",
    rep: "Even on both sides, hips high.", stop: "Lower-back pain.",
    why: "Behind-the-back check: shoulder extension with upper-back rotation.", does: "Upper-back rotation and extension with shoulder control.",
    muscles: ["Obliques", "Upper back", "Glutes", "Shoulders"], qualities: ["mobility"], dose: { before: "2 × 3 each side", after: "2–3 × 6–10" },
  },
  {
    id: "m-german-hang", name: "German hang", kind: "mobility", area: "upper", style: "mobility", where: "both",
    setup: "Rings or a bar, feet on the floor at first.", do: "Pass through to hang behind you with arms locked; start easy and work deeper slowly.",
    rep: "Arms locked, shoulders relaxed into the stretch.", stop: "Elbow or shoulder pain: it's stressful on tendons.",
    why: "Behind-the-back check: the deepest shoulder-extension builder.", does: "Deep shoulder extension under bodyweight.",
    muscles: ["Front delts", "Chest", "Biceps (lengthened)", "Rotator cuff"], qualities: ["mobility", "gymnastics"],
    dose: { before: "Skip before training", after: "2–3 × 10–30 s" },
  },
  {
    id: "m-wrist-routine", name: "Wrist routine", kind: "mobility", area: "upper", style: "mobility", where: "both",
    setup: "Hands on the floor or a low rung.", do: "Fingers forward, then back, then fists: lean gently into each.",
    rep: "4 rising sets: light, more, more, firm. Tension, not pain.", stop: "Real pain means an injury: rest and get it checked.",
    why: "Wrists check, and before any push-up, dip or handstand work.", does: "Wrist extension range and tissue tolerance.",
    muscles: ["Wrist flexors and extensors", "Forearms"], qualities: ["mobility"], dose: { before: "4 × 5 pulses, light → firm", after: "2 × 30 s each position" },
  },
  {
    id: "m-jefferson-curl", name: "Jefferson curl", kind: "mobility", area: "hips", style: "mobility", where: "both",
    setup: "Stand on a box, legs locked, very light weight.", do: "Tuck the chin and roll down one vertebra at a time, then roll up.",
    rep: "Legs locked, slow all the way.", stop: "Lower-back pain; start very light.",
    why: "Hamstrings check: lengthens the hamstrings and back under control.", does: "Forward-fold range with strength at the end.",
    muscles: ["Hamstrings", "Spinal erectors (lengthened)"], qualities: ["mobility"], dose: { before: "1 × 5 slow, no weight", after: "2–3 × 5–10 with a 10–20 s hold" },
  },
  {
    id: "m-sl-sldl", name: "Single-leg straight-leg deadlift", kind: "mobility", area: "hips", style: "mobility", where: "both",
    setup: "Light weight, one leg, knee soft-locked.", do: "Hinge until the hamstring stretches, keep the back flat, stand up.",
    rep: "Hips square, back flat.", stop: "Lower-back pain.",
    why: "Hamstrings check: length plus hip control on one leg.", does: "Strength in the stretch, plus balance.",
    muscles: ["Hamstrings", "Glutes", "Adductors", "Ankle stabilisers"], qualities: ["mobility", "strength"], dose: { before: "1 × 5 each leg", after: "2–3 × 5–10 with a 10–20 s hold" },
  },
  {
    id: "m-active-lunge", name: "Active lunge", kind: "mobility", area: "hips", style: "mobility", where: "both",
    setup: "Half-kneeling.", do: "Squeeze the back glute, tuck the pelvis, shift forward; pulse. Arm overhead to add.",
    rep: "Hips tucked, glute squeezed, no low-back arch.", stop: "Knee pain on the floor: add a pad.",
    why: "Hip flexors check: fixes the arched-back lunge.", does: "Hip extension range without the lower back taking over.",
    muscles: ["Hip flexors", "Quads (lengthened)", "Glutes"], qualities: ["mobility"], dose: { before: PULSE, after: HOLD },
  },
  {
    id: "m-natural-leg-ext", name: "Natural leg extension", kind: "mobility", area: "hips", style: "mobility", where: "both",
    setup: "Kneel on a pad, feet anchored.", do: "Lean back as far as stays controlled with the hips straight, return.",
    rep: "Hips tucked, glutes on, straight line knees to head.", stop: "Knee pain.",
    why: "Hip flexors check: strengthens the front of the hip and knee at length.", does: "Quad strength in a long position; knee resilience.",
    muscles: ["Quads", "Hip flexors"], qualities: ["mobility", "strength"], dose: { before: "Skip before training", after: HOLD },
  },
  {
    id: "m-horse-squat", name: "Horse squat", kind: "mobility", area: "hips", style: "mobility", where: "both",
    setup: "Feet wide, toes out.", do: "Sit until the thighs are near parallel with knees over toes; push the knees out.",
    rep: "Upright, knees over toes.", stop: "Knee pain.",
    why: "Hips wide check.", does: "Hip abduction range and adductor length.",
    muscles: ["Adductors (lengthened)", "Glutes", "Quads"], qualities: ["mobility"], dose: { before: PULSE, after: HOLD },
  },
  {
    id: "m-straddle-ups", name: "Straddle ups", kind: "mobility", area: "hips", style: "mobility", where: "both",
    setup: "Sit in a straddle, hands in front.", do: "Lift one leg, then both, off the floor without leaning back.",
    rep: "Legs straight, toes up.", stop: "Hip-flexor cramp: rest and shake it out.",
    why: "Hips wide check: active straddle strength.", does: "Strength at end-range hip flexion and abduction.",
    muscles: ["Hip flexors", "Adductors", "Quads"], qualities: ["mobility", "gymnastics"], dose: { before: "Skip before training", after: "2–3 × 5–10 with a 10–20 s hold" },
  },
  {
    id: "m-resting-squat", name: "Resting squat", kind: "mobility", area: "hips", style: "mobility", where: "both",
    setup: "Feet shoulder-width, a post to hold if needed.", do: "Sit in the bottom of a squat, heels down; shift side to side.",
    rep: "Heels down, as little help as possible.", stop: "Knee pain.",
    why: "Deep squat check: makes the deep squat a normal position.", does: "Hip, knee and ankle range together.",
    muscles: ["Glutes", "Adductors", "Calves (lengthened)"], qualities: ["mobility"], dose: { before: "3 × 20 s rocking", after: "Build to 30 s in and out, then minutes" },
  },
  {
    id: "m-active-pigeon", name: "Active pigeon hold", kind: "mobility", area: "hips", style: "mobility", where: "both",
    setup: "Front shin across the body, back leg long.", do: "Square the hips, sink back as far as you can, glutes and back leg engaged.",
    rep: "Hips square, back leg active.", stop: "Knee pain in the front leg.",
    why: "Deep squat check: opens the outer hip that limits the squat.", does: "Hip external rotation range.",
    muscles: ["Glutes", "Deep hip rotators (lengthened)"], qualities: ["mobility"], dose: { before: "Skip before training", after: "2–3 × 30–60 s each side" },
  },
  {
    id: "m-ankle-rocks", name: "Ankle rocks", kind: "mobility", area: "ankles", style: "mobility", where: "both",
    setup: "Half-kneeling, front foot flat.", do: "Drive the front knee forward over the little toes with the heel down; pulse.",
    rep: "Heel glued down.", stop: "Pinching at the front of the ankle.",
    why: "Knee-to-wall check.", does: "Ankle dorsiflexion range.",
    muscles: ["Soleus", "Gastrocnemius"], qualities: ["mobility"], dose: { before: "2 × 10 each side", after: "2–3 × 10 with a 10 s hold" },
  },
  {
    id: "m-short-foot", name: "Short-foot drill", kind: "mobility", area: "ankles", style: "mobility", where: "both",
    setup: "Barefoot, standing or seated.", do: "Shorten the foot by pulling the ball toward the heel without curling the toes; hold.",
    rep: "Toes stay long, arch lifts.", stop: "Cramp: rest.",
    why: "Arches flagged on the posture check.", does: "Arch support from the foot's own muscles.",
    muscles: ["Foot muscles", "Tibialis posterior"], qualities: ["mobility", "strength"], dose: { before: "2 × 20 s each foot", after: "2–3 × 30 s each foot" },
  },
  {
    id: "m-pike-compression", name: "Pike compression", kind: "mobility", area: "hips", style: "mobility", where: "both",
    setup: "Sit with legs straight together, hands beside the knees.", do: "Lift the heels off the floor by pulling the legs toward the chest; lower slowly.",
    rep: "Knees locked, heels clear the floor.", stop: "Hip-flexor cramp: rest.",
    why: "Builds the compression the L-sit test needs.", does: "Hip-flexor and ab strength at end range.",
    muscles: ["Hip flexors", "Abs", "Quads"], qualities: ["mobility", "gymnastics"], dose: { before: "Skip before training", after: "2–3 × 5–10 with a 5 s hold" },
  },
];

/** Movement drills the screen prescribes (they use the lifts above at an easier, slower step). */
const MOVEMENT_DRILL: Record<string, { name: string; target: string; libraryId?: string }> = {
  push: { name: "Correct: slow incline push-up", target: "2 × 8, 3 s down", libraryId: "pushups" },
  pull: { name: "Correct: ring row, feet higher, or 5 s negatives", target: "2 × 6 slow", libraryId: "gRingRow" },
  squat: { name: "Correct: box squat, 3 s down", target: "2 × 8 slow", libraryId: "squats" },
  hinge: { name: "Correct: dowel hinge", target: "2 × 8 slow", libraryId: "m-jefferson-curl" },
  lunge: { name: "Correct: supported split squat", target: "2 × 8 each leg, slow", libraryId: "gSplitSquat" },
};

/** Drills per foundation-screen check, best first (the first goes in the warm-up, the rest are options). */
export const CHECK_DRILLS: Record<string, string[]> = {
  overhead: ["m-active-cat", "m-shoulder-dislocates", "m-bridge-hold"],
  behind: ["m-table-rocks", "m-thoracic-bridge", "m-german-hang"],
  wrists: ["m-wrist-routine"],
  hamstrings: ["m-jefferson-curl", "m-sl-sldl"],
  hipflexors: ["m-active-lunge", "m-natural-leg-ext"],
  hipswide: ["m-horse-squat", "m-straddle-ups"],
  deepsquat: ["m-resting-squat", "m-active-pigeon", "m-ankle-rocks"],
  ankle: ["m-ankle-rocks"],
  arches: ["m-short-foot"],
};

export const movementDrill = (checkId: string) => MOVEMENT_DRILL[checkId];

const BY_ID = new Map(EXERCISE_LIBRARY.map((e) => [e.id, e]));

/** Library entry for an exercise or drill id (a garage or gym variant id resolves to its own entry). */
export function exerciseInfo(id: string): ExerciseInfo | undefined {
  return BY_ID.get(id);
}

/** Library lifts, isolation and core work you can add as your own exercise (not mobility or movement drills). */
export const ADDABLE = EXERCISE_LIBRARY.filter((e) => e.kind === "lift" || e.kind === "isolation" || e.kind === "core");

const BODYWEIGHT_IDS = new Set(["pullups", "dips", "pushups", "squats", "gDeficitPushup", "gSplitSquat", "gReverseLunge", "gRingCurl", "gRingRow", "gCalfRaise", "hangingLegRaise"]);
const LEG_AREAS = new Set(["hips", "ankles"]);
const PULL_IDS = new Set(["pullups", "cableRow", "gRingRow", "shrugs", "wristCurls"]);

/** A new exercise record for a library entry: its method, movement, qualities and own 2-Set targets (calf raises 15/20). */
export function libraryExercise(info: ExerciseInfo): import("../engine/types").Exercise {
  const movement = LEG_AREAS.has(info.area) ? "legs" : PULL_IDS.has(info.id) ? "pull" : "push";
  const bodyweight = BODYWEIGHT_IDS.has(info.id);
  return {
    id: info.id,
    name: info.name,
    movement,
    qualities: [...info.qualities],
    ...(info.id === "pullups" ? { isPullup: true } : {}),
    ...(info.id === "calfRaise" ? { targets: [15, 20] as [number, number] } : {}),
    state: bodyweight
      ? { method: "bodyweight", variation: info.steps?.[0] ?? info.name, testedMax: null, repsPerSet: null, needsRetest: true }
      : { method: "two-set", weightKg: null, incrementKg: 2.27 },
  };
}
