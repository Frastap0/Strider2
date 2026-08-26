# Strider2

A multi-sport AI training coach: pulls activity data from Garmin and Google
Health (which covers Fitbit devices and Pixel Watches — see
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for why), builds a periodized
training plan toward your goal event, and adapts that plan as your training
actually unfolds — using established training-science models (see
[docs/RESEARCH_NOTES.md](docs/RESEARCH_NOTES.md)) rather than guesswork.

## What's here (v1)

- **Multi-sport training load model** — session-RPE load, Coggan's
  CTL/ATL/TSB performance-manager chart, and Gabbett's ACWR injury-risk ratio.
- **Periodized plan generator** — base → build → peak → taper → race phases,
  polarized (80/20) intensity distribution, cutback weeks.
- **Adaptation engine** — re-evaluates the plan on every sync: missed
  training, injury-risk workload spikes, overreaching, or being ahead of
  schedule all adjust the *upcoming* weeks, with a visible log of what
  changed and why.
- **Pluggable data sources** — a `ProviderAdapter` interface with a fully
  working `MockProvider` (realistic synthetic history, no credentials
  needed), a real working **Google Health** OAuth2 integration (covers
  Fitbit + Pixel Watch), and a structured Garmin stub documenting exactly
  what its OAuth1.0a + webhook integration requires.
- **Dashboard** — training-load chart, connected accounts, weekly plan, and
  an adaptation feed.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for how it fits together
and what's deliberately deferred to a v2.

## Getting started

```bash
pnpm install          # also builds packages/shared (postinstall)
pnpm seed              # seeds a demo athlete with ~90 days of mock history + a plan
pnpm dev:api           # http://localhost:4000
pnpm dev:web            # http://localhost:5173 (proxies /api to the server above)
```

Open http://localhost:5173, click **Sync now** to pull in (mock) activity
data, and watch the plan and adaptation feed respond.

### Connecting Google Health (Fitbit / Pixel Watch)

This one's real. Copy `apps/api/.env.example` to `apps/api/.env`, follow the
5-step Google Cloud setup in
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#connecting-google-health), fill
in `GOOGLE_HEALTH_CLIENT_ID` / `GOOGLE_HEALTH_CLIENT_SECRET`, restart the
API, and click **Connect** next to Google Health on the dashboard.

### Connecting Garmin

Not wired up yet — `apps/api/src/providers/garminProvider.ts` documents the
real OAuth1.0a flow, required scopes, and Garmin's push/webhook model.
Implementing it means filling in that file (plus a webhook receiver) and
setting its env vars; nothing else in the app needs to change, since
everything else only talks to the shared `ProviderAdapter` interface.

## Scripts

| Command | What it does |
| --- | --- |
| `pnpm dev:api` / `pnpm dev:web` | Run the API / web app in dev mode |
| `pnpm build` | Build all packages |
| `pnpm typecheck` | Type-check all packages |
| `pnpm seed` | Reset and seed demo data |
