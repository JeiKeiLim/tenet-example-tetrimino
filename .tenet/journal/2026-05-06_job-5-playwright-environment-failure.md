# job-5 playwright environment failure

type: journal
source_job: 1a333058-e144-4644-b802-7b57a5537572
job_name: Local leaderboard and generated audio integration
created: 2026-05-06T14:06:49.134Z

## Findings

- **stage**: playwright_eval_retry_1
- **passed**: false
- **classification**: environment_startup_blocker
- **details**: Playwright failed before executing tests because Vite preview could not bind 127.0.0.1:5173 with listen EPERM. Retries with HOST=0.0.0.0 PORT=5174 and direct dev server on 127.0.0.1:5175 also failed with listen EPERM.
- **non_e2e_gates**: ["format:check passed","lint passed","typecheck passed","unit tests passed 90","coverage passed","build passed","code critic passed","test critic passed"]
- **action**: Retry Playwright eval with blocked_by_environment classification; do not retry source for sandbox socket denial.
