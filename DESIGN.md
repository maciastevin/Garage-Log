# Garage Log — DESIGN.md

> The yardstick for every screen. It describes the **existing** "garage workshop" system (brand v2, `src/styles.css :root`) as it should be. It is not a new look. If code and this file disagree, fix the code or change this file in the same commit. Tokens live in `src/styles.css`. Brand source: `claude/garage-log-brand.md` (claude.ai project).
>
> ⚑ marks a place where the code and the brand doc disagree today, with the recommended winner.

---

## 1. Principles

1. **One next thing per screen.** Exactly one filled amber button per view, and it is the step the user should take now.
2. **Readable at arm's length.** The phone sits on a bench or on the floor, so use big numbers, big targets and high contrast.
3. **The engine does the math; the UI shows only the answer.** Show the prescription, not the formula. No rule logic in components (`src/engine/` only).
4. **Calm over busy.** Dark ground, few colours, no decoration. Colour always carries meaning.
5. **Coach in the garage.** Copy is short, plain and specific. No hype, no emoji, no streak guilt.

---

## 2. Colour

### 2.1 Surfaces and text

| Token | Hex | Name | Role |
|---|---|---|---|
| `--bg` | `#121316` | Asphalt | App ground; "inset well" inside cards (inputs, stats, quality cells) |
| `--surface` | `#1C1E22` | Concrete | Cards, sheets, tab bar, tiles |
| `--surface-2` | `#2A2D33` | Steel | Raised: default buttons, chips, tags, meter tracks, selected row |
| `--line` | `#34383F` | Line | 1px borders, dividers, stepper frames |
| `--text` | `#F1EEE6` | Chalk | Primary text; **selected state** (chip/segment fill) |
| `--text-2` | `#C9C6BD` | — | Secondary text, tag text, readouts |
| `--muted` | `#A3A39C` | Dust | Labels, eyebrows, hints, done/past text |
| `--claude` | `#6B6F78` | Claude grey | Dashed outline on Claude output you haven't approved (`.claude-box`, `.card.claude`). Not for data. |

### 2.2 Meaning colours

| Token | Hex | Use for | Never for |
|---|---|---|---|
| `--accent` | `#F2B33D` Safety Amber | The **one** filled primary button per screen (`button.primary`, `.go`), with `--accent-ink #121316` text. Also the focus ring. | Links, warnings, "selected", "current", borders on confirms, decoration |
| `--good` / `--good-bg` | `#5BC17F` / `#1F3327` | Done: ticked sets, done tiles, PRs, finish moment, synced dot | "Go" or primary actions |
| `--danger` | `#E0714F` Alert rust | Destructive actions, errors, over-target, pain, notable posture findings | Mild warnings |
| **new** `--danger-bg` / `--danger-ink` | `#3A2620` / `#F5C9B8` | Error banner (`.banner`), unsaved chip | — |
| **new** `--caution` / `--caution-line` | `#E0B18A`-family text / `#5A4527` | "Take it easy" coaching: deload prompt, caution banner, load warning, mild finding, "need reps" | Errors, actions |
| **new** `--scrim` | `rgba(0,0,0,.55)` | Behind every sheet and menu (one value) | — |
| **new** `--overlay-ink` | `#FFFFFF` | Lines and labels drawn over photos or camera feed only | UI chrome |

⚑ **Amber scope.** The brand says amber is "the ONE primary action per screen, never decorative". The code uses `var(--accent)` 48× for links, warnings, "now" borders, selected tabs and confirm borders. **Brand wins.** Move links to Chalk with underline, "now" and "selected" to Chalk, warnings to `--caution`, and confirm borders to `--line`. **Sanctioned exceptions:** the focus ring, and live workout timing (the `.wk-clock` running clock and the rest ring/bar fill while counting down). Both are documented here so they don't spread.

⚑ **Caution colour.** The brand doc has none. The code uses literal `#5A4527` 3× (`Coach.css`) and amber elsewhere. **Add `--caution` tokens to the brand doc.** A real "easy does it" state exists and needs a colour that isn't amber or rust.

⚑ `.card.session.done` uses `#2F4A35`. Use `--good-bg` like every other done state.

### 2.3 Training-quality tags

Use these only for tags, balance-bar segments and chart series that mean that quality. They are not general-purpose colours.

Ten qualities (Dec 9, 2026: agility, muscle size and anaerobic added; see the Training Philosophy and Testing doc). The tag text comes from `QUALITY_LABEL` (hypertrophy reads "muscle size").

| Strength | Muscle size | Gymnastics | Mobility | Power |
|---|---|---|---|---|
| `--q-strength #E0B18A` | `--q-hypertrophy #D9A3E6` | `--q-gymnastics #C2A8EE` | `--q-mobility #74D3C3` | `--q-power #F29BBB` |

