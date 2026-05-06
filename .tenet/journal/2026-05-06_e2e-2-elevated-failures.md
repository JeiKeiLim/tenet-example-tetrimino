# e2e-2 elevated failures

type: journal
source_job: 00d8e86e-213e-42ba-8c35-be52063fbef7
job_name: Final acceptance
created: 2026-05-06T21:28:28.465Z

## Findings

- **summary**: After final acceptance passed with sandbox caveat, an elevated Playwright run outside the sandbox was possible and revealed real acceptance failures. These must be remediated through Tenet.
- **command**: npx playwright test
- **result**: 6 failed, 8 passed
- **passed**: ["fresh load layout","configured host and port","production bundle served","desktop layout stability","collapsed layout","no extra side-card frame","visible focus states","production page no remote runtime assets/APIs"]
- **failed**: [{"test":"keyboard play moves, rotates, hard drops, and holds without scrolling","symptom":"After page.keyboard.press('R'), game-state remained 'State: ready' instead of playing."},{"test":"pause freezes gameplay until resumed and mute toggles independently","symptom":"After pressing P, game-state remained ready instead of paused, indicating game did not start before pause path."},{"test":"seeded line clear updates score, lines, and level-visible values","symptom":"Score stayed 0 instead of reaching expected 138."},{"test":"game over saves a top-10 local leaderboard entry and survives reload","symptom":"After pressing R on blocked-spawn demo, game-state stayed ready instead of game over."},{"test":"blocked storage degrades to session leaderboard without crashing","symptom":"Leaderboard stayed empty; expected YOU entry."},{"test":"blocked audio disables sound without blocking gameplay","symptom":"Game-state stayed ready instead of playing or game over."}]
- **inference**: Failures share a startup/keyboard-readiness or production acceptance interaction issue around R/keyboard-triggered start in production Playwright runs. Need fix app/test contract so keyboard start/restart and seeded flows work reliably in real browser execution.
