# Garage Log — notes for Claude

- Stack: Vite + React 18 + TypeScript, vitest. Built output is published as the Garage Log dashboard artifact
  (slug `8c567568-6441-4017-ac4c-6c76af39423d`), so the app and the dashboard are the same page and database.
- Data: `src/data/backend.ts` picks the artifact's shared db (`claude.use("db")`) when hosted in Claude, else
  localStorage (`garage-log:v2:<collection>`) for `npm run dev`. Collections: items, requests, activity,
  exercises, logs, settings (doc `app`). Shapes in `src/data/model.ts`.
- Look and feel: follow `DESIGN.md` (colours, type, components, copy, accessibility). If code and DESIGN.md disagree, fix one of them in the same commit.
- Keep training rules in `src/engine/` as pure functions with tests. UI must not re-implement rules.
- The posture check (measurement rules, steady reading, pose detection, model, photo overlay, how-to-stand text) is
  the shared private package `@sunbranch/posture-check` (repo maciastevin/posture-check, pinned by commit in
  package.json; the business app maciastevin/posture-analysis-business-app uses it too). Change rules there, with
  its `docs/rules.md` and tests, then bump the pin here (`npm i github:maciastevin/posture-check#<sha>`). Garage
  Log keeps what's its own: the check screen, 3D body, compare, warm-up, feet look. CI needs the
  `POSTURE_CHECK_TOKEN` secret (`scripts/git-auth.sh`). Don't copy package code into this public repo.
- Any change to a rule: update `docs/barseagle-rules.md` and the tests in the same commit.
- Before committing: `npm test` and `npm run build` must pass.
- Units: strength stored in kg as lifted (a found weight is kept, not rounded; prescriptions round to the plate
  step and display rounds to 5 lb / 0.5 kg in the user's unit); stored runs in miles + minutes, bodyweight in lb; display converts.
- Connectors from the page (declared in the artifact): Google Drive `create_file`, Google Sheets `append_values`,
  Garage Log Garmin `garmin_recent_runs` (our own MCP server in `garmin-connector/`, deployed as a separate Vercel
  project with Root Directory `garmin-connector`). Sync logic: `src/lib/garminSync.ts`.
- Publishing: `npm run build`, then publish `dist/` files to the slug above with `mode: "replace"`.
  Declare capabilities before publishing code that needs new ones.
