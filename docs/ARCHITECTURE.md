# Architecture

Strider2 is a pnpm monorepo:

```
packages/shared   Shared TypeScript types: Activity, AthleteProfile, Goal,
                   TrainingPlan/PlanWeek/Workout, TrainingLoadPoint,
                   AdaptationEvent, ProviderAdapter contract.

apps/api           Express + TypeScript backend.
  src/providers/    One adapter per data source, all implementing
                     ProviderAdapter (`fetchActivities`).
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
Provider (Garmin/Fitbit/Google Fit/Mock)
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
- **GarminProvider / FitbitProvider / GoogleFitProvider** are structured
  stubs: each file's header documents the real OAuth flow, required scopes,
  and the actual API endpoints to call, with env vars already wired through
  `isConfigured()`. Implementing one for real means filling in the OAuth
  handshake + response-mapping in that file — nothing else in the system
  needs to change, since routes/sync only ever talk to the `ProviderAdapter`
  interface.

Adding a new source (e.g. Strava, Whoop, Oura) means adding one more file
implementing `ProviderAdapter` and registering it in
`src/providers/registry.ts`.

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
   client-side to the seeded demo athlete).
2. Real provider OAuth (see above) + Garmin's webhook receiver for push-based
   sync instead of polling.
3. A real database + background job for scheduled (not just manual) syncing.
4. Per-sport load refinement (power/pace-zone-based) where the data supports it.
5. Tests for `training/*` (pure functions — ideal unit-test surface) covering
   the plan generator's phase/ramp math and the adaptation engine's trigger
   conditions.
