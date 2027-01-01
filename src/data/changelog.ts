/**
 * D1: what changed in each release, newest first. Add an entry with every publish; the app shows the
 * newest one once per device ("What's new") and all of them in Settings → About.
 * Plain words, the way Tevin would describe the change.
 */
export interface Release {
  id: string;
  date: string;
  title: string;
  items: string[];
}

export const RELEASES: Release[] = [
  {
    id: "2027-01-01-foundry-fixes",
    date: "2027-01-01",
    title: "Safer deletes and restores",
    items: [
      "Deleting a lift you logged by mistake takes back the weight or rep increase it caused, and the question says so.",
      "Restoring a backup in a new browser brings back your lifts' progress and your settings too.",
      "A starter plan made in a new Garage Log in Claude now comes with its lifts.",
    ],
  },
  {
    id: "2026-12-21-posture-card",
    date: "2026-12-21",
    title: "Posture on Body, every 2 weeks",
    items: ["Body now shows your latest posture check for each view, which area each finding points to, and when the next check is due: every 2 weeks.", "Check my posture is the main button on Body, with See in 3D beside it."],
  },
  {
    id: "2026-12-21-exercise-library",
    date: "2026-12-21",
    title: "Every exercise explains itself",
    items: [
      "Tap How on any lift or Correct drill for setup, how to do it, when to stop, why it's in your plan, muscles and qualities.",
      "Each lift shows how to move: explosive pull-ups and dips, controlled second lifts and legs, isolation to failure.",
      "Correct drills are pulsed in the warm-up and held after your lifts.",
      "Add exercise now offers calf raises, shrugs, wrist curls, triceps pushdowns, lateral raises and hanging leg raises.",
    ],
  },
  {
    id: "2026-12-19-body-weigh-in",
    date: "2026-12-19",
    title: "Body: one way to weigh in",
    items: ["Body now shows one Log weigh-in button when you have no weigh-ins or the last one is over a week old, says once how long ago it was, and stops projecting from old numbers."],
  },
  {
    id: "2026-12-19-fuel-next-step",
    date: "2026-12-19",
    title: "Fuel shows one next step",
    items: ["Fuel now has one amber button under the calories: log a weigh-in, work out targets, or repeat yesterday's meal for the time of day."],
  },
  {
    id: "2026-12-19-learn-layout",
    date: "2026-12-19",
    title: "Learn layout fixes",
    items: ["Learn's filter chips are full height again, and an opened card shows numbered key rules and red mistake markers without a box inside the box."],
  },
  {
    id: "2026-12-19-log-edit-count",
    date: "2026-12-19",
    title: "Log edits follow the count rule",
    items: ["Editing a test in Log without Rested and Same warm-up now asks whether to count it, and each test row lists what was ticked.", "Readiness rows say how the morning check went, and Edit can change it."],
  },
  {
    id: "2026-12-19-practice-max",
    date: "2026-12-19",
    title: "An unticked first max is practice",
    items: ["A first max test without Rested and Same warm-up now reads \"Practice max, not counted\", gives starting sets until a rested retest, and stays out of Progress."],
  },
  {
    id: "2026-12-19-settings-retest-hint",
    date: "2026-12-19",
    title: "Settings says a retest is due",
    items: ["Foundation and testing in Settings now says which area's retest is due before you open it, and each area line says why it's there."],
  },
  {
    id: "2026-12-19-ladder-first",
    date: "2026-12-19",
    title: "A due retest comes first",
    items: ["When a retest is due, Today shows your ladder above the workout with Retest now as the main button, and the due date in amber-red."],
  },
  {
    id: "2026-12-19-any-screen-finishes-day",
    date: "2026-12-19",
    title: "The screen day finishes however you start it",
    items: ["Saving a foundation screen from anywhere now ticks off that day's screen session, Get started points to it instead of adding a second button, and a test day starts by itself once its screen is saved."],
  },
  {
    id: "2026-12-19-starter-weeks",
    date: "2026-12-19",
    title: "Starter plan ends on its test week",
    items: [
      "A new starter now runs foundation check, baselines, a build week, then a lighter test week, and Plan's block card names each week the same way.",
      "An empty Plan has its own Make my plan button.",
    ],
  },
  {
    id: "2026-12-19-one-pullup-number",
    date: "2026-12-19",
    title: "One pull-up number",
    items: [
      "Your pull-up number is now the same on the goal card, Ten qualities, Road to 2-Set and the test screen, and the Pull-ups chart shows your test results.",
      "Mobility now shows how much it changed since your last screen.",
    ],
  },
  {
    id: "2026-12-18-log-fix-tests",
    date: "2026-12-18",
    title: "Fix a test right in the Log",
    items: [
      "Edit on a test in the Log now lets you change the result and tick Rested and Same warm-up, so a result you forgot to tick can count.",
      "A Readiness filter lists your readiness check-ins, each with Edit and Delete.",
    ],
  },
  {
    id: "2026-12-18-max-test-rules",
    date: "2026-12-18",
    title: "Max tests in a workout follow the testing rules",
    items: [
      "Before your foundation check, a max test in a workout is just practice and doesn't set your working sets.",
      "After it, a max test asks Rested and Same warm-up; without both it's kept but not counted, and your last max stays.",
    ],
  },
  {
    id: "2026-12-18-settings-retest",
    date: "2026-12-18",
    title: "Settings shows where you stand",
    items: ["Foundation and testing in Settings now lists each area's step and retest date, offers the same Retest now as Today when one is due, and includes the newer pain and retest rules."],
  },
  {
    id: "2026-12-18-screen-session",
    date: "2026-12-18",
    title: "The screen day starts the screen",
    items: ["On your foundation screen day, Today shows Start the foundation screen instead of Mark done, and ticks the day off when you save the screen."],
  },
  {
    id: "2026-12-18-evaluate-first-way-in",
    date: "2026-12-18",
    title: "Get started begins with the foundation check",
    items: ["Get started's first step is now Check your foundation (Start true), above making a plan, and Not now says honestly what happens until you screen."],
  },
  {
    id: "2026-12-18-test-days-follow-screen",
    date: "2026-12-18",
    title: "Test days wait for the foundation check",
    items: [
      "Starting a test day before you've saved a foundation check now opens the check first.",
      "A new starter plan keeps Dec 21 – Jan 3 as a break, so the check and test days come after it.",
      "Plan's block card shows a week as Break when a break covers it, even with nothing planned.",
    ],
  },
  {
    id: "2026-12-18-count-choice",
    date: "2026-12-18",
    title: "Tests ask before they don't count",
    items: ["Saving a test without Rested and Same warm-up ticked now asks \"Count this result?\": one tap ticks both and saves, or log it without counting."],
  },
  {
    id: "2026-12-18-body-fat-goal-body",
    date: "2026-12-18",
    title: "Body shows your body fat goal",
    items: ["Body now draws your body fat goal from Goals and races: the target line, the date you're on pace for, and \"goal 12%\" on the body fat tile."],
  },
  {
    id: "2026-12-18-fuel-why-pace",
    date: "2026-12-18",
    title: "Fuel's Why matches your target",
    items: ["Why these numbers now works out the weekly loss from your calorie target itself, and shows what the scale actually did this week beside it."],
  },
  {
    id: "2026-12-18-learn-cards-once",
    date: "2026-12-18",
    title: "Learn shows each card once",
    items: ["Learn no longer repeats a card in For today or the Library, and a card about an area only shows while that area needs correcting."],
  },
  {
    id: "2026-12-17-retest-clears-pain",
    date: "2026-12-17",
    title: "Retests clear old pain",
    items: [
      "A retest's pain map now starts from your current ratings, and \"No pain anywhere\" really clears them, so an area held back only by pain moves up.",
      "When only pain holds an area back, the retest is just the pain map (\"Retest now · pain map\"), and the next retest is dated from it.",
    ],
  },
  {
    id: "2026-12-17-log-tests-counted",
    date: "2026-12-17",
    title: "Log follows the testing rules",
    items: ["Test results in the Log now say when they don't count (rested and same warm-up not ticked), mark your first test, and show the change since your last counted result, the same as Progress."],
  },
  {
    id: "2026-12-17-pain-after-carries",
    date: "2026-12-17",
    title: "Pain after a session changes the next one",
    items: [
      "At the finish, Niggle or Pain now asks where and how bad (0–10).",
      "Above 3/10, the next session that loads that spot opens lighter and says why. Tomorrow's readiness and the Log show it too.",
    ],
  },
  {
    id: "2026-12-17-one-body-fat-goal",
    date: "2026-12-17",
    title: "One body fat goal",
    items: [
      "Your dated body fat goal from Goals and races now shows everywhere: the Aesthetic goal, Food and body, and Fuel. Food and body points you to it instead of keeping a second number.",
      "Weight goals show and take your unit, so a kg goal reads in kg.",
      "A goal set before you'd weighed in starts from your first weigh-in after, so the bar moves from the second one.",
    ],
  },
  {
    id: "2026-12-17-strength-first",
    date: "2026-12-17",
    title: "Strength leads the day",
    items: ["On a day with lifting and a run, Today now puts the lifting session first, with Start workout on the first screen."],
  },
  {
    id: "2026-12-17-starter-evaluate-first",
    date: "2026-12-17",
    title: "Starter plans evaluate first",
    items: [
      "A new starter plan opens with a foundation check week: the screen and easy movement, no lifting. Test days come in week 2.",
      "If your plan has a break, the starter keeps that week easy and starts after it.",
    ],
  },
  {
    id: "2026-12-17-test-rules",
    date: "2026-12-17",
    title: "Test results follow the testing rules",
    items: [
      "A test result counts when you tick Rested and Same warm-up. Otherwise it's kept in the history as not counted, and your last counted result stays on Progress.",
      "A result more than 10% down asks for a retest on a better day before it replaces your number.",
    ],
  },
  {
    id: "2026-12-17-fuel-goal",
    date: "2026-12-17",
    title: "Fuel works toward your body fat goal",
    items: [
      "Fuel's Why these numbers now names your body fat goal from Goals and races, with its date.",
      "Work out my targets starts from that goal. If it has a date, the pace defaults to By <date>: just enough each week to get there, never faster than Steady.",
    ],
  },
  {
    id: "2026-12-17-learn-next-step",
    date: "2026-12-17",
    title: "Learn points to your next step",
    items: [
      "No foundation check yet? Learn opens with a button to start it.",
      "Each area at Correct now shows what held it there (\"Deep squat scored 1\") and when to retest. Once the retest is due, Retest now starts it from Learn.",
    ],
  },
  {
    id: "2026-12-16-goals-and-races",
    date: "2026-12-16",
    title: "Goals and races in Settings",
    items: [
      "Settings has a new second group, Goals and races. Its line shows your next race.",
      "Each number goal shows its quality, a progress bar and where you are now, like \"12 now · goal 15\".",
      "Add or remove races there. The next one sets Season's countdown and the race chip on Today.",
    ],
  },
  {
    id: "2026-12-16-add-exercise",
    date: "2026-12-16",
    title: "Add an exercise before or during a workout",
    items: [
      "Tap + Add exercise under today's lifts, or at the end of the Main section while you train. Pick one of your exercises, or type anything (\"Bicep curls\") and add it as sets × reps.",
      "Sets × reps adds are logged set by set with an optional weight and kept in the session's results; they don't change your lift progression. Tick Track progress to make it a lift of its own.",
      "Added by mistake? Remove it until you've done a set. During a workout, tick Also add it to … in my plan to keep it in the session.",
    ],
  },
  {
    id: "2026-12-11-why-and-season",
    date: "2026-12-11",
    title: "Why, sides, Season and pass marks",
    items: [
      "Each lift on Today says why its numbers are what they are. Fuel has \"Why these numbers\".",
      "The 5-10-5 shuttle is timed both ways; a side gap shows on Agility.",
      "Posture results say what the findings change on your ladder.",
      "Season shows the road to race day, each block on the ladder, and race readiness. About shows what's new and a data check.",
      "Settings → Foundation and testing: edit the pass mark for any check.",
    ],
  },
  {
    id: "2026-12-11-philosophy-everywhere",
    date: "2026-12-11",
    title: "The philosophy, everywhere else",
    items: [
      "Learn opens with the philosophy: four short cards, then a card for each area at Correct.",
      "A finished workout asks about pain and shows your ladder. Change program shows the method ladder and its gates.",
      "Settings has your height and a Foundation and testing section; Goals lists the four goals in their fixed order. Body shows your muscle index.",
      "Data check flags tests saved without their conditions.",
    ],
  },
  {
    id: "2026-12-11-ladder-training",
    date: "2026-12-11",
    title: "Train by the ladder",
    items: [
      "Once you've done the foundation screen, areas at Correct put their drills first in every warm-up, and their lifts go lighter: legs at Correct are bodyweight, 3 s down. Your working numbers don't move.",
      "In a workout, \"Pain during this set?\" asks how much. Above 3/10 the lift stops and that area goes back to Correct until it passes a retest.",
      "Readiness asks about soreness. Today's first ring is pain-free days; steps sit just under the rings.",
      "Plan shows the block week by week (evaluate, correct and build, test week) and why. The weekly check-in shows pain-free days and your next retest.",
    ],
  },
  {
    id: "2026-12-11-quality-tests",
    date: "2026-12-11",
    title: "Measure: ten quality tests",
    items: [
      "Progress now leads with pain-free days, your foundation score and body fat, then all ten qualities as test results against their targets.",
      "Test day: a 3-day test week, one test per quality. Each result saves with how it was done (rested, same warm-up, clean reps), so retests compare like with like.",
      "Tap a quality for its test, history and target. Tests that load an area still at Correct wait until it passes.",
    ],
  },
  {
    id: "2026-12-11-foundation-screen",
    date: "2026-12-11",
    title: "Evaluate first: the foundation screen",
    items: [
      "Start true: a 30-minute foundation screen (pain map, 8 mobility checks, 5 movements), each scored 0, 1 or 3.",
      "Your ladder on Today shows where each area stands: upper body, hips and legs, ankles and feet. Areas at Correct keep their drills and get a retest date 2 weeks out.",
      "Screens and retests show in Log under Tests.",
    ],
  },
  {
    id: "2026-12-10-3d-front",
    date: "2026-12-10",
    title: "3D view opens on the front",
    items: ["The 3D body now always opens facing you, even from a feet check. Tap Feet to zoom in on the feet."],
  },
  {
    id: "2026-12-09-generated-people",
    date: "2026-12-09",
    title: "Posture check: tested on 90 generated people",
    items: [
      "Tested against generated people whose true joint positions are known exactly. Shoulder lines read within about 1°, the neck angle within about 3°.",
      "Hip height is now never rated worse than slightly off: from a photo the hip points follow your upper body, so a lean can look like a tilted pelvis.",
      "With no door frame in the shot, shoulder, hip, head and weight-shift lines are rated no worse than slightly off: a tilted phone looks the same as a tilted body.",
    ],
  },
  {
    id: "2026-12-09-neck-angle",
    date: "2026-12-09",
    title: "Head position: the neck angle clinicians use",
    items: [
      "Side checks now measure the angle from the base of your neck to your ear (the craniovertebral angle), from your outline. 50° or more reads as normal.",
      "Your Dec 9 side photos read 53–58°, normal. The old measure called them forward because the detector puts the ear point about 3 cm too far forward.",
      "New set-up checks: a bowed head in back photos, and a note when a side check shows your other side from last time.",
    ],
  },
  {
    id: "2026-12-09-posture-level",
    date: "2026-12-09",
    title: "Posture check: steadier numbers",
    items: [
      "The app now checks the phone was level using the door frame and wall edges behind you, not the line under your feet. Feet slightly apart front-to-back used to tip every line by a few degrees.",
      "Tested on your Dec 9 photos: four back photos now agree within 1.5° and 3%, where before they swung from one side to the other.",
      "Keep a door frame or wall corner in the shot. A raised chin in the front photo now asks for a retake.",
    ],
  },
  {
    id: "2026-12-09-steady-posture",
    date: "2026-12-09",
    title: "Posture check you can repeat",
    items: [
      "Each view now takes 3 photos. Every line keeps the reading in the middle, so one off photo can't move it, and the app says when your photos disagree.",
      "Show aligned moves your joints to where they'd be with every line on target. Last check draws your previous check faintly over the new photo.",
      "Posture warm-up: your top 3 drills can start every workout. Turn it on from a posture result or on Plan.",
    ],
  },
  {
    id: "2026-12-09-three-new-qualities",
    date: "2026-12-09",
    title: "Three new training qualities",
    items: [
      "Agility (changing momentum), Muscle size and Anaerobic (all-out 30–60 s efforts) join the other seven tags.",
      "They show on Progress now and get their first tests in Block 2: a 5-10-5 shuttle, a muscle index from the scale, and a 60-second all-out effort.",
    ],
  },
  {
    id: "2026-12-09-lighter-sessions",
    date: "2026-12-09",
    title: "Lighter sessions, any day",
    items: [
      "Need an easy day (labs, sick, run down)? Tap Take it easy today on Today, or go to Settings → Training → Lighter sessions.",
      "Pick today only, 3 days, 1 week or 2 weeks. Lifts deload, Bodyweight sets get fewer reps, max tests wait and runs stay easy. End now turns it off.",
    ],
  },
  {
    id: "2026-12-07-finisher-sets",
    date: "2026-12-07",
    title: "Log your finishers set by set",
    items: [
      "Finishers like calf raises 3 × 15 and farmer carry 4 × 40 m now have the big weight and reps (or metres) buttons, Done set and a rest timer, like your lifts.",
      "The next set starts at the weight you just used, and the sets show in the session's results. They don't change your lift progression.",
    ],
  },
  {
    id: "2026-12-06-audit-fixes",
    date: "2026-12-06",
    title: "Bug fixes from the audit",
    items: [
      "Lifts progress the way the rules say: skipping the \"left in tank\" tap no longer stalls pull-ups, dips and push-ups, and 2-Set lifts step up from the weight you actually lifted.",
      "Finishing a workout is safe to tap again after a dropped connection: no lift is logged or moved up twice, and the last set you ticked is kept.",
      "Readiness now lightens Bodyweight lifts (a rep or two fewer) and tells you what it means for today's run.",
      "Today shows when Garmin last updated, what's still missing, and Sync now. Sleep that arrives after your readiness check fills it in; a late Garmin run updates the one you logged by hand.",
      "Fuel: portions don't drift, it warns when your macro goals add up to more than your calories, and flags a saved food logged at two very different calories.",
      "A slow connection keeps loading instead of saving only to this phone. Settings changes no longer undo each other. Routines left open on past days are tidied up.",
      "Smaller fixes: streak days use your local date, no more \"7:60\" paces, runs say how far you actually ran, restore never rolls lifts back, and the Sheet's Body tab has waist and neck.",
    ],
  },
  {
    id: "2026-12-06-portions",
    date: "2026-12-06",
    title: "Change how much you ate",
    items: [
      "Claude's meal estimate asks how much you ate: ¼, ½, ¾, 1, 1½ or 2 servings. Pick ½ for half a plate and the calories and macros halve.",
      "Every logged meal on Fuel has Amount, so you can change it later.",
    ],
  },
  {
    id: "2026-12-06-macro-goals",
    date: "2026-12-06",
    title: "Carb and fat goals",
    items: [
      "Settings → Food and body → Targets has carbs and fat goals. Set one and Fuel shows a bar for it.",
      "Work out my targets now fills in carbs and fat too. If the three add up to more than your calories, Settings says so.",
    ],
  },
  {
    id: "2026-12-06-rings",
    date: "2026-12-06",
    title: "Rings on Today, tidier lists",
    items: [
      "Today: four rings under the week (Recover, Train, Fuel, Steps). Tap Fuel to open it. Weigh-in is a tile below.",
      "Today starts with the date and week instead of a big \"Today\" title; readiness is a slim row until you rate it.",
      "Log, Learn and Settings read as clean lists instead of stacks of boxes.",
    ],
  },
  {
    id: "2026-12-06-design-c-2",
    date: "2026-12-06",
    title: "New look for Fuel, Body, Progress and Plan",
    items: [
      "Fuel: calories left is one big number, with protein, carbs and fat in their own card.",
      "Body opens on your scale: weight with its 2-week change, then body fat, muscle and water, each with a green or amber change pill.",
      "Progress: your four numbers sit in a clean grid, and the pull-up goal is big.",
      "Plan shows each day as a big date; the menu has icons; Log and Learn filters scroll in one row.",
    ],
  },
  {
    id: "2026-12-06-design-c-1",
    date: "2026-12-06",
    title: "New Today and workout layout",
    items: [
      "Today: the week is a row of day bubbles, today's session is big and numbered, and Fuel, Weigh-in and Steps share one row.",
      "Workout: squares show where you are in each lift, and the current set's weight and reps are much bigger.",
    ],
  },
  {
    id: "2026-12-06-looks",
    date: "2026-12-06",
    title: "Try three new looks",
    items: ["Settings → Appearance switches between Garage Bold, Calm Signal (dark slate and teal) and Daylight (light). It's saved on this phone, so try each for a few days and pick a favourite."],
  },
  {
    id: "2026-12-06-weigh-in",
    date: "2026-12-06",
    title: "Cleaner weigh-in card",
    items: ["The weigh-in card on Today drops its big \"Scale\" heading."],
  },
  {
    id: "2026-12-05-garmin-as-of",
    date: "2026-12-05",
    title: "Garmin calories show their time",
    items: ["Fuel's Garmin line says when Garmin last updated today's calories (\"as of 2:15 PM\"). If it's behind your watch, open Garmin Connect to sync, then reopen Garage Log."],
  },
  {
    id: "2026-12-05-tidy",
    date: "2026-12-05",
    title: "Tidier numbers and words",
    items: [
      "Numbers read cleanly: 1,150 kcal, 183.4 lb (no long decimals), a real minus sign on changes, and \"% body fat\" everywhere.",
      "Plan shows a daily routine once, with a strip for each day, and finished sessions open with ⋯.",
      "In a workout, Up next jumps to the current set instead of being a second Done, and the last section is called Finisher.",
      "Progress chips show their units, and Log counts lifts logged outside a workout by their sets.",
      "Closing a posture check you opened from the menu takes you back where you were, not into Body.",
    ],
  },
  {
    id: "2026-12-05-first-ten",
    date: "2026-12-05",
    title: "Easier to start",
    items: [
      "Plan opens on the week your plan starts, not an empty week, and says when it starts.",
      "\"What's this?\" explains max test, find your weight, test day, the two methods and readiness where they first appear.",
      "The Learn card for today matches today's lifts. Plan's second tab is now Season, with your next race on top.",
      "One way into Settings (the profile icon); the menu has Learn, Body and Posture check.",
    ],
  },
  {
    id: "2026-12-05-reachable",
    date: "2026-12-05",
    title: "Easier to tap",
    items: [
      "Small links and buttons are bigger, the 0–10 effort rating is two rows, and the Log grid's days are wider.",
      "Every note and input box is labelled.",
    ],
  },
  {
    id: "2026-12-05-honest",
    date: "2026-12-05",
    title: "Says what actually happened",
    items: [
      "Finishing without lifts says \"No lifts logged\", and a finished day keeps its result in view (\"next time 235 lb\").",
      "The rest timer comes back when you close and resume a workout, can't go below zero, and clears itself after Go.",
      "Readiness shows only when it can change today, with wording for lifting, test and run days. Coaching cards sit below the day's session.",
      "If loading takes too long, a Try again shows. Empty Progress and Plan screens say what to do next, and Settings → About can bring back the setup checklist.",
    ],
  },
  {
    id: "2026-12-05-one-amber",
    date: "2026-12-05",
    title: "Amber means go",
    items: [
      "Amber is now only for the one thing to do next, like Start workout. Links, today markers and the current set are chalk; warnings are a soft tan.",
      "Every \"are you sure?\" looks the same: the question, then the action and Keep.",
      "Delete sits on each Log entry (photo sets too) and each meal, instead of hiding behind Edit or a ✕.",
    ],
  },
  {
    id: "2026-12-05-dialogs",
    date: "2026-12-05",
    title: "Back closes what's open",
    items: [
      "Your phone's Back button or gesture now closes the open sheet (Settings, Learn, the workout, the menu) instead of leaving the app.",
      "On a keyboard, Escape closes it and you land back where you were.",
      "The page behind an open sheet no longer scrolls.",
    ],
  },
  {
    id: "2026-12-05-plan-edits",
    date: "2026-12-05",
    title: "Plan changes do what they say",
    items: [
      "Skip one morning of a daily routine without skipping the whole block.",
      "A missed session moves to the next day without a workout, never onto a day that already has one.",
      "Copy week now names both weeks, and only shows for a week with sessions.",
      "Garage or Gym can't be switched in the middle of a workout, and the title says where you are.",
    ],
  },
  {
    id: "2026-12-05-one-number",
    date: "2026-12-05",
    title: "One number for each thing",
    items: [
      "Today's lift line now matches the workout, lighter on an off day.",
      "Old weigh-ins show as \"last Oct 10\" instead of a current average, and stop driving trends and goals.",
      "Charts, race readiness, the weekly check-in and readiness notes all use your units.",
      "Tests (benchmarks and posture checks) have their own filter in Log and show their results.",
    ],
  },
  {
    id: "2026-12-05-inputs",
    date: "2026-12-05",
    title: "Numbers you can trust",
    items: [
      "Editing a weigh-in or run in Log uses your units (kg, km), and fields you don't touch stay exactly as saved.",
      "Meals, weigh-ins and runs refuse typos like 99,999 kcal or 1,850 lb, and ask before a very big meal.",
      "Save to my foods now starts off, so a one-off meal doesn't become a saved food.",
      "Meal times in Log use a time picker, and dates no longer jump to tomorrow after 6 pm.",
    ],
  },
  {
    id: "2026-12-05-right-day",
    date: "2026-12-05",
    title: "Workouts log on the right day",
    items: [
      "A session on a later day can't be started early; tap Move to today instead.",
      "A past session asks before logging, since it sets your next weights.",
      "All lifts log in the workout screen, so readiness, rest and test checks always apply. An unplanned lift on a rest day starts there too.",
    ],
  },
  {
    id: "2026-12-04-audit-1",
    date: "2026-12-04",
    title: "Fixes from the full review",
    items: [
      "Slightly off plus a pain cut now stack, so a sore day is never heavier than an off day.",
      "Editing a past lift keeps its exact weight unless you change it. A deleted Garmin run stays deleted.",
      "Finishing with nothing logged asks first, a max test needs its reps before you tick it, and Discard asks once more.",
      "Bodyweight reps left in the tank show on the last set before you tick it; if you skip it, extra reps count.",
      "One missed session: Do it today moves just that session. Benchmark days never move.",
      "Posture: no grade when the phone was too tilted or your feet aren't in the shot; lines now sit on the tilted photo. Compare lists views missing on a date and counts a side switch as a change. Old checks ask for a retake instead of showing guessed bone offsets.",
      "Weekly check-in averages the 7 days before today, and the week-ago weight change hides when weigh-ins are stale.",
    ],
  },
  {
    id: "2026-12-04-plumb",
    date: "2026-12-04",
    title: "Reference lines you can trust",
    items: [
      "The 3D figure now stands where your photo shows you, using the same points as the measurements. Before, a 3D estimate of your feet could tip the figure the other way. Checks from now on use this; retake front and side to update yours.",
      "Reference lines are thicker and drawn over the body: a plumb line up from between your ankles, level lines at shoulders and hips, and your own shoulder and hip lines in amber.",
    ],
  },
  {
    id: "2026-12-04-compare",
    date: "2026-12-04",
    title: "Before and after",
    items: [
      "Body → Posture check → Compare dates: pick two dates and see what got better, what got worse and what held, with the numbers.",
      "See the change in 3D: slide or play your figure from one date to the other. Muscle colours and bone offsets follow.",
      "Share summary sends the list as text, ready for a coach, a physio or your notes.",
    ],
  },
  {
    id: "2026-12-04-realism",
    date: "2026-12-04",
    title: "A body that looks and works more like one",
    items: [
      "Look: studio lighting, real shadows on the floor and across the body, and limb muscles that pale into tendon at their ends.",
      "Working muscles: while the figure walks, each muscle glows as it does its job in the step (calves at push-off, shin muscles in swing, glute med on the standing leg). Muscles your checks flag as weak glow less.",
      "Movement: weight shifts over the standing leg, the head stays level, arms swing naturally and the kneecap tracks with the shin.",
      "Muscles view keeps the skull, hands and feet so the figure stays whole.",
    ],
  },
  {
    id: "2026-12-04-feet",
    date: "2026-12-04",
    title: "Feet, and a more detailed body",
    items: [
      "Feet check (Body, Posture check, Check my feet): rate each arch and heel, with Claude suggesting the rating from a close-up photo from behind. You get the muscles involved, exercises, and where it can cause pain up the chain.",
      "Front and back checks now measure how far each foot turns out or in.",
      "The 3D body has about twice the detail and 170 more parts: every lower-leg muscle, the muscles in the sole, Achilles tendon, toes and finger bones, rib cartilage, deep hip rotators, glute min, neck and jaw muscles. Tap Feet to zoom in.",
      "Walking: a low arch rolls in under load and takes the knee with it, a turned-out foot rolls off the big toe, and the toes now bend at push-off. Muscles stretch across the hip, knee and ankle instead of splitting.",
    ],
  },
  {
    id: "2026-12-04-anatomy-walk",
    date: "2026-12-04",
    title: "Watch your posture walk",
    items: [
      "Walking: the 3D figure walks in place with your standing posture, plus the changes your findings are linked with: a hip that drops, a knee that caves in, knees that snap back. The strip under it says what's happening in each step. Slow and Exaggerate help you see it.",
      "Bone offsets: how many centimetres your head, shoulders, hips and knees sit from the textbook stack, with amber lines on the figure. Add your height in Settings for true centimetres.",
      "Pain and causes: where each pattern commonly causes pain (red markers on the figure) and the usual reasons it develops.",
      "More accurate body: shoulder blades and collarbones follow each shoulder, and the lower back and neck bend smoothly instead of moving as blocks.",
    ],
  },
  {
    id: "2026-12-04-anatomy-fused",
    date: "2026-12-04",
    title: "3D figure built from your front and side checks",
    items: [
      "Each direction now comes from the photo that actually sees it: left–right and height from your front check, forward–back from your side check. Guessed depth from a single photo isn't used anymore, which is what tipped the figure.",
      "The head stays on the neck and the feet sit flat under the ankles.",
      "Arms are shown relaxed: arm position in a photo isn't posture and was the least reliable part.",
      "Only one view saved? The other direction shows a neutral stance and the view tells you which check to add.",
    ],
  },
  {
    id: "2026-12-04-anatomy-real",
    date: "2026-12-04",
    title: "Real anatomy in 3D, and camera angle corrected",
    items: [
      "The 3D view now uses a real anatomy model: actual bone shapes and muscles (traps, pecs, lats, glutes, quads, hamstrings, calves and more), posed on your joints segment by segment.",
      "Camera angle is taken out: the floor under your feet sets what's level, so a phone pointed down no longer tips the figure. The view says how much it corrected.",
      "The photo measurements correct small phone tilts too (up to 6°, 8° side-on) using the line along your feet, and say so.",
      "Tap any muscle or bone to name it. Anatomy model: BodyParts3D (CC BY-SA 2.1 JP).",
    ],
  },
  {
    id: "2026-12-04-body-3d",
    date: "2026-12-04",
    title: "Muscles and skeleton in 3D",
    items: [
      "After a posture check, tap \"See muscles and skeleton in 3D\": a figure posed on your measured joints that you can turn and zoom.",
      "Muscles your posture points to show as likely tight (red) or likely weak (blue); tap one to see what it is and why.",
      "Switch between muscles, skeleton or both, and jump to the front, side or back.",
      "Front and side checks combine: the figure shows what both found. Past checks open in 3D from the posture history.",
    ],
  },
  {
    id: "2026-12-04-posture-2",
    date: "2026-12-04",
    title: "Posture check: stricter, with how to stand",
    items: [
      "Tighter limits: smaller tilts and shifts now get flagged (for example hips from 1.5° instead of 2°).",
      "Each finding shows where OK ends (\"OK under 1.5°\") so you can see how close you are.",
      "New \"Get ready\" step for each view: how to set up the phone, how to stand, and how to settle before the photo.",
      "The camera shows a one-line reminder of the stance while you line up.",
    ],
  },
  {
    id: "2026-12-04-posture",
    date: "2026-12-04",
    title: "Posture check",
    items: [
      "New in Body: take a front, side or back photo and the app finds your joints and draws level and plumb lines over it.",
      "It shows what sits off (a low shoulder, a high hip, head or hips forward, knees in or locked back) and how much, in green, amber or red.",
      "Each finding comes with 2–3 garage exercises. Tap \"Ask Claude to add to my plan\" to fold them into your training.",
      "The photo is read on your phone and never saved; only the measurements are, so you can compare checks over time.",
      "The camera has a 10-second timer so you can prop the phone up and step back.",
    ],
  },
  {
    id: "2026-12-03-note-icon",
    date: "2026-12-03",
    title: "Note for Claude moved to the top",
    items: [
      "The note box at the bottom of Today got cut off. It's now the speech-bubble icon at the top of every screen.",
      "The workout note field is tall enough to read what you type.",
      "On narrow phones the sync status shows as a dot; tap and hold it for the full text.",
    ],
  },
  {
    id: "2026-12-03-habits",
    date: "2026-12-03",
    title: "Built around the week",
    items: [
      "Finishing a workout now shows what it did for your week, the session count for the block, and what's up next.",
      "Consistency counts in weeks, not days: miss one session and the week still counts. \"3 weeks in a row on plan\" shows from 2 weeks up.",
      "A missed session gets a calm nudge the next morning (\"still open\"), with \"Do it today\" or \"I did it, just didn't log it\".",
      "The Sunday check-in shows sessions done and asks for one plan for a hard day next week. That plan stays on Today all week.",
      "Answering the check-in ticks the weekly review, so Today doesn't ask twice.",
      "The week strip says how many sessions are done; \"Day done\" names the next session.",
      "Readiness has its own words (\"Rate readiness\"); \"check-in\" now only means the Sunday one. Plan shows \"week 2 of 4\" like Today.",
      "Log folds weigh-ins into each day's summary too; Delete lives inside Edit.",
    ],
  },
  {
    id: "2026-12-03-makes-sense",
    date: "2026-12-03",
    title: "Clearer numbers and fewer surprises",
    items: [
      "The readiness card leads with a plain verdict from your Garmin numbers, and now also flags HRV well under your week or under 6 hours of sleep.",
      "Progress judges the week on what was due so far (\"On track: 1 done, 4 still to come\") instead of \"1 of 5\" on a Tuesday.",
      "Weight change is the same number on Progress and Fuel: 7-day average vs a week ago.",
      "\"Training days\" counts training only, not days you just logged meals.",
      "Log keeps workouts up front; each day's meals fold into one line you can tap.",
      "Today says \"week 2 of 4\", readiness entries say what they decided (\"full session\"), and sleep shows when it came from Garmin.",
      "Starter-plan sessions say plainly whether it's a test or working sets.",
    ],
  },
  {
    id: "2026-12-03-polish",
    date: "2026-12-03",
    title: "Tidier type, bigger taps",
    items: [
      "Text sizes and corner rounding now follow one small set of sizes, so screens look more even.",
      "Small buttons and links are at least 44 px tall, easier to hit with sweaty hands.",
      "Opening the weigh-in tile scrolls the form into view.",
      "Fuel shows the day between its arrows, and the 7-day block stays quiet until there's something to average.",
      "In a workout, the big Finish button appears once everything is ticked; the top Finish is always there for ending early.",
    ],
  },
  {
    id: "2026-12-03-progress-settings",
    date: "2026-12-03",
    title: "A calmer Progress and Settings",
    items: [
      "Progress shows only cards with something in them during your first week of logging; the full set (training load, weekly totals, quality headlines) appears after that.",
      "Settings folds into four groups: Profile & units, Training, Food & body, Connections & backup. Tap one to open it.",
      "The 2-Set cycle date only shows once you've switched a lift to the 2-Set Method.",
    ],
  },
  {
    id: "2026-12-03-ux-audit",
    date: "2026-12-03",
    title: "Smoother first days and clearer screens",
    items: [
      "On a training day, the session comes right after the readiness check; the setup checklist moves below it.",
      "A new plan that starts next week says so on Today instead of \"Rest day\"; with no plan at all, Today says \"Nothing planned\".",
      "The weekly check-in waits until there's a week of logs to review.",
      "Units read the way you'd write them: g, kcal, mi, lb.",
      "Finishing early says exactly what's left: missed sets vs. unticked warm-up steps.",
      "The calorie calculator closes itself after you save. Checkboxes match the app's amber.",
      "Plan: Claude notes show Waiting / Answered, empty sections stay hidden, and a race-free season tells you how to add one.",
    ],
  },
  {
    id: "2026-12-02-steps-calories",
    date: "2026-12-02",
    title: "Steps and calories burned from Garmin",
    items: [
      "Today has a Steps tile: steps so far, your Garmin step goal, and active calories burned. It turns green when you hit the goal.",
      "Fuel shows what Garmin says you burned next to what you ate. Your calorie target already allows for training, so the burn isn't added back.",
      "Comes through the same Garmin sync as sleep and HRV: nothing to reconnect.",
    ],
  },
  {
    id: "2026-12-02-six-lens",
    date: "2026-12-02",
    title: "Fixes from a six-angle review",
    items: [
      "Fixed: meals deleted in the app came back from the Google Sheet (why the soup kept returning).",
      "Fixed: eating the same breakfast every day no longer shows \"Logged twice?\".",
      "New users get a Get started checklist on Today that builds a 4-week starter plan in one tap.",
      "Pain: red flags to watch for, a note when the same spot keeps hurting, and \"Pain? Go lighter\" mid-lift.",
      "Progress counts only training sessions in \"sessions done this week\", opens the strength chart on a lift you've logged, and labels the strength and pull-up step chips clearly.",
    ],
  },
  {
    id: "2026-12-02-foundations",
    date: "2026-12-02",
    title: "Safer data, faster logging",
    items: [
      "Settings → About shows which version you're on, and a banner appears when a newer one is ready.",
      "Fuel: an empty meal slot offers \"Same as yesterday\" in one tap.",
      "Start workout: plates per side under the weight (tap to count the bar or not).",
      "Fixed: the workout summary (and its effort rating) closed by itself when the session turned done.",
      "If a workout fails to save, you see \"Not saved · retrying\" instead of losing it quietly.",
      "Settings → Problems lists anything that went wrong, with a button to send it to Claude.",
      "Settings → Data check finds broken or duplicate records and offers a fix.",
      "A backup goes to your Google Drive automatically once a week.",
      "Readiness check: Garmin sleep, HRV and resting heart rate once the Garmin connector is reconnected.",
    ],
  },
  {
    id: "2026-12-01-coaching",
    date: "2026-12-01",
    title: "Coaching",
    items: [
      "Readiness check before training; lifts get lighter on bad days.",
      "Deload offer when set 1 goes badly; reps-left-in-the-tank on every set.",
      "Sunday check-in with a calorie suggestion; weekly load and mileage checks.",
      "Body fat check with a waist and neck measurement; Spartan benchmarks on Progress.",
      "Learn: 16 new cards and Suggest a topic.",
    ],
  },
];

export const APP_VERSION = typeof __APP_VERSION__ === "string" ? __APP_VERSION__ : "dev";
export const BUILD_TIME = typeof __BUILD_TIME__ === "string" ? __BUILD_TIME__ : "";