| Speed | Agility | Anaerobic | Cardio | Endurance |
|---|---|---|---|---|
| `--q-speed #B4DC7C` | `--q-agility #E3E07A` | `--q-anaerobic #F5A66B` | `--q-cardio #F08A8A` | `--q-endurance #7FB3E3` |

Cardio = aerobic capacity (VO2 max); Endurance = muscular endurance and long steady efforts. Daylight uses darker values for all ten (≥4.8:1 on its surfaces).

Endurance blue also serves as the **second data series** and **targets/projections** (`.target-line`, `.projection`, protein meter). Chalk is the first series. Chart code must read these tokens, not copy hex (`Charts.tsx SERIES`).

---

## 3. Typography

| Family | Token | Weights | Case | Use |
|---|---|---|---|---|
| Barlow Condensed | `--font-display` | **800** headings & hero numbers; **700** in-card numbers & card titles | UPPERCASE for headings/labels; numbers as-is | h1, h2, brand, `.go` buttons, tile numbers, clocks |
| Barlow | `--font-body` | 400 body, 500 emphasis, 600 buttons/row titles | Sentence case | Everything people read |
| JetBrains Mono | `--font-mono` | 500 | Written case (`.mono`). UPPERCASE only as an eyebrow label | Dates, units, data labels, tags, readouts |

### Type ramp (16px base)

| Token | px | Role |
|---|---|---|
| `--fs-xs` | 11 | Tags, tile labels, axis ticks, set-row headers |
| `--fs-sm` | 13 | Eyebrows, mono data, small notes |
| `--fs-body-sm` | 15 | Secondary text, chips, muted copy |
| `--fs-md` | 16 | Body, inputs, row titles |
| `--fs-lg` | 20 | Small headings, slot names, menu labels |
| `--fs-xl` | 24 | Card headings (`h2` default), lift names, `.go` buttons |
| `--fs-2xl` | 32 | Screen-sheet titles, tile/stat numbers, rest-bar clock |
| `--fs-3xl` | 44 | `h1` page title, headline numbers (kcal left, workout clock) |
| *giant* | 64–128 | Only the workout set target, rep counter, rest clock and camera countdown. Name them `--fs-giant-*` rather than writing literal `rem` values. |

Rules:
- Display caps only on Barlow Condensed headings and on `.eyebrow`/`h3.sub` labels. Body copy is never `text-transform: uppercase`.
- **Units are never uppercased.** ⚑ Today shows "READINESS · 20 S", "LEARN · 2 MIN", "KCAL / DAY". Wrap unit text in `.unit { text-transform: none }`, or keep units out of uppercased labels.
- Numbers ≥ 1,000 get a comma, formatted with one en-US helper (`formatNum`), not bare `toLocaleString()`.
- Numerals that change (clocks, counters, stats) use `font-variant-numeric: tabular-nums`.
- Do not override `h2` size inline. `h2` is already `--fs-xl`. Add a class if a size really differs.

---

## 4. Spacing, radius, elevation, layout

**Spacing.** The code uses a 2-px-step scale with no tokens. Use only these values: **4, 6, 8, 10, 12, 14, 16, 18, 24**. Common pairings:
- Card: padding 16, gap between cards 14.
- Inside a card: 8–12 between rows, 6 between chips.
- Page: `.content` padding 16/14, max-width 680, bottom 110 (clears the tab bar).
- Sheets and overlays: padding 18–20, max-width 560 (full) / 680 (bottom sheet).

Proposed tokens `--space-1..8` = 4/8/12/16/20/24/32/40 are optional later. Don't add a third scale.

**Radius**

| Token | px | Use |
|---|---|---|
| `--radius-sm` | 6 | Tags, pills, small marks, meter tracks |
| `--radius-md` | 10 | Buttons, inputs, chips, inset wells, steppers, confirm boxes |
| `--radius` | 14 | Cards, tiles, `.go` buttons, menus |
| `--radius-lg` | 18 | Bottom-sheet top corners, the "next session" hero card, finish hero |
| `50%` / `999px` | — | Avatars, round ticks, shutter, live-workout pills only |

⚑ `.confirm-inline` uses `8px`. Use `--radius-md`.

**Elevation.** The system is flat: no drop shadows. Depth comes from surface steps: Asphalt (ground) → Concrete (card) → Steel (raised control). Inside a card, use Asphalt for "inset" wells. Overlays sit on a `--scrim`.

| Layer | z-index |
|---|---|
| Top bar, tab bar | 5 |
| Full-screen overlay | 20 |
| Menu / sheet scrim, workout up-next & rest bars | 25 |
| Confirm sheet | 30 |
| What's new | 60 → **bring down to 30** (it is just a bottom sheet) |

