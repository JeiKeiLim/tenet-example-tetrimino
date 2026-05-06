# Decomposition: Tetris Web App

Feature: `tetris-web-app`
Delivery mode: `autonomous`
Spec: `.tenet/spec/2026-05-06-tetris-web-app.md`
Scenarios: `.tenet/spec/scenarios-2026-05-06-tetris-web-app.md`
Acceptance tests: `tests/acceptance/tetris-web-app.spec.ts`

## ASCII DAG

```text
job-1 scaffold-config
  |
  v
job-2 core-engine ---------.
  |                        |
  v                        v
job-3 browser-adapters ---> e2e-1 foundation-check
                              |
                              v
                         job-4 react-game-ui
                              |
                              v
                         job-5 leaderboard-audio
                              |
                              v
                         job-6 responsive-docs-polish
                              |
                              v
                         e2e-2 final-acceptance
```

## Job Details

### job-1: Project scaffold and configurable Vite runtime
- **Type**: `dev`
- **Depends on**: none
- **Deliverables**:
  - `package.json` with pinned versions from the spec and scripts for dev, build, preview, lint, format check, typecheck, unit tests, coverage, and e2e.
  - `package-lock.json` from `npm install`.
  - Vite + React + TypeScript scaffold: `index.html`, `src/main.tsx`, `src/App.tsx`, core CSS entry, TypeScript configs, ESLint config, Prettier config, Vitest config.
  - `vite.config.ts` reading `HOST`, `PORT`, `PUBLIC_APP_URL`, optional `HMR_CLIENT_PORT`, and setting strict port behavior plus explicit allowed hosts.
  - Initial README section documenting custom-domain/external access commands.
- **Verification criteria**:
  - `npm run typecheck`, `npm run lint`, `npm run format:check`, and `npm run build` are defined and runnable.
  - `vite.config.ts` never uses `allowedHosts: true`.
  - Project can render a minimal app shell without remote assets.

### job-2: Deterministic Tetris engine
- **Type**: `dev`
- **Depends on**: `job-1`
- **Deliverables**:
  - Pure TypeScript modules under `src/game/` for board state, tetromino definitions, 7-bag randomizer, SRS-style rotation/kicks, collision, ghost projection, scoring, levels, gravity timing, hold, lock delay, hard/soft drop, line clear, spawn, and game over.
  - Unit tests covering engine behavior and exact scoring/timing rules.
  - Standard JLSTZ and I kick tables embedded and tested.
- **Verification criteria**:
  - Engine tests prove 10x20 board behavior, 7-bag distribution, hold once per spawned piece, line-clear scoring, level increments every 10 lines, blocked spawn game over, and SRS-style wall kick examples.
  - Engine modules do not import React or browser APIs.

### job-3: Browser storage, audio, and input adapters
- **Type**: `dev`
- **Depends on**: `job-2`
- **Deliverables**:
  - Safe localStorage adapter for high score and top-10 leaderboard with memory fallback.
  - Web Audio API synth adapter for generated move/rotate/hold/drop/clear/tetris/level/pause/game-over sounds.
  - Keyboard input mapping/timing helpers for WASD, H, P, M, Space, and R, including DAS and soft-drop repeat constants.
  - Unit/component tests for storage failures, audio unavailable/resume failure, leaderboard sorting, and key mapping.
- **Verification criteria**:
  - localStorage exceptions do not throw through the app boundary.
  - Audio failures disable sound without affecting gameplay.
  - Leaderboard sorting is score desc, lines desc, recency desc, max 10 entries.

### e2e-1: Integration: foundation checks
- **Type**: `integration_test`
- **Depends on**: `job-2`, `job-3`
- **Report only**: true
- **Deliverables**:
  - Report pass/fail for the foundation layer without editing files.
- **Verification criteria**:
  - Run `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run test`, and `npm run test:coverage`.
  - Report any failing engine/adapter tests and request remediation instead of changing code.

