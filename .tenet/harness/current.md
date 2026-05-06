# Harness: Quality Contract

## Formatting & Linting
formatter: Prettier 3.8.3 via `npm run format:check`
linter: ESLint 10.3.0 via `npm run lint`
type_check: TypeScript 6.0.3 via `npm run typecheck`
enforcement: Tenet eval gate; build/test jobs must not proceed with lint, type, or formatting failures.

## Testing Requirements
unit_test_coverage: >= 80% for new game logic, storage adapter, and audio adapter
test_framework: Vitest 4.1.5 with jsdom 29.1.1
component_test_framework: @testing-library/react 16.3.2
e2e_test_framework: Playwright 1.59.1
required_commands:
- `npm run lint`
- `npm run format:check`
- `npm run typecheck`
- `npm run test`
- `npm run test:coverage`
- `npm run build`
- `npm run test:e2e`

## Architecture Rules
- Frontend-only Vite + React + TypeScript app; no backend service or database.
- Keep deterministic Tetris engine logic in pure TypeScript modules separate from React rendering.
- Keep localStorage access behind a safe storage adapter with in-memory fallback.
- Keep Web Audio access behind an audio adapter that degrades gracefully.
- Vite config must read `HOST`, `PORT`, `PUBLIC_APP_URL`, optional `HMR_CLIENT_PORT`, and must use strict port behavior.
- Do not use `allowedHosts: true`; derive explicit controlled hosts from `PUBLIC_APP_URL`.
- UI implementation must read and follow `.tenet/DESIGN.md`.
- Board and mini-piece grids must use stable dimensions and must not resize when score/leaderboard changes.

## Code Principles
- Prefer composition over inheritance.
- Explicit over implicit.
- Functions do one thing.
- Game-state transitions should be reducer-like, testable, and deterministic.
- Browser API failures must be handled at boundaries, not scattered through components.
- Avoid remote runtime dependencies and asset requests.

## Danger Zones (do not modify)
- `.git/`
- `.tenet/.state/`
- `.tenet/status/status.md`
- `.tenet/status/job-queue.md`
- `node_modules/`
- `dist/`
- `coverage/`
- `test-results/`
- `playwright-report/`

## Iron Laws
- The app must remain frontend-only: no auth, no server persistence, no analytics, no remote runtime calls.
- `HOST`, `PORT`, and `PUBLIC_APP_URL` configurability must be documented and implemented.
- Vite must use strict port behavior for dev and preview.
- The game board is exactly 10 columns by 20 visible rows.
- Keyboard controls are WASD, H, P, M, Space, and R; touch controls are out of scope.
- Sound must be generated through Web Audio API and must not require sound assets.
- localStorage failures must not break gameplay.
- The top-10 leaderboard is local-only and stores only score, lines, level, timestamp, and default name `YOU`.