**Layout.** Mobile-first single column. Top bar is sticky with safe-area insets. Bottom tab bar has 5 tabs (Today, Plan, Fuel, Progress, Log) at 56px. Overlays respect `env(safe-area-inset-*)`.

---

## 5. Components

Each family below has **one** implementation. Anything new must reuse it or extend it with a variant listed here.

### 5.1 Button

| Variant | Class | Look | When |
|---|---|---|---|
| Default | `button` | Steel fill, Chalk text, Line border, 48 tall, radius-md, 600 | Secondary actions |
| Primary | `.primary` | Amber fill, Asphalt ink | **The one** next action on the screen |
| Hero | `.primary.go` / `.big` | Display caps 24, 56–60 tall, full width, radius | The screen's main CTA (Start workout, Save session) |
| Hero secondary | `.go.secondary-go` | Steel fill, same size | Second option beside a hero, never alone |
| Danger | `.danger` | Steel fill, rust text | Confirming a destructive action |
| Link | `.link-btn` | No fill. ⚑ Chalk/`--text-2` with underline (not amber). ≥44×44 hit area | Tertiary: Edit, Hide, Back to today |
| Danger link | `.danger-link` | Rust text link | Triggering a destructive confirm |
| Icon | `.icon-btn` | 48×48, no fill, `--text-2` icon, must have `aria-label` | Close, menu, note |
| Status toggle | `.status` / `.status.done` | Steel → good-bg/good text | Mark done ↔ Done |

States: hover (desktop only) = none; focus-visible = 2px amber outline, offset 1; disabled = 60% opacity, cursor default; busy = verb + "…" ("Saving…") and disabled.

Retire or fold in: `.wk-finish` (amber pill → default button in the header), `.pain-btn` → `.danger-link`, `.how-link`, `.calc-open`, `.posture-3d-btn`, `.slot-add` vs `.add-btn` (choose one "+" button, 48×48, radius-md).

### 5.2 Chip, tag and pill

- **Chip** (`.chip`): a selectable option. Concrete fill, Line border, radius-md, ≥44 tall, `--fs-body-sm`. **Selected = Chalk fill, Asphalt text** (`.chip.on`) with `aria-pressed="true"`. Done-variant `.done-chip` = good-bg/good.
- **Tag** (`.tag`): read-only label. Mono 11 caps, Steel fill, radius-sm, leading 7px dot in quality colour (`.tag.q-*`). `.tag.plain` has no dot. `.tag.pr` = good.
- **Pill** (`.pill`): status label (Open, Done, You). Same metrics as tag, no dot.
- **Info chip** (`.info-chip`): read-only fact. Concrete fill, Line border.

### 5.3 Segmented control (one component: `<Segmented>`)

A Line-bordered group, radius-md, segments ≥44 tall, `role="group"` + `aria-label`, each button `aria-pressed`. Selected = Chalk fill. Use it for units, Plan view, location, calculator pace/day job, program start.
⚑ Today there are 6 patterns (`.segmented`, `.calc-choice .seg` with amber outline, `.body3d-tabs` with amber underline, `.chips-row`, `.coach-chips`, `.effort-row`). Fold `.calc-choice` and `.body3d-tabs` into `<Segmented>`. Keep `role="tablist"` only where segments switch panels.
For many options (filters, RIR, effort 0–10), use a **chip row**, which follows the same selected rule.

### 5.4 Card and panels

| Kind | Class | Look |
|---|---|---|
| Card | `.card` | Concrete, 1px Line, radius 14, padding 16 |
| Hero card | `.card.session.next` | 2px border, radius-lg. ⚑ Border Chalk, not amber (the Start button inside is the amber) |
| Done card | `.card.*.done` | Border `--good-bg`, title muted |
| Tile | `.tile` | Card metrics, min 112 tall, eyebrow + display number + mono footnote |
| Inset well | `.well` | Asphalt fill, radius-md, padding 10–12 (replaces `.strength`, `.coach-stat`, `.quality-cell`, `.note-box`, `.lock-line`, `.results`, `.coach-sheet`) |
| Row button | `.row-btn` | Full-width left-aligned button, Concrete, Line, radius-md, ≥56 tall (replaces `.repeat`, `.menu-item`, `.program`, `.entry`, `.body3d-item`, `.posture-finding`) |
| Claude output | `.claude-box` / `.card.claude` | 1.5px dashed `--claude` border + `.claude-label` |
| Callout | `.callout` + `.callout.caution` / `.callout.danger` | 3px left bar (Line / caution / rust), Concrete. Replaces `.coach-banner`, `.deload-prompt`, `.if-then-line`, `.dup-card` |
| Banner | `.banner` | Full-width app message under the top bar. `--danger-bg`/`--danger-ink`. `.subtle` = Concrete/muted |

