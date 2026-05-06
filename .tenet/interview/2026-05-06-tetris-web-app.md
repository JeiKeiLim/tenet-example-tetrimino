# Interview: Tetris Web App

Date: 2026-05-06
Mode: Full
Rounds: 3

## Clarity Score
- Goal: 0.9 (weight 0.4)
- Constraints: 0.8 (weight 0.3)
- Success criteria: 0.85 (weight 0.3)
- **Total: 0.855 / 0.8 required**

## Round 1

### Questions Asked
1. Who is this Tetris web app for, and what would make it successful?
   > Mostly for the user personally. It is successful if the user can enjoy playing it.

2. What should the first version include beyond core Tetris play?
   > Include everything except touch control. Required features include score, levels/speed increase, next-piece preview, hold piece, pause/resume, keyboard controls, high score, and sound.

3. Is browser sound feasible without externally provided assets?
   > The user will not provide assets. Use browser-generated sound instead of downloaded sound assets.

4. What deployment configuration is required?
   > The app will be accessed externally through a custom domain and possibly a different port. Host, port, and public/custom-domain URL settings must be configurable.

5. What keyboard controls should be used?
   > WASD movement/rotation, H for hold, P for pause, M for mute, and Space for hard drop.

### Decisions Made
- Build a browser-based Tetris game focused on desktop keyboard play.
- Include core Tetris gameplay, scoring, levels/speed progression, next-piece preview, hold, pause/resume, high score persistence, mute/volume-capable sound, and a polished arcade-style interface.
- Do not include touch controls in the first version.
- Generate sound effects with the browser Web Audio API so no external sound assets are needed.
- Make local/external serving configurable through environment variables or documented scripts for host, port, and public/custom-domain URL.

### Remaining Ambiguities
- Exact frontend framework is not user-specified; choose a pragmatic modern frontend stack suitable for this greenfield repo.
- Exact scoring formula is not user-specified; use recognizable modern Tetris-style scoring.
- Exact visual theme is not user-specified; choose a polished arcade style that keeps the game readable and fast.
- Delivery mode has not been explicitly selected; default to autonomous if the user is unsure, but confirm before execution as required by Tenet.

## Summary
Build a self-contained desktop keyboard-first Tetris web app for personal play. The app should be enjoyable, complete enough to feel like a real Tetris game, and deployable behind a custom domain with configurable host and port. Audio should be generated in-browser, high score should persist locally, and touch controls are out of scope.

## Round 2

### Questions Asked
1. Can the implementation proceed with conservative defaults for stack, gameplay rules, scoring, persistence, deployment configuration, performance, security, and delivery mode?
   > Use the stack that is most comfortable for the agent. The proposed defaults are okay.

2. Should the app have a leaderboard?
   > Yes, include a leaderboard. Use a local leaderboard stored in the browser; no online/global leaderboard is required for this version.

### Decisions Made
- Stack: Vite + React + TypeScript, frontend-only.
- Browser support: latest desktop Chrome, Safari, Firefox, and Edge.
- Gameplay rules: 10x20 board, 7-bag randomizer, Super Rotation System-style rotation/wall kicks, ghost piece, lock on landing, and game over when a new piece cannot spawn.
- Controls: W/A/S/D for movement/rotation/drop, H for hold, P for pause, M for mute, Space for hard drop.
- Scoring: single/double/triple/tetris line clears multiplied by level, drop points, and level increases every 10 cleared lines.
- Persistence: local high score and local leaderboard in localStorage.
- Deployment configuration: document and support HOST, PORT, and PUBLIC_APP_URL for dev/preview and custom-domain access.
- Performance target: responsive desktop gameplay with a stable 60 FPS feel.
- Security: no auth, no server-side data, no third-party tracking.
- Delivery mode: autonomous, with required Tenet confirmation before execution.

### Remaining Ambiguities
- Exact visual details can be chosen during the visual phase as long as gameplay readability is preserved.

