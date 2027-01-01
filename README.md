# Garage Log

A training app that runs a set of strength progression rules and your season plan. Open it, see today's sessions, log your sets, runs and weigh-ins, and it works out what comes next.

Garage Log is published as the **Garage Log dashboard** in Claude, so your phone, laptop and Claude all share one database. Claude can read your logs, answer the notes you leave it, and update the plan.

## Screens
- **Today**: the day's sessions, a 20-second readiness check, rings for pain-free days, recovery, training and food, and a Get started list for new users.
  - **Start workout** walks through a session set by set with big buttons, a rest timer that beeps and vibrates, and the screen kept on.
  - The note button leaves a message that Claude handles the next time you say "check the Garage Log".
- **Plan**: the week, current phase, races and milestones with countdowns, and the season.
- **Fuel**: calories, protein, carbs and fat against your targets. Inside Claude, a photo or a sentence becomes an estimate you confirm.
- **Progress**: ten training qualities, strength trends, goals and weeks on plan.
- **Log**: every entry, with filters, edit and delete.
- **Menu**: Learn (short lessons), Body (weigh-ins, photos, 3D view) and the posture check.
- **Settings** (person icon): profile, units, exercises, targets, connections, backup and restore.

## Connections
The live connections work only inside Claude.
- **Google Sheets and Drive**: a "Garage Log" sheet that syncs both ways (plan, log, body, fuel), and a weekly backup file in Drive.
- **Garmin**: the *Garage Log Garmin* connector (see `garmin-connector/README.md`) brings in runs, other activities, sleep, heart rate and steps when the app opens and every 3 minutes while it's open. Garmin's Activities CSV export also works from Settings.

## Run it locally
You need Node 20 or newer, and GitHub access to the private `maciastevin/posture-check` package. Without that access `npm install` fails, so the public can't build this repo yet.

```bash
npm install
npm run dev        # http://localhost:5173, also on your LAN for your phone
npm test           # rules, stats, Garmin, sheet sync, backup and restore
npm run build      # type-check + production build into dist/
npm run e2e        # screen tests; build first
```

Locally the app saves to the browser (no sync, no connectors). Hosted in Claude it uses the shared database.

## Limits
- Made for one person's training. It isn't medical advice.
- The screen tests use browser storage or a stand-in for Claude's database, not the live one. Live Garmin, Google and Claude calls aren't covered by automated tests.
- Deleting a lift only undoes its effect on your next numbers if it's that lift's latest entry.

## How it was built
Claude wrote the code. Tevin directed it, and chose among other things the layout of Today, its rings, the two-week posture re-check and being able to add exercises before or during a workout. Claude's page reviews drove many of the later changes, and a separate Claude review on Dec 31, 2026 led to the fixes of Jan 1, 2027.

## Layout

```
src/
  engine/       pure logic + tests: training rules, sessions, dates, stats, Garmin CSV, sheet rows
  data/         model types, storage backends (Claude db / localStorage), React data provider
  components/   guided workout, rest timer, strength card, forms, charts, icons
  screens/      Today, Plan, Fuel, Progress, Log, Learn, Body, Settings
  lib/          units, Google Sheets sync, Drive backup and Garmin sync via connectors
docs/           program rules
```

The rules are written down in [docs/training-rules.md](docs/training-rules.md).