### 5.5 Overlays: one `<Dialog>`, three variants

| Variant | Class | Use |
|---|---|---|
| Full | `.overlay` + `.overlay-head` (h2 + Close icon) + `.overlay-body[.scroll]` | Flows and sub-screens: Settings, Learn, Body, workout, editors, camera |
| Bottom sheet | `.sheet` on `--scrim`, radius-lg top | Short choices: change a session, What's new, confirm sheet |
| Top popover | `.popover` on `--scrim` (merge `.menu-sheet` + `.ask-sheet`) | App menu, note for Claude |

Every variant: `role="dialog"`, `aria-modal="true"`, `aria-labelledby` (its heading). **Escape closes.** On open, focus moves to the first field or the heading. Tab is trapped. On close, **focus returns to the opener**. Scrim tap closes sheets and popovers, but not full overlays that hold unsaved work (those confirm first). ⚑ Today: 0 Escape handlers, no focus return, and What's new lacks `aria-modal`.

### 5.6 Confirm (one `<Confirm>` component)

Use it for anything destructive or unrecoverable: delete, discard, finish with sets left, overwrite a week.
- **Inline** (default): replaces its trigger in place. Line border, radius-md, padding 12. A question sentence, then `[Danger verb] [Keep]`.
- **Sheet**: bottom sheet when the trigger is in a fixed header or bar (Finish workout).
- `role="alertdialog"`, `aria-labelledby` the question, focus moves to the safe button.
- The danger button is `.danger` (rust). It is `.primary` only when the action is the expected next step and not destructive (e.g. "Finish anyway", "Copy week").
- No amber borders. No `role="alert"`. No bare `.actions` without a question.
⚑ Today: 9 sites, 4 containers, 3 roles, 5 cancel labels.

### 5.7 Stepper (one `<Stepper>`)

`[−] value+unit [+]`, 48-px side buttons, ≥64 tall, Line frame, radius-md. Value in display 700 at `--fs-2xl`, tabular, unit in mono below in written case. Buttons have `aria-label="Less reps"` / `"More reps"`. The value is an editable `inputMode="decimal"` field with a label. ⚑ The round 72-px `.counter` in GuidedWorkout is the second design. Retire it.

### 5.8 Set logging and workout

One flow: **WorkoutRunner**. The active set has a 1.5px border, steppers and a Done check (`.check`, 48², good fill when on). The rest timer is the fixed `.rest-bar`, and its fill bar counts down. Effort is a chip row. ⚑ GuidedWorkout + RestTimer (`.counter`, `.rest-ring`, `.set-strip`, `.rir-row`) and the StrengthCard quick form duplicate this. Keep the quick form only for editing past logs.

**Add exercise** (Dec 16 2026): one `AddExerciseSheet` (overlay) used from Today's lift list and from the end of the workout's Main section, as a full-width secondary `.add-exercise-btn` (48 px) labelled "+ Add exercise". Your exercises first as 56 px rows (name + "Weighted · legs"), then library exercises you don't have yet (Dec 21: "New · Isolation · strength"), then "Something else" with sets chips and reps. Sets × reps adds show on the workout card as "Added · not part of your progression"; an added item has a red "Remove <name>" link until a set is done.

**How sheet** (Dec 21 2026): the `.how-link` "How" text button on each lift card and on Correct drill rows opens `HowSheet` (full overlay): eyebrow `Style · Area`, the style cue with a 3px accent left rule (`.how-style`), a two-column `dl` (mono xs labels: Setup, Do, Counts when, Stop if; Before/After training for drills), ladder steps as a numbered list, then Why, What it does, Muscles, quality tags, the pain rule, and a Learn card button when one exists. Under each lift name the style cue shows as `.lift-style` (sm, text-2); hidden on max tests.

### 5.9 Meters, charts, tiles

- Meter: 8px Steel track, Chalk fill, radius-sm. Over target = rust fill. Second series = Endurance.
- Charts: grid in Line, axis in mono 11 Dust, series 1 Chalk, series 2 Endurance, dashed Endurance target. Always offer a table view (`.table-view`).
- Tiles: 2-up grid, eyebrow, number, mono footnote. Done tile = good-bg border + good footnote.

### 5.10 Empty, loading, error

- **Empty state** (`<EmptyState>`): one muted sentence saying what will appear here, plus **one** link-button for the next step when there is one. "Nothing logged yet. Sessions, runs, meals and weigh-ins show up here as you log them." is the model. Bare "No data yet." is not acceptable.
- **Loading**: `.skeleton` blocks in card shape (shimmer, off under reduced motion). Spinner only inside a running action.
- **Error**: inline `.error` (rust) under the field or action. App-level problems go in `.banner`. Failed saves get the `.unsaved-chip`.
- Empty numeric value: en dash "–" (not "—" or "-").

