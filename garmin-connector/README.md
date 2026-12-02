# Garage Log Garmin connector

A tiny personal MCP server on Vercel. It holds your Garmin Connect **Personal API** key and exposes read-only
tools: `garmin_recent_runs`, `garmin_recent_activities` and `garmin_recovery` (sleep, HRV, resting heart rate). You add it to claude.ai as a custom connector; then:

- the Garage Log app pulls your runs when it opens and every 3 minutes while it's open, and
- Claude in chat can read your runs too.

The app page can't call outside websites or keep secrets, which is why the key lives here and the app
reaches it through your claude.ai connectors.

## One-time setup (about 15 minutes)

1. **Create the Garmin key.** Garmin Connect on the web → Personal API Key page → Create Key → accept the
   terms → pick an expiry (1 year is least hassle) → Create. Copy it now; Garmin shows it only once.
2. **Make a connector secret.** Any long random string, at least 24 characters. On a Mac:
   `openssl rand -hex 24`.
3. **Create the Vercel project.** vercel.com → Add New → Project → import `maciastevin/Garage-Log` →
   set **Root Directory** to `garmin-connector` → Framework preset: Other. Under Environment Variables add:
   - `GARMIN_API_KEY` = the key from step 1
   - `CONNECTOR_SECRET` = the string from step 2

   Deploy.
4. **Add the connector in claude.ai.** Settings → Connectors → Add custom connector.
   - Name: **Garage Log Garmin** (exactly, the app looks for this name)
   - URL: `https://<your-project>.vercel.app/api/mcp/<CONNECTOR_SECRET>`
5. **Open Garage Log** → person icon → Garmin → **Sync now**, and choose Allow when Claude asks.

## Notes

- Anyone with the full URL could read your runs, so keep it private. To rotate, change `CONNECTOR_SECRET`
  in Vercel, redeploy, and update the URL in the connector.
- When the Garmin key expires, create a new one and replace `GARMIN_API_KEY` in Vercel. The app shows
  Garmin's refusal in Settings → Garmin when that happens.
- Runs keep the same ids as the CSV import (`garmin-<yyyymmddhhmmss>`), so mixing the two never duplicates.
- Endpoints used: `POST /personalapitoken-service/personal-api/personal-api-key/token` (key → ~24 h token,
  cached) and `GET /activitylist-service/activities/search/activities` on `personal.connectapi.garmin.com`.
  Field names (`startTimeLocal`, `activityType.typeKey`, `distance` in m, `duration` in s, `averageHR`) follow
  Garmin's activity summaries; check the first live sync against your Garmin app.

## Develop

`npm test` at the repo root runs the connector tests with the app's. `npx tsc -p garmin-connector` type-checks it.

## Adding a tool later (e.g. garmin_recovery, Dec 2026)
After the code merges, Vercel redeploys the connector by itself (check the deployment finished). claude.ai only
learns about new tools when the connector is refreshed: Settings → Connectors → Garage Log Garmin → disconnect and
connect again (same URL), then open Garage Log → Settings → Garmin → Sync now and Allow.
Recovery endpoints used: `GET /sleep-service/sleep/dailySleepSummariesByDate`, `GET /hrv-service/hrv/daily/{start}/{end}`,
`GET /usersummary-service/v2/dailysummaries`, `GET /usersummary-service/stats/steps/daily/{start}/{end}` (steps), and, when the
range summary has no calories, `GET /userprofile-service/socialProfile` → `GET /usersummary-service/usersummary/daily/{displayName}?calendarDate=`
(one per day, up to 10). Steps and calories ride on `garmin_recovery`, so no reconnect is needed for them. The tool also returns `sources` (ok or the HTTP error per endpoint) and
`shapes` (top-level keys of each answer) so field names can be checked against the first live call.
