# Garage Log

A training log that runs the Barseagle progression rules for you. Open it, see what today's session is, log your sets, and it works out next time's reps or weight.

It's an installable web app (PWA), so the same app runs on an Android phone, an iPad and a Mac. Data is saved on the device for now; there's an Export/Import backup in Setup.

## What it does today
- **Today**: works out Pull / Rest / Push / Legs / Rest from your cycle start date, and shows the prescription for each exercise: baseline test, Bodyweight Method (4 sets) or 2-Set Method (top set + back-off, with warm-ups and rest times).
- **Logging**: enter reps (and reps in reserve on the last Bodyweight set); the rules update the next prescription.
- **History**: every test and session with its outcome.
- **Setup**: cycle start, variations, the 15 pull-ups / 20 dips gate to the 2-Set Method, switching an exercise to 2-Set, backup and reset.

The rules are written down in [docs/barseagle-rules.md](docs/barseagle-rules.md).

## Run it

Requires Node 20+.

```bash
npm install
npm run dev        # http://localhost:5173 (also on your LAN, so you can open it on your phone)
npm test           # rule-engine unit tests
npm run build      # type-check + production build into dist/
```

## Project layout

```
src/
  engine/        pure rule engine + tests (no UI, no storage)
    types.ts
    progression.ts     Barseagle rules
    session.ts         applies a logged session to app data
  screens/       Today, History, Setup
  store.ts       localStorage persistence
public/          manifest, icon, service worker
docs/            program rules
```

## Roadmap
- Sync with the Garage Log dashboard (phone + laptop) instead of device-only storage.
- Rest timer.
- Skill phases (Beast / Skill Mastery / Skill Legend) and the 5-Set and Powerlifting Methods.
- Run, mobility and race-prep tracking.
