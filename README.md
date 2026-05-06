# Tetris Web App

A frontend-only, keyboard-first Tetris app built with Vite, React, and TypeScript. It runs entirely in the browser with generated Web Audio sounds and a local top-10 leaderboard.

![Tetrimino falling-block gameplay screenshot](docs/assets/tetrimino-gameplay.png)

## Tenet Autonomous Build Journey

This repository is also a manual test case for [Tenet v26.5.1](https://github.com/JeiKeiLim/tenet)'s ability to build a non-trivial product with very little human intervention. The prompt started as a request for a playable Tetris web app with configurable host/port/custom-domain access, generated sound, desktop keyboard controls, and a local leaderboard. After the initial scope decisions, Tenet ran for about 5 hours through the main build and final-acceptance pass, then continued through later browser remediation when real Playwright execution became available. The committed Tenet SQLite state records a 13.5 hour wall-clock journey from first tracked job creation through the remediation child completion.

The recorded run is intentionally data-heavy:

- 66 tracked Tenet jobs in SQLite.
- 65 completed jobs, with the final report-only parent left marked as blocked because it spawned remediation instead of editing code directly.
- 7 completed dev jobs, including the final remediation child.
- 17 code-critic jobs, 21 test-critic/eval jobs, and 19 Playwright eval jobs.
- 18 total recorded retries across dev, integration, and Playwright jobs.
- 694 Tenet runtime events.
- 21 Tenet-prefixed implementation and journal commits before later manual host-allowlist polish.
- At least 31 recorded critic/test findings or coverage gaps that were fed back into retries.
- 6 real browser acceptance failures found after sandbox restrictions were removed, then remediated.
- 15 Playwright acceptance tests reported passing after the keyboard-readiness remediation.

Tenet decomposed the feature into a tracked DAG:

```text
scaffold/config -> engine -> browser adapters -> foundation check
  -> React game UI -> leaderboard/audio -> responsive/docs hardening
  -> final acceptance -> remediation
```

The run produced more than the app code. It also created `.tenet/` interview notes, scenarios, harness rules, visual design artifacts, decomposition, knowledge notes, status files, and journal entries that explain what happened at each checkpoint.

Tenet's evaluation gates were active throughout the run. Code critics, test critics, mechanical checks, and Playwright acceptance checks found issues that were then fed back into retries. Examples include lock-delay timing in the engine, adapter test coverage gaps, pause/restart proof tests, high-score schema normalization, eager audio-unavailable detection, responsive request-monitoring coverage, README runtime-configuration coverage, and production keyboard restart readiness.

One important lesson from this run was environmental honesty. The sandbox initially could not bind local TCP servers, so browser checks were marked as blocked by environment instead of being treated as product failures. After running Playwright outside that restriction, real browser failures appeared around immediate `R` restart from a freshly loaded page. Tenet routed that through report-only remediation, landed `0c915ea tenet(keyboard-remediation): fix production keyboard restart readiness`, and the remediation worker reported `npx playwright test` passing with 15 acceptance tests.

The resulting app is the artifact of that autonomous journey: a playable desktop Tetris game plus the recorded Tenet trail showing how it was specified, decomposed, built, criticized, retried, and hardened.

## Install

```sh
npm install
```

Node.js must satisfy `^20.19.0 || >=22.12.0`; npm `11.12.1` is the pinned package manager version for this project.

## Development

```sh
npm run dev
```

By default the dev server binds to `127.0.0.1:5173`.

Custom host, port, and public URL example:

```sh
HOST=0.0.0.0 PORT=8080 PUBLIC_APP_URL=https://tetris.example.com npm run dev
```

For your own custom domain, either set the public URL:

```sh
HOST=0.0.0.0 PORT=5173 PUBLIC_APP_URL=https://play.example.com npm run dev
```

Or add the hostname explicitly:

```sh
HOST=0.0.0.0 PORT=5173 ALLOWED_HOSTS=play.example.com npm run dev
```

Reverse-proxy or custom external HMR port example:

```sh
HOST=127.0.0.1 PORT=5174 HMR_CLIENT_PORT=443 PUBLIC_APP_URL=https://tetris.local npm run dev
```

## Build And Preview

```sh
npm run build
npm run preview
```

`npm run build` runs TypeScript type-checking and writes the production bundle to `dist/`. `npm run preview` serves that bundle and defaults to `127.0.0.1:4173` unless `PORT` is set.

Production preview on a custom domain/port:

```sh
HOST=0.0.0.0 PORT=8443 PUBLIC_APP_URL=https://tetris.example.com:8443 npm run preview
```

Vite uses `strictPort: true`, so it fails instead of silently switching ports. `PUBLIC_APP_URL` is used to derive explicit `allowedHosts`. `ALLOWED_HOSTS` adds extra comma-separated hostnames or URLs for custom domains. The config does not use wildcard host allowance.

## Test

```sh
npm run lint
npm run format:check
npm run typecheck
npm run test
npm run test:coverage
npm run build
npm run test:e2e
```

Playwright serves the production Vite bundle for acceptance tests. To test a specific bind address or port:

```sh
HOST=127.0.0.1 PORT=5173 npm run test:e2e
```

## Runtime Notes

The app has no backend, auth, analytics, remote fonts, or remote runtime assets. Scores are stored in origin-scoped `localStorage`; if storage is unavailable, the app falls back to a session-only in-memory leaderboard. `PUBLIC_APP_URL` is mirrored into `import.meta.env.VITE_PUBLIC_APP_URL` for display/debug use only, so do not put secrets in any `VITE_*` value.