## Updated Summary
Build a self-contained Vite + React + TypeScript Tetris web app for personal desktop play. The first version includes complete keyboard-driven gameplay, next preview, hold, ghost piece, scoring, levels, pause/resume, generated sound, mute, local high score, local leaderboard, and configurable host/port/public URL for external custom-domain access. Touch controls, auth, server storage, and online leaderboard are out of scope.

## Round 3

### Questions Asked
1. What exact success, leaderboard, failure, scoring, timing, and performance defaults should be used after the clarity gate requested more specificity?
   > The user approved conservative defaults and asked the agent to do the work. The agent will choose exact defaults that fit the confirmed scope.

### Decisions Made
- Enjoyment/success acceptance criteria:
  - The app loads into a playable game screen without auth, backend setup, or asset downloads.
  - A player can start/restart a game, move/rotate/drop pieces, hold a piece, see the next queue and ghost piece, pause/resume, mute/unmute, complete line clears, level up, reach game over, and record a local leaderboard score.
  - Build, unit tests, and browser smoke/e2e checks pass without uncaught runtime errors.
- Local leaderboard behavior:
  - Store the top 10 finished games in localStorage.
  - Sort by score descending, then lines descending, then most recent completion time.
  - Use a default player label of `YOU`; no name-entry UI is required for the first version.
  - Provide a clear/reset leaderboard control with a confirmation prompt.
  - If localStorage is unavailable, keep leaderboard/high score in memory for the session and keep gameplay functional.
- Audio behavior:
  - Generate short Web Audio API tones for move/rotate, hold, line clear, tetris, level up, pause, and game over.
  - Initialize/resume audio only after user interaction to satisfy browser autoplay rules.
  - If Web Audio is blocked or unsupported, disable sound gracefully without blocking gameplay.
- Pause and failure behavior:
  - Pause freezes gravity, lock delay, scoring timers, and active-piece movement except P for resume and M for mute.
  - Game over occurs when a piece cannot spawn in a valid position.
  - Unsupported browser APIs should degrade gracefully where practical; latest desktop evergreen browsers are the target.
- Exact scoring:
  - Single: 100 x level.
  - Double: 300 x level.
  - Triple: 500 x level.
  - Tetris: 800 x level.
  - Soft drop: 1 point per manually dropped cell.
  - Hard drop: 2 points per dropped cell.
  - Level starts at 1 and increases every 10 total cleared lines.
- Timing and input:
  - Gravity interval starts at 800 ms and decreases by 60 ms per level, with an 80 ms floor.
  - Lock delay is 500 ms after a piece lands.
  - Horizontal held-key repeat uses a 140 ms delayed auto shift and 55 ms auto repeat.
  - Soft drop repeats at 50 ms while held.
- Rotation:
  - Use common SRS-style rotation and wall kicks for JLSTZ and I pieces.
  - O piece rotation is stable and does not need kicks.
- Performance:
  - Render with requestAnimationFrame and keep simulation timing independent from frame rate.
  - Target desktop/laptop widths at 1366x768 and above, with no layout overlap at narrower desktop widths.
  - Input should be visibly responsive within one animation frame under normal desktop load.

### Remaining Ambiguities
- None blocking. Visual styling can be finalized in the visual/spec phase.

## Final Interview Summary
Build a complete, self-contained desktop Tetris web app using Vite, React, and TypeScript. It must support configurable HOST, PORT, and PUBLIC_APP_URL for external custom-domain access, require no backend or downloaded media assets, generate sound in-browser, store high score and top-10 leaderboard locally, and provide exact keyboard-driven gameplay with scoring, levels, hold, next queue, ghost piece, pause, mute, restart, graceful localStorage/audio fallbacks, and automated verification.

## Delivery Mode Decision
- Prompt shown: The user challenged that the Full-mode delivery-mode question had not been asked explicitly. The agent acknowledged the miss and explained that `autonomous` runs the full DAG end-to-end while `agile` slices work with checkpoints.
- User response: "now, reread tenet skill and continue the job. will do autnomous mode anyway"
- Selected delivery_mode: autonomous
- Selection basis: explicit_user_choice
