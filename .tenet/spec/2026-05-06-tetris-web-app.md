---
delivery_mode: autonomous
---

# Spec: Tetris Web App

## Purpose
Build a polished desktop keyboard-first Tetris web app for personal play. The app should be enjoyable as a complete single-player experience with scoring, levels, hold, next queue, generated sound, local high score, local leaderboard, and custom-domain-friendly host/port configuration.

## Tech Stack
| Layer | Choice | Version / Constraint | Notes |
|---|---:|---:|---|
| Runtime | Node.js | `^20.19.0 || >=22.12.0` | Matches current Vite engine requirement; local environment is `v25.9.0`. |
| Package manager | npm | `11.12.1` local | Use npm scripts only. |
| App framework | React | `19.2.5` | Frontend-only SPA. |
| DOM renderer | React DOM | `19.2.5` | Mounts one SPA entry point. |
| Build/dev server | Vite | `8.0.10` | Must read `HOST`, `PORT`, and `PUBLIC_APP_URL`. |
| React plugin | `@vitejs/plugin-react` | `6.0.1` | Vite React integration. |
| Language | TypeScript | `6.0.3` | Strict mode required. |
| Unit/component tests | Vitest | `4.1.5` | jsdom environment for React tests. |
| Coverage | `@vitest/coverage-v8` | `4.1.5` | Coverage target >= 80% for new game logic/storage/audio code. |
| Test DOM | jsdom | `29.1.1` | Used by Vitest component/storage tests. |
| Component testing | `@testing-library/react` | `16.3.2` | User-visible React checks. |
| Browser e2e | Playwright | `1.59.1` | Smoke and interaction tests. |
| Linting | ESLint | `10.3.0` | TypeScript + React linting. |
| Formatting | Prettier | `3.8.3` | Project-wide formatting. |
| Icons | lucide-react | `1.14.0` | Use for button/status icons where helpful. |

## Research References
- `.tenet/knowledge/2026-05-06_research-vite-react-stack.md`
- `.tenet/knowledge/2026-05-06_research-browser-runtime-apis.md`
- `.tenet/knowledge/2026-05-06_research-vite-deployment-config.md`
- `.tenet/knowledge/2026-05-06_research-tetris-rules.md`

## Design Direction
- Approved mockup: `.tenet/visuals/2026-05-06-01-mockup-arcade.html`
- Architecture diagram: `.tenet/visuals/2026-05-06-00-architecture.html`
- Approved prototype: `.tenet/visuals/2026-05-06-04-prototype-game-flow.html`
- Design system: `.tenet/DESIGN.md`
- Implementation must use the dark arcade-console layout: left stats/hold panel, central 10x20 board, right next queue/controls/leaderboard panel. The board must remain central and stable with no layout shift during play.

## Runtime And Deployment Configuration
| Variable | Applies To | Required | Default | Behavior |
|---|---|---:|---|---|
| `HOST` | Vite dev and preview server | No | `127.0.0.1` | Server bind host. Use `0.0.0.0` for external access. |
| `PORT` | Vite dev and preview server | No | `5173` dev, `4173` preview if unset | Server port. `strictPort` must be true so the requested external port does not silently change. |
| `PUBLIC_APP_URL` | Vite server config | No | unset | Full custom-domain URL, e.g. `https://tetris.example.com:8443`; used to derive explicit `allowedHosts`. |
| `HMR_CLIENT_PORT` | Vite dev server | No | unset | Optional external HMR client port when reverse proxy or external port differs from internal port. |
| `VITE_PUBLIC_APP_URL` | Client bundle | No | mirrors `PUBLIC_APP_URL` when configured | Display/debug-only public URL value. Must not contain secrets. |

Required npm scripts:
- `npm run dev`: starts Vite dev server using env-configurable host/port.
- `npm run build`: type-checks and builds production assets.
- `npm run preview`: serves the production build using env-configurable host/port.
- `npm run lint`: runs ESLint.
- `npm run format:check`: runs Prettier check.
- `npm run test`: runs Vitest.
- `npm run test:coverage`: runs Vitest with coverage.
- `npm run test:e2e`: runs Playwright tests.

Example external access command:

```sh
HOST=0.0.0.0 PORT=8080 PUBLIC_APP_URL=https://tetris.example.com npm run dev
```

