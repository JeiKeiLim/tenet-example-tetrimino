# Tetris Web App

A frontend-only Tetris web app scaffold built with Vite, React, and TypeScript.

## Setup

```sh
npm install
npm run dev
```

The default dev server binds to `127.0.0.1:5173`.

## Scripts

```sh
npm run dev
npm run build
npm run preview
npm run lint
npm run format:check
npm run typecheck
npm run test
npm run test:coverage
npm run test:e2e
```

`npm run build` type-checks first, then writes production assets to `dist/`.

## Runtime Configuration

The Vite dev and preview servers read these environment variables:

- `HOST`: bind host. Defaults to `127.0.0.1`.
- `PORT`: bind port. Defaults to `5173` for dev and `4173` for preview.
- `PUBLIC_APP_URL`: optional custom-domain URL used to derive explicit Vite
  `allowedHosts` entries.
- `HMR_CLIENT_PORT`: optional browser-facing HMR client port for reverse-proxy setups.

Examples:

```sh
HOST=0.0.0.0 PORT=8080 PUBLIC_APP_URL=https://tetris.example.com npm run dev
HOST=0.0.0.0 PORT=8443 PUBLIC_APP_URL=https://tetris.example.com:8443 npm run preview
HOST=127.0.0.1 PORT=5174 HMR_CLIENT_PORT=443 PUBLIC_APP_URL=https://tetris.local npm run dev
```

Vite is configured with `strictPort: true`, so it fails instead of silently moving
to another port. The config never uses `allowedHosts: true`; it keeps local hosts
explicit and adds the hostname from `PUBLIC_APP_URL` when provided.

`PUBLIC_APP_URL` is mirrored into `import.meta.env.VITE_PUBLIC_APP_URL` for
display/debug use only. Do not place secrets in any `VITE_*` value because those
values are bundled into the browser app.

## Current Scope

This scaffold intentionally renders a minimal arcade shell rather than full
gameplay. Later implementation slices own the deterministic Tetris engine,
storage adapter, generated audio, and full Playwright acceptance behavior.
