# Tetris Web App

A frontend-only, keyboard-first Tetris app built with Vite, React, and TypeScript. It runs entirely in the browser with generated Web Audio sounds and a local top-10 leaderboard.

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
