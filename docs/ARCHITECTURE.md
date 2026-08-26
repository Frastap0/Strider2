# Architecture

Strider2 is a pnpm monorepo:

```
packages/shared   Shared TypeScript types: Activity, AthleteProfile, Goal,
                   TrainingPlan/PlanWeek/Workout, TrainingLoadPoint,
                   AdaptationEvent, ProviderAdapter contract.

apps/api           Express + TypeScript backend.
  src/providers/    One adapter per data source, all implementing
                     ProviderAdapter (`fetchActivities`).
  src/oauth/        Google Health OAuth2 client + per-athlete token storage,
                     used by both routes/oauth.ts and googleHealthProvider.
  src/training/     The actual "coach": load model, plan generator,
                     adaptation engine. Framework-free, unit-testable.
  src/routes/        REST endpoints, thin — parse/validate, call training/*,
                     persist, respond.
  src/db.ts          In-memory store + JSON-file persistence (see below).
  src/seed.ts         Seeds a demo athlete with mock history + a plan.

apps/web            Vite + React dashboard: training-load chart, connected
                     providers, weekly plan, adaptation feed.
```

## Data flow

```
Provider (Garmin/Google Health/Mock)
   │  fetchActivities()
   ▼
Activity[] ──────────────► stored, deduped by (source, externalId)
   │
   ▼
dailyLoadSeries()  (session-RPE load per day)
   │
   ▼
buildPmcSeries()   → CTL / ATL / TSB / ACWR
   │
   ▼
adaptPlan()        → matches activities to planned workouts,
                       evaluates ACWR/TSB/adherence rules,
                       regenerates not-yet-started weeks if a rule fires,
                       records AdaptationEvent[]
```

`generatePlan()` (first-time plan creation) and `buildWeekWorkouts()` /
`adaptPlan()` (regeneration) share the same week-building logic, so an
adapted plan is built the same way an initial plan is — just with a
different target load and, for future weeks only.

## Provider integrations

`ProviderAdapter` (in `packages/shared`) is the contract:

```ts
interface ProviderAdapter {
  readonly source: DataSource;
  isConfigured(): boolean;
  fetchActivities(athleteId: string, since?: string): Promise<Activity[]>;
}
```

- **MockProvider** is fully implemented — a seeded PRNG generates realistic
  multi-sport history so the whole system runs without any live credentials.
- **GoogleHealthProvider** is a real, working OAuth2 integration against
  Google's unified Google Health API (`health.googleapis.com`), which covers
  Fitbit devices and Pixel Watches — Google folded the old Google Fit REST
  API (closed to new developers since May 2024) and the legacy Fitbit Web
  API (sunsetting September 2026) into this one API, so there's no separate
  `fitbit`/`google_fit` adapter anymore. The OAuth2 handshake
  (`src/oauth/googleHealth.ts`, `src/oauth/tokenStore.ts`,
  `src/routes/oauth.ts`) is standard and fully implemented. The data-fetch
  and field-mapping (`mapDataPointToActivity` in `googleHealthProvider.ts`)
  is a best-effort first pass against a newer, thinly-documented API —
  set `DEBUG_GOOGLE_HEALTH=1` and sync once you're connected to log a real
  sample data point and correct the mapping against it if needed.
- **GarminProvider** is a structured stub: the file header documents the
  real OAuth1.0a flow, required scopes, and Garmin's push/webhook model,
  with env vars already wired through `isConfigured()`. Implementing it for
  real means filling in that handshake + a webhook receiver — nothing else
  in the system needs to change, since routes/sync only ever talk to the
  `ProviderAdapter` interface.

Adding a new source (e.g. Strava, Whoop, Oura) means adding one more file
implementing `ProviderAdapter` and registering it in
`src/providers/registry.ts`.

### Connecting Google Health

1. Create a Google Cloud project, enable the **Google Health API**.
2. OAuth consent screen: "Testing" publishing status is enough for personal
   use (skips Google's full app-verification/security review, which is only
   required for public-facing apps) — add your own Google account as a test
   user, and add the scope
   `https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly`
   under "Add or remove scopes" (restricted scopes don't show by default).
3. Create an OAuth 2.0 Client ID, type "Web application", with
   `GOOGLE_HEALTH_REDIRECT_URI` as an authorized redirect URI —
   `http://localhost:4000/api/oauth/google_health/callback` is fine for
   local/personal use, no public URL needed (unlike Garmin's webhook model).
4. Copy `apps/api/.env.example` to `apps/api/.env` and fill in
   `GOOGLE_HEALTH_CLIENT_ID` / `GOOGLE_HEALTH_CLIENT_SECRET`.
5. Restart the API, click **Connect** next to Google Health in the
   dashboard — that redirects through Google's consent screen and back to
   `/api/oauth/google_health/callback`, which stores the tokens and redirects
   you to the dashboard as connected.

## Persistence

v1 intentionally skips standing up a real database: `src/db.ts` is an
in-memory store that's write-through-persisted to `apps/api/data/db.json` so
state survives restarts during development. This keeps the scaffold runnable
with zero external services. Swapping in Postgres (e.g. via Prisma) or
SQLite is a contained change — only `db.ts` and the route handlers that call
it need to change; the training-science layer and the frontend don't touch
storage directly.

## Why this split

The training-science logic (`apps/api/src/training/*`) has zero dependency
on Express, the store, or any provider — it's plain functions over the
shared types. That's deliberate: it's the part of the system with actual
domain complexity, and keeping it framework-free means it can be unit tested
directly and reused (e.g. from a CLI, a scheduled job, or a different API
layer) without dragging in HTTP or persistence concerns.

## Next steps toward a production system

1. Real auth (an athlete currently has no login — `ATHLETE_ID` is hardcoded
   client-side to the seeded demo athlete). This also matters for OAuth
   token security — right now tokens sit in the same plaintext `db.json` as
   everything else; a real deployment should encrypt them at rest.
2. Garmin's OAuth1.0a handshake + webhook receiver for push-based sync.
3. Verify/tighten the Google Health `dataPoints` field mapping against a
   real response (see `DEBUG_GOOGLE_HEALTH=1` above), and pull in heart-rate
   and sleep data types alongside `exercise` for richer load estimation.
4. A real database + background job for scheduled (not just manual) syncing.
5. Per-sport load refinement (power/pace-zone-based) where the data supports it.
6. Tests for `training/*` (pure functions — ideal unit-test surface) covering
   the plan generator's phase/ramp math and the adaptation engine's trigger
   conditions.