### 5.11 Ticks and icons

The done mark is the SVG `<CheckIcon>` everywhere it stands alone (tiles, rows, toggles). The "✓" glyph is allowed only inside running text. Icons come from `components/Icons.tsx`: 24px, `currentColor`, `aria-hidden` when next to text.

---

## 6. Copy and voice

**Voice.** Coach in the garage: short, plain, specific. Say what to do and the number. No hype, no exclamation marks, no emoji, no streak guilt ("3 weeks in a row on plan" is fine; "Don't break your streak!" is not). Never name programs, authors or coaches in UI. Method names ("2-Set Method") are allowed.

**Case.** Sentence case for every string in source, including headings, buttons and labels. Visual caps come only from CSS on display and eyebrow styles. Use "and", not "&", in headings.

**Verbs (one word per action)**

| Action | Label | Not |
|---|---|---|
| Record a new entry | **Log …** ("Log weigh-in", "Log run", "Log lifts") | "Quick log", "Log weight" (ambiguous) |
| Commit a form that edits or creates a thing | **Save** / "Save {thing}" | "Apply", "Add goal" as submit |
| Open a creation form | **Add {thing}** ("Add meal", "Add a goal" → "Add goal") | Mixed article |
| Mark complete | **Mark done** → toggled state shows **Done** with check, `aria-pressed` | "Set done", "Warm-up done" (fine inside the workout only), "Got it" |
| Destroy saved data | **Delete** (inline row) / **Delete for good** (whole session/log) | ✕ icon as delete; "Remove" |
| Throw away unsaved work | **Discard** | — |
| Back out of a confirm | **Keep** (or "Keep going" mid-workout only) | "Keep it", "Cancel", "Keep bodyweight" |
| Leave a form unsaved | **Cancel** | — |
| Leave a view | **Close** (icon, `aria-label="Close"`) | "Dismiss", "Hide", "Not now" (pick **Hide** for dismissable cards) |
| Busy | "{Verb}ing…" with the real ellipsis | "..." |

**Names (one per thing)**
- Week 1 lift tests: **max test** (bodyweight lifts) and **find your weight** (2-Set lifts). A session holding them is a **test day**. Not "baseline test", "find weight".
- Training terms get a "What's this?" link (`WhatsThis`, definitions in `src/data/glossary.ts`) where they first appear: Today's lift list, the workout's first lift of each method, the readiness card.
- **Settings** is the profile icon only; the menu is Learn, Body, Posture check.
- **Note for Claude** is the thing; buttons that make one say "Ask Claude to …" or "Save for Claude", and the done state says "Saved for Claude" (Claude reads it later, nothing is sent).
- The Sunday review is the **weekly check-in**. The targets calculator is opened by **Work out my targets**. Plan's views are **This week** and **Season**.
- Local mode (opened outside Claude) is described by one sentence, `LOCAL_LINE`.

**Units and numbers**
- Units are lowercase, single-spaced after the number: `lb`, `kg`, `mi`, `km`, `kcal`, `g`, `min`, `s`, `%` (no space). Never "lbs", "sec", "KG".
- Lifts are stored in kg as lifted. Prescriptions round to the plate step (5 lb / 0.5 kg). ⚑ Logged lift display: CLAUDE.md says "rounds to 5 lb", but `liftLabel` rounds to whole lb. **Recommend that the code wins for logged sets** (show what was lifted) and that CLAUDE.md be corrected. Keep 5-lb rounding for prescriptions.
- Sets × reps use "×": `230 lb × 10`. Separators use " · ".
- Numbers ≥ 1,000 get a comma via one en-US formatter: `formatNum(n, digits)` in `src/lib/units.ts` (also strips float noise). Changes use `signed()`: "+1.2", "−0.8" with a real minus (U+2212). Body fat is always "% body fat". Plates read "45 × 2 · 25".
- Times: `32:15`, pace `8:05/mi`.

**Dates**
- Use `formatDay`: "Mon Dec 7", or "Dec 7" without the day of week. Use "Today" for today. Relative ("Monday") only within the next 7 days.
- Clock times: "6 pm" in copy, `18:05` never.
- "Today" is always `localToday()`, never `toISOString().slice(0,10)` (UTC).

---

## 7. Accessibility rules

