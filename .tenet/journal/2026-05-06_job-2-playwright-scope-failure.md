# job-2 playwright scope failure

type: journal
source_job: 2f639980-57cb-423c-a0d6-4a73273a02fe
job_name: Deterministic Tetris engine
created: 2026-05-06T11:19:21.787Z

## Findings

- **stage**: playwright_eval_retry_2
- **passed**: false
- **layer2_status**: skipped_no_mcp
- **classification**: eval_scope_harness_issue
- **scripted_results**: 11 Playwright tests total: 6 passed, 5 failed. Failed tests cover pause/mute UI, seeded line clear UI values, game-over leaderboard persistence, blocked storage UI fallback, and blocked audio UI fallback.
- **reasoning**: Those failed scenarios are assigned to later jobs (job-4 React game UI and playable loop, job-5 leaderboard/audio integration). Code critic and test critic for job-2 passed after deterministic engine fixes. Failing job-2 on future UI acceptance tests would violate Tenet's stated eval scope rule: each eval evaluates only the specific job's scope.
- **action**: Retry the Playwright eval job itself with corrected job-2 scope instead of retrying engine implementation for out-of-scope UI features.
