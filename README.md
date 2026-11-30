# Garage Log

A training app that runs the Barseagle progression rules and your season plan. Open it, see today's sessions, log your sets, runs and weigh-ins, and it works out what comes next.

Garage Log is published as the **Garage Log dashboard** in Claude, so your phone, laptop and Claude all share one database. Claude can read your logs, answer the notes you leave it, and update the plan.

## Screens
- **Today**: the plan's sessions for the day (max tests, Bodyweight Method days, runs, Morning 15, weigh-ins).
  - Strength sessions show each exercise's prescription and offer **Start guided**: set-by-set with big buttons, a rest timer that beeps and vibrates, and the screen kept on.
  - Runs and weigh-ins have their own forms. Everything you log is written back to the plan item's results.
  - **Ask Claude** leaves a note that Claude handles the next time you say "check the Garage Log".
- **Plan**: current phase, the week, races and milestones with countdowns, the season timeline, and Claude's notes and to-dos.
- **Progress**: streak, sessions done this week, weekly miles, bodyweight, strength trends, and progress toward the 2-Set Method unlock (15 pull-ups, 20 dips).
- **Log**: every entry, filterable, with delete.
- **Settings** (person icon): profile, units, rest beep, exercises and levels, Google Drive export, Garmin import, backup and restore.

## Connections
- **Google Drive**: creates a "Garage Log — training log" Google Sheet, then appends new rows on each sync.
- **Garmin**: the *Garage Log Garmin* connector (Garmin Personal API, see `garmin-connector/README.md`) pulls runs in when the app opens and every 3 minutes while it's open. Garmin Connect's Activities CSV export still works from Settings as a fallback.

## Run it locally

Requires Node 20+.

```bash
npm install
npm run dev        # http://localhost:5173, also on your LAN for your phone
npm test           # rule engine, stats, Garmin parser, sheet export
npm run build      # type-check + production build into dist/
```

Locally the app saves to the browser (no sync, no connectors); hosted in Claude it uses the shared database.

## Layout

```
src/
  engine/       pure logic + tests: Barseagle rules, sessions, dates, stats, Garmin CSV, sheet rows
  data/         model types, storage backends (Claude db / localStorage), React data provider
  components/   guided workout, rest timer, strength card, forms, charts, icons
  screens/      Today, Plan, Progress, Log, Settings
  lib/          units, Google Drive export via connectors
docs/           program rules
```

The rules are written down in [docs/barseagle-rules.md](docs/barseagle-rules.md).