1. **Targets.** ⚑ The brand says ≥48, while tokens and code use a 44 floor. **Recommendation:** 48 is the default for every control (it is already the base `button/input` height). **44×44 is the hard floor in both width and height**, including link buttons and grid cells (extend the hit area with padding if the visual must stay small). **One exception:** the Log week grid. Seven day cells plus the week label and total can't each be 44 wide on a phone, so the cells are 44 tall, fill their column with no gap (about 32 px wide at 360 px, 38 at 412), and the whole row is tappable. That is above the WCAG 2.5.8 minimum of 24 px. Tapping a week's label is not needed: every day opens on its own. Update the brand doc to "48 default, 44 minimum".
2. **Dialogs.** Follow §5.5: role, aria-modal, labelled, Escape, focus in, trap, focus back.
3. **Labels.** Every input has a visible `<label>` (or `aria-label` when the visual label is the surrounding heading). A placeholder is a hint, never the label.
4. **Toggles.** Every selectable chip, segment or toggle button sets `aria-pressed` (or `aria-selected` in a tablist).
5. **Name matches label.** The accessible name contains the visible text. "✓ Done" is announced as "Done", pressed, not "Mark not done".
6. **Live regions.** Save status, rest timer end and camera countdown use `role="status"` / `aria-live`. Destructive confirms use `alertdialog`, not `alert`.
7. **Colour is never alone.** Done/missed/planned dots also differ by fill vs ring. Severity also has a word ("mild", "notable").
8. **Contrast.** Text ≥ 4.5:1 on its surface, large display numbers and icons ≥ 3:1. `--claude` grey is for outlines only, never for text or data marks.
9. **Reduced motion.** Every `transition`/`animation` has a `prefers-reduced-motion: reduce` off-switch, including the rest pill, shutter press and 3D auto-rotate.
10. **Focus ring.** 2px amber `:focus-visible` outline stays global. Don't remove it.

---

## 8. Do / Don't

**Do**
- Use one filled amber button per screen, for the next step.
- Show Chalk fill for "selected", green for "done", rust for "danger", caution brown for "easy does it".
- Reuse `<Dialog>`, `<Confirm>`, `<Segmented>`, `<Stepper>`, `<EmptyState>`, `.well`, `.row-btn`, `.callout`.
- Write sentence-case strings and let CSS do the caps. Keep units lowercase.
- Format through `formatDay`, `formatNum`, `lib/units.ts`.
- Put new CSS next to the component and **edit the existing rule** instead of appending a second one.

**Don't**
- Colour links, warnings, borders, tabs or "current" markers amber.
- Hardcode hex or rgba outside `:root` (photo overlays use `--overlay-ink`).
- Inline `style={{}}` for anything except computed widths, heights or positions.
- Ship a dialog without Escape and focus return, or a confirm without a question and a "Keep".
- Use placeholders as labels, ✕ as delete, or "✓" as a standalone icon.
- Introduce a font size, radius or spacing value that isn't in §3/§4.
- Uppercase a unit, use emoji or exclamation marks, or name the program's author.

---

## 9. Code ⇄ brand disagreements (summary)

| Topic | Brand doc | Code today | Recommend |
|---|---|---|---|
| Amber scope | One primary action, never decorative | 48 uses: links, warnings, now/selected, confirm borders | **Brand.** Exceptions: focus ring, live workout clock/rest fill |
| Caution colour | None | `#5A4527` ×3 + amber warnings | **Code's need.** Add `--caution` tokens to brand |
| Tap targets | ≥48 | 44 floor (30×), 48 base; some <44 wide | **48 default, 44 hard floor** (update brand wording) |
| Units case | Never uppercased | Uppercased inside eyebrow/tag/label/method | **Brand** |
| Display weight | 700–800 | Same role at 700 and 800 (`.tile-num`) | 800 headings/hero, 700 in-card (document in brand) |
| Done border | good-bg | `#2F4A35` on session card | **Brand token** |
| Lift display rounding | (CLAUDE.md) 5 lb | Whole lb for logged sets | **Code** for logged, 5 lb for prescriptions. Fix CLAUDE.md |
| Error banner colours | Not specified | `#3A2620` / `#F5C9B8` literal | Add `--danger-bg`/`--danger-ink` to brand |

## 10. Appearance trial (Dec 2026)

