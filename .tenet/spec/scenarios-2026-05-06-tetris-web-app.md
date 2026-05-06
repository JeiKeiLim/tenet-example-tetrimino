# Scenarios: Tetris Web App

## Scenarios (Success)
1. Fresh load:
   - Given the user opens `/`
   - When the app loads
   - Then the arcade layout appears with a central 10x20 board, left stats/hold panel, right next/controls/leaderboard panel, and no backend/auth prompt.

2. Core keyboard play:
   - Given a game is running
   - When the user presses `A`, `D`, `W`, `S`, `Space`, and `H`
   - Then the active piece moves left/right, rotates with SRS-style kicks, soft drops, hard drops, and holds once for that piece without page scrolling.

3. Pause and mute:
   - Given a game is running
   - When the user presses `P`
   - Then gravity and lock delay stop, a pause overlay appears, and piece movement is ignored until `P` is pressed again.
   - When the user presses `M`
   - Then generated sound toggles without changing gameplay state.

4. Scoring and leveling:
   - Given the player clears lines
   - When one, two, three, or four lines clear
   - Then score increases by `100`, `300`, `500`, or `800` times the current level respectively, total lines increase, and level increments every 10 lines.

5. Local leaderboard:
   - Given the game reaches game over with a score
   - When the final score is recorded
   - Then the top-10 local leaderboard updates, sorts by score descending, then lines descending, then recency, and persists across page reloads when localStorage is available.

6. Configurable external access:
   - Given `HOST=0.0.0.0 PORT=8080 PUBLIC_APP_URL=https://tetris.example.com`
   - When `npm run dev` starts
   - Then Vite listens on the configured host/port, uses strict port behavior, and derives explicit allowed hosts from the public URL.

7. Responsive desktop layout:
   - Given browser widths of 1366, 1440, and 1920 pixels
   - When the game screen renders
   - Then the board and panels do not overlap, text stays inside containers, and board dimensions remain stable while score/leaderboard updates.

## Anti-Scenarios (Failure)
1. Silent port switching:
   - Given the configured `PORT` is unavailable
   - When the dev or preview server starts
   - Then it must fail rather than silently choosing a different port.

2. Unsafe allowed hosts:
   - Given a custom domain is configured
   - When Vite server config is generated
   - Then it must not use `allowedHosts: true`; only controlled explicit hosts are allowed.

3. Storage blocked:
   - Given localStorage throws `SecurityError` or write failures
   - When the user plays and reaches game over
   - Then gameplay must continue, session leaderboard must work in memory, and the UI must not crash.

4. Audio blocked:
   - Given Web Audio API is missing or `AudioContext.resume()` rejects
   - When sound would play
   - Then gameplay must continue, sound must be disabled, and no uncaught runtime error may occur.

5. Pause leak:
   - Given the game is paused
   - When time passes or the user presses movement/drop/hold keys
   - Then gravity, lock delay, score, and active piece position must remain unchanged except for `P` resume and `M` mute.

6. Layout instability:
   - Given score, lines, level, and leaderboard values update
   - When values become longer
   - Then the board must not resize or shift, and text must not overlap adjacent panels.

7. Invalid game-over handling:
   - Given a new piece cannot spawn
   - When the engine tries to create the next piece
   - Then the game enters game over exactly once and records a leaderboard entry only once for that finished game.

8. Asset dependency regression:
   - Given the app is built for production
   - When the page runs
   - Then it must not request remote fonts, remote images, sound files, analytics, or backend APIs.