### job-4: React game UI and playable loop
- **Type**: `dev`
- **Depends on**: `e2e-1`
- **Deliverables**:
  - React components following `.tenet/DESIGN.md`: app shell, central board, hold panel, score/level/lines, next queue, controls, overlays.
  - requestAnimationFrame-driven playable loop integrated with the pure engine.
  - Keyboard interactions for start/restart, move, rotate, soft drop, hard drop, hold, pause/resume, and mute toggle.
  - Required `data-testid` selectors from the spec.
  - E2E deterministic hooks for `?seed=line-clear-demo`, `?seed=blocked-spawn-demo`, `?storage=blocked`, and `?audio=blocked` gated by `VITE_E2E=1` or test mode.
  - Component tests for UI state transitions.
- **Verification criteria**:
  - User can play a basic game with visible active piece, ghost piece, next queue, hold, score, level, lines, ready/paused/game-over overlays.
  - Pause freezes game simulation except P/M handling.
  - No board resizing during score/state changes.

### job-5: Local leaderboard and generated audio integration
- **Type**: `dev`
- **Depends on**: `job-4`
- **Deliverables**:
  - Final high score and top-10 local leaderboard behavior in UI.
  - Clear/reset leaderboard control with confirmation.
  - Storage unavailable indicator and session-only fallback.
  - Generated sound events for move/rotate, hold, soft/hard drop, line clear, tetris, level up, pause/resume, and game over.
  - Audio status/mute UI.
  - Tests for leaderboard save/reset/reload and audio status flows.
- **Verification criteria**:
  - Finished games create one leaderboard entry exactly once.
  - Reload preserves leaderboard when localStorage is available.
  - `?storage=blocked` and `?audio=blocked` acceptance paths pass.

### job-6: Responsive polish, documentation, and production hardening
- **Type**: `dev`
- **Depends on**: `job-5`
- **Deliverables**:
  - Responsive arcade layout matching approved option 1 and `.tenet/DESIGN.md`.
  - No-overlap behavior at 1366x768, 1440x900, 1920x1080, and collapsed layout below 980px.
  - README with install, dev, preview, build, test, and custom-domain/HOST/PORT/PUBLIC_APP_URL examples.
  - Production hardening: no remote fonts/assets/tracking, no backend calls, accessible focus states, stable cell/panel dimensions.
  - Final test updates for acceptance coverage.
- **Verification criteria**:
  - `npm run build` succeeds.
  - Playwright responsive and remote-request tests pass.
  - UI text remains inside containers and no card nesting violates design rules.

### e2e-2: Final acceptance
- **Type**: `integration_test`
- **Depends on**: `job-6`
- **Report only**: true
- **Deliverables**:
  - Final report of all acceptance and quality checks.
- **Verification criteria**:
  - Run `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run test`, `npm run test:coverage`, `npm run build`, and `npm run test:e2e`.
  - Verify `tests/acceptance/tetris-web-app.spec.ts` passes.
  - Report failures and request remediation instead of editing files.

## Interface Contracts

### Engine to UI
- UI dispatches typed commands: `start`, `restart`, `tick`, `moveLeft`, `moveRight`, `rotateClockwise`, `softDrop`, `hardDrop`, `hold`, `pause`, `resume`.
- Engine returns immutable-ish state snapshots containing board cells, active piece cells, ghost cells, hold piece, next queue, score, level, lines, status, audio event names, and final-result payload when game over occurs.
- React components must not mutate engine internals directly.

### Storage adapter
- `loadLeaderboard(): LeaderboardState`
- `saveFinishedGame(result: FinishedGame): LeaderboardState`
- `clearLeaderboard(): LeaderboardState`
- Adapter reports `persistent` or `memory` mode and never throws to callers.

### Audio adapter
- `setMuted(muted: boolean): void`
- `play(event: AudioEventName): Promise<void> | void`
- `getStatus(): "ready" | "muted" | "disabled" | "unavailable"`
- Adapter never throws to gameplay callers.

### E2E selectors
- Implementation must satisfy all selectors listed in `.tenet/spec/2026-05-06-tetris-web-app.md`.
- Acceptance tests are the executable contract for these selectors.