Three looks from the redesign canvas (https://claude.ai/artifact/LXbqRti9MWS5gkiZNbs9Qb) can be switched in
Settings → Appearance while Tevin picks one. Garage Bold (everything above) is the default. The choice is saved on
the device (`localStorage["garage-log:theme"]`), set on `<html data-theme>` before first paint, and updates
`<meta name="theme-color">`. Code: `src/lib/theme.ts`, token blocks at the top of `src/styles.css`.

Only tokens change; layouts are shared. Every rule above still holds, with these swaps:

| Token | Garage Bold | Calm Signal | Daylight |
|---|---|---|---|
| Surfaces | Asphalt / Concrete / Steel | Slate #101418 / #1A2026 / #232B33 | Paper #F3F4F1 / #FFFFFF / #EAECE7 |
| Accent (one primary action) | Safety Amber #F2B33D | Teal #3CC7B4 | Blue #2350D8 |
| Type | Barlow Condensed caps, Barlow, JetBrains Mono | Manrope for everything | Plus Jakarta Sans for everything |
| Caps and tracking (`--caps`, `--track`) | uppercase, 1× | none, 0.25× | none, 0.25× |
| Radius sm / md / base / lg | 6 / 10 / 14 / 18 | 10 / 14 / 20 / 24 | 10 / 14 / 18 / 22 |
| Tab bar | flat, chalk active | floating pill, teal active | flat, blue active |

Daylight is a light theme: training-quality colours are darker so tags stay at 4.5:1 on white, and cards get a
1 px shadow. New CSS must use `var(--caps, uppercase)` and `calc(<n>em * var(--track, 1))` instead of hard
uppercase and letter-spacing, and colour only through tokens (chart series use `--series-1/2`; the logo mark's amber
variant follows `--accent`). When a look is chosen, fold it into §2–§4 and remove the other two.

### 10.1 Design C layouts (Dec 2026, shipping in batches)

Tevin chose Design C's layouts ("most useful"); all three looks above still apply on top. Built so far:

- **Today rings (Dec 6, Tevin: "make it as rings"):** under the week strip, four rings (`TodayRings`):
  Recover = Garmin sleep score /100, Train = today's sessions done (Morning routine excluded), Fuel = kcal eaten
  of target (centre shows kcal left), Steps = steps of the Garmin goal. Ring colours are quality tokens
  (mobility, strength, endurance, speed), never the accent. A ring with no data shows "–". Weigh-in moved to the
  tiles below. The "Today" h1 is visually hidden on today (the date line leads); readiness before it's rated is a
  ruled row, not a box.
- **Lists, not boxes:** Log days are one list each (entries are rows), the Learn library is one list of short
  rows (opens in place), and Settings groups stack as one list with body-weight titles.
- **Today:** the week strip is a row of day bubbles (dashed = planned, green ring = some done, filled green =
  done, rust ring = missed; the selected day gets an outer ring). The next session is the page's hero: no card
  box, a 56 px title, lifts numbered 01, 02… with the prescription right-aligned. (The Fuel / Weigh-in / Steps stat row
  of batch 1 was replaced by the rings.)
- **Workout:** each lift shows one square per set (filled = done, outlined = current). The current set's
  steppers stack full-width with 64 px numbers and 96 px −/+ buttons. The rest bar clock is 44 px.

- **Fuel:** calories left is an unboxed hero (88 px number + "left"/"over"), eyebrow "Eaten X of Y kcal", Garmin
  line in plain text; protein, carbs and fat sit in their own card. Under the hero, today only, sits the page's one
  amber button (`.fuel-next`, `fuelNextStep`): "Log a weigh-in", else "Work out my targets", else the current slot's
  "Lunch: same as yesterday", else "Photo of lunch" (or "Add lunch" without photos). Nothing else on Fuel is amber
  above the tab bar.
- **Body:** with no weigh-ins, the scale summary is one line and an amber "Log weigh-in" (no empty cards); over 7 days
  stale, it adds "Last weigh-in Dec 8 · 10 days ago" in `--caution` and the same button, and the cards drop their trend
  line, projection and the FFMI "reached" pill (page review, Dec 19).
  Under the scale sits the posture card (D3): the latest check of each view as rows, each flagged area's rung, "Next
  check Dec 18" (`--caution` once due), the amber "Check my posture" and "See in 3D" beside it; photos follow, with
  "Take photo set" not amber. Otherwise it opens on the scale (`ScaleSummary`): 72 px 7-day weight with a 2-week change pill, then body fat,
  muscle and water tiles. Pill colour follows the goal direction (`GOOD_WAY`: weight and body fat down, muscle up,
  water neutral): green toward it, caution ring away, grey flat.
- **Progress:** the four numbers are a ruled 2×2 stat grid; Road to the 2-Set Method leads with the pull-up max
  big ("6 of 15 pull-ups in one set").
- **Plan:** each day is a stacked weekday + big date (today = filled circle); the full date stays for screen
  readers (`.sr-only`).
- **Log and Learn:** filter chips are one scrolling row (`.chips-row.scroll`), which never shrinks below its 44 px chips. Learn's list of cards is one boxed `.lesson-rows`; inside an opened card, key rules are a plain numbered list and mistakes keep their red markers (`.lesson-list`, no inner box).
- **Menu:** each item has an icon square, name, hint and chevron.
- In Calm Signal and Daylight, quality tags are capitalised ("Strength") since those looks drop all-caps.

### 10.2 Philosophy rebuild (Dec 2026, shipping in stages)
Screens follow the "built around the training philosophy" mockups (design canvas, boards A1–H6). The name stays
Garage Log.
- **Stage 1, evaluate first:** Start true (goals in fixed order, then how we start), the foundation screen as a
  full overlay (pain map, then one check per step: what to do, where the phone goes, "Look for", three score rows
  3 / 1 / 0 as `.row-btn` with a coloured number square: good / caution / rust), results (big score out of 39, one
  card per area with its ladder step as a pill), and the ladder card on Today (area, step number and name in
  mono, step colour: muted Evaluate, caution Correct, good Build and up; retest date on its own muted line).
  Dec 18: while Get started shows, "Check your foundation" is its step 1 with the amber "Start true" (Create my plan
  turns amber only after the screen), and the ladder card hides its own unscreened "Evaluate first" card, so a new
  user has one way in. Dec 19: when a retest is due, the ladder card moves above the sessions and its "Retest now"
  is Today's one amber button (Start workout and Get started go quiet); a due date reads "Retest due Sat Dec 19" in
  `--caution`.
- **Stage 2, measure:** Progress opens with a 3-cell stat row (pain free, foundation, body fat: the goals' order),
  then "Ten qualities": one ruled row per quality (tag in a fixed column, result bold, target muted, change vs
  last test in mono at the right: good up, caution down). Quality detail and the test day are full overlays; a
  test result uses the stepper with a 72 px number and a conditions checklist.
- **Stage 3, train:** Today's rings lead with Pain free (good green) then Recover, Train, Fuel; steps are a muted
  centred line under them. Correct drills are warm-up steps named "Correct: …". A gated lift shows its reason in
  the existing caution `lift-why` line. "Pain during this set?" is a link under the lift that opens a 0–10 chip
  row; the noted pain shows as a `.callout` (caution up to 3, danger above). Plan's block card: one row per week
  with a 3 px left bar in the week's colour (evaluate mobility, correct caution, build good, test amber, break
  and not planned line), the current week on the Asphalt well.
- **Stage 4, the rest:** Learn's first section is the philosophy series as `lesson-row`s, then "For where you
  are" lesson cards. Change program opens with the method ladder (rungs with a 3 px left bar: amber now, good
  passed, line ahead) and each lift's area rung in mono. The finish screen adds an "Any pain now?" chip row and a
  "Your ladder" list. Niggle or Pain opens "Where?" (pain map site chips) and "How bad, 0–10?" (11 chips, 44 px
  wide), then a caution callout when it carries; readiness and the Log row repeat it in `--caution` text (Dec 17). Body adds a Muscle index scale tile. Settings adds Height and "Foundation and testing".
