# Garage Log — notes for Claude

- Stack: Vite + React 18 + TypeScript, vitest. No backend yet; data in localStorage (`garage-log:v1`).
- Keep training rules in `src/engine/` as pure functions with tests. UI must not re-implement rules.
- Any change to a rule: update `docs/barseagle-rules.md` and the tests in the same commit.
- Before committing: `npm test` and `npm run build` must pass.
- Units are kg; weights round to 2.5 kg.