## API Endpoints
No HTTP API is implemented. This is a static frontend-only SPA.

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/` | None | Serves the Tetris SPA. |
| GET | `/assets/*` | None | Serves static bundled JS/CSS/image assets from Vite build output. |

## Database Schema
No server database is implemented. Persistent data is browser-local and origin-scoped.

### LocalStorage Key: `tetris.highScore.v1`
| Column | Type | Constraints |
|---|---|---|
| `score` | number | Integer >= 0. |
| `lines` | number | Integer >= 0. |
| `level` | number | Integer >= 1. |
| `completedAt` | string | ISO timestamp. |

### LocalStorage Key: `tetris.leaderboard.v1`
| Column | Type | Constraints |
|---|---|---|
| `entries` | array | Max 10 entries. |
| `entries[].name` | string | Always `YOU` in v1. |
| `entries[].score` | number | Integer >= 0. |
| `entries[].lines` | number | Integer >= 0. |
| `entries[].level` | number | Integer >= 1. |
| `entries[].completedAt` | string | ISO timestamp. |

Sorting: score descending, then lines descending, then most recent `completedAt`.

Fallback: if localStorage read/write throws or is unavailable, keep high score and leaderboard in memory for the current session and show a non-blocking storage-unavailable indicator.

## Auth Flow
1. User opens the app.
2. No sign-in, account, password, token, cookies, or server session is requested.
3. All gameplay and local leaderboard features are available immediately.
4. No user data leaves the browser.

## Gameplay Contract
| Area | Required Behavior |
|---|---|
| Board | 10 visible columns by 20 visible rows. |
| Pieces | I, O, T, S, Z, J, L tetrominoes. |
| Randomizer | 7-bag randomizer; refill after all seven pieces are consumed. |
| Spawn | New piece spawns near top center; game over if spawn position is invalid. |
| Rotation | SRS-style rotation states `0`, `R`, `2`, `L`. JLSTZ share kick table; I has its own kick table; O remains stable. |
| Ghost | Show a non-solid ghost outline at the active piece's hard-drop landing position. |
| Hold | `H` swaps current piece with hold. Hold is allowed once per spawned piece until the piece locks. |
| Next queue | Show at least two upcoming pieces. |
| Lock delay | 500 ms after landing. Movement/rotation before lock can refresh placement while respecting normal collision rules. |
| Gravity | Level 1 starts at 800 ms per row. Each level reduces interval by 60 ms, floor 80 ms. |
| Level | Starts at 1. Increases every 10 total cleared lines. |
| Pause | `P` toggles pause. Pause freezes gravity, lock delay, input movement except `P` resume and `M` mute. |
| Mute | `M` toggles sound at all times. |
| Restart | `R` restarts from ready, playing, paused, or game-over states. |

## Keyboard Controls
| Key | Action |
|---|---|
| `A` | Move active piece left. |
| `D` | Move active piece right. |
| `S` | Soft drop while held. |
| `W` | Rotate clockwise. |
| `Space` | Hard drop. |
| `H` | Hold piece. |
| `P` | Pause/resume. |
| `M` | Mute/unmute generated sound. |
| `R` | Restart game. |

Input timing:
- Horizontal held-key delayed auto shift: 140 ms.
- Horizontal auto repeat: 55 ms.
- Soft drop repeat: 50 ms.
- Game controls must call `preventDefault()` where needed to avoid page scroll.

## Scoring
| Event | Points |
|---|---:|
| Single line clear | `100 x level` |
| Double line clear | `300 x level` |
| Triple line clear | `500 x level` |
| Tetris | `800 x level` |
| Soft drop | `1` point per manually dropped cell |
| Hard drop | `2` points per dropped cell |

T-spins, combos, and back-to-back bonuses are out of scope.

## Audio Contract
- Use Web Audio API with generated oscillator/gain tones; no downloaded sound files.
- Sounds: move/rotate, hold, soft/hard drop, line clear, tetris, level up, pause/resume, game over.
- Audio context is created/resumed only after a user interaction.
- If Web Audio API is unavailable or resume/play fails, sound is disabled gracefully and gameplay continues.
- Visual feedback must exist for every important event; sound cannot be the only cue.

## UI States
| State | Required UI |
|---|---|
| Ready | Board visible, start/restart prompt visible, leaderboard visible. |
| Playing | Active piece, ghost, hold, next queue, score, level, lines, and leaderboard visible. |
| Paused | Centered pause overlay, board remains visible behind overlay, no board resizing. |
| Game over | Centered game-over overlay with final score, restart action, and saved local leaderboard entry. |
| Storage unavailable | Non-blocking indicator; gameplay still works with in-memory leaderboard. |
| Audio unavailable | Non-blocking muted/disabled indicator; gameplay still works. |

## Performance And Accessibility
- Use `requestAnimationFrame` for render scheduling and timestamp handling; game simulation must remain deterministic and independent from frame rate.
- Target a stable 60 FPS feel on desktop/laptop browsers with no visible input lag under normal desktop load.
- Input response should visibly apply within one animation frame during normal play.
- No layout overlap at 1366x768, 1440x900, and 1920x1080 viewports.
- Below 980px width, collapse panels into a single column while keeping the board readable. Touch controls remain out of scope.
- Use semantic buttons for clickable controls and visible focus states.
- Keep text within containers; no viewport-width font scaling.

## Security And Privacy
- No backend, auth, cookies, analytics, tracking, or third-party runtime calls.
- `VITE_*` env variables must never contain secrets because they are bundled into client code.
- Use explicit `allowedHosts` derived from controlled `PUBLIC_APP_URL`; never set Vite `allowedHosts: true`.
- Avoid remote fonts and remote assets. App must run from bundled local files after build.
- localStorage contains only score/lines/level/timestamps and default name `YOU`.

## Success Criteria
1. `npm run dev` starts the app on configurable `HOST` and `PORT`; `HOST=0.0.0.0 PORT=8080 PUBLIC_APP_URL=https://tetris.example.com npm run dev` binds the requested port or fails because `strictPort` is true.
2. `npm run build` produces a production build without TypeScript errors.
3. `npm run preview` serves the built app with configurable `HOST`, `PORT`, and explicit allowed-host behavior.
4. The player can start a game, move left/right, rotate, soft drop, hard drop, hold once per piece, pause/resume, mute/unmute, and restart using the specified keyboard controls.
5. The game uses a 10x20 board, 7-bag queue, SRS-style kicks, ghost piece, next preview, lock delay, and game over on blocked spawn.
6. Score, level, and lines update according to the exact scoring/timing rules in this spec.
7. Finished games update a local top-10 leaderboard sorted by score, then lines, then recency.
8. If localStorage is unavailable, gameplay continues and leaderboard data is session-only.
9. If Web Audio is unavailable or blocked, gameplay continues and the UI indicates sound is disabled/muted.
10. Playwright e2e verifies initial render, keyboard interaction, pause/mute, line-clear/score path where practical, game-over leaderboard save, and responsive no-overlap layout.
11. Unit tests cover reducer/game logic, scoring, randomizer, rotation/kicks, storage fallback, and audio fallback at >= 80% coverage for new logic.

## Test Strategy
| Layer | Tool | Mode | Required Coverage |
|---|---|---|---|
| Unit | Vitest | Live JS/TS logic | Board, pieces, scoring, randomizer, rotation/kicks, hold, lock, game-over conditions. |
| Component | Vitest + Testing Library + jsdom | Mock browser APIs as needed | Rendering, controls panel, overlays, leaderboard UI, storage/audio unavailable indicators. |
| E2E | Playwright | Live Vite preview server | Initial render, keyboard controls, pause/mute, restart, leaderboard save/reset, responsive screenshots. |
| Manual | Local browser | Optional | User can play and enjoy the app. |

## Test Selectors And E2E Hooks
- Required stable selectors:
  - `data-testid="app-shell"`
  - `data-testid="game-board"`
  - `data-testid="board-cell"`
  - `data-testid="score"`
  - `data-testid="level"`
  - `data-testid="lines"`
  - `data-testid="hold-piece"`
  - `data-testid="next-queue"`
  - `data-testid="leaderboard"`
  - `data-testid="game-state"`
  - `data-testid="storage-status"`
  - `data-testid="audio-status"`
- E2E-only deterministic setup is allowed when `import.meta.env.MODE === "test"` or `VITE_E2E=1`.
- E2E hooks must not expose secrets, network calls, or backend behavior.
- Required E2E query params:
  - `?seed=line-clear-demo`: starts a near-clear board where a hard drop clears at least one line.
  - `?seed=blocked-spawn-demo`: starts a board where the next spawn reaches game over quickly.
  - `?storage=blocked`: simulates localStorage failure through the app storage adapter.
  - `?audio=blocked`: simulates Web Audio failure through the app audio adapter.

## Out of Scope
- Touch controls.
- Backend server, global online leaderboard, accounts, auth, multiplayer, anti-cheat.
- Downloaded sound/image/font assets.
- Mobile-specific layout beyond responsive desktop/laptop collapse.
- T-spins, combos, back-to-back scoring, marathon variants, settings pages, themes, rebindable controls.
- Hosting-provider setup, DNS setup, TLS certificate automation, or reverse proxy configuration beyond documented Vite variables.