- **Follow-ups (Dec 11):** Today's lift rows add a `--text-2` why line under the name; Fuel's macros card ends in a
  "Why these numbers" disclosure; the shuttle test takes two time fields; posture results add a "What this changes"
  callout with each area's rung; Season opens with a 64 px day count, then blocks with a 3 px left bar in the
  block's ladder colour; About leads with What's new, then a data check list with good / caution pills; pass marks
  are a disclosure of labelled fields in Foundation and testing.
- **Settings group order (page review, Dec 16):** Profile and units, then **Goals and races** (hint = the next race
  and its date, else "Your four goals, number goals and races"), Foundation and testing, Appearance, Training,
  Food and body, Connections and backup, About. Goals and races holds the four goals in fixed order (H3), then each
  number goal as a ruled row: title + quality tag (strength, endurance; body fat and weight read "aesthetic"), an
  8 px `.meter-track` bar, and a mono line "12 now · goal 15 by May 15"; Done and Retire share one line. Races are
  ruled rows (name, date and days to go in mono, Remove → `Confirm compact`) with a name + date form; the next race
  sets Season's count and Today's race chip.
- **One body fat goal (page review, Dec 17):** the Aesthetic row and Food and body show the same goal. While a
  dated body fat goal exists, Food and body's "Body fat goal (%)" is a read-only mono line ("12% by May 15 · set in
  Goals and races") in place of the input. Weight goals use the user's unit in the line and the Target label.
  Body's body fat tile adds a mono `--fs-xs` muted "goal 12%" under its pill (Dec 18).
- **Learn's next step (page review, Dec 17):** Learn has at most one amber button. Before any screen: an "Evaluate
  first" card with "Start the foundation check" (opens the screen). Once screened, each area at Correct heads its
  card with a line: area name, its own findings in mono ("Deep squat scored 1 · Knees 4/10") and "Retest due Dec 22"
  in caution; once due, the first due area's line carries the amber "Retest now" (the others read "Retest now" as text).
- `.well`, `.row-btn` and `.callout` now exist in `styles.css` (§5.4); new screens use them.
