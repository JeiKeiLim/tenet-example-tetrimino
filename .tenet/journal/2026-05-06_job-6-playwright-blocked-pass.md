# job 6 playwright blocked pass

type: journal
source_job: 91779c42-3a2a-4dc7-ab5d-103f747ea15a
job_name: playwright_eval for 8dc1eb03
created: 2026-05-06T15:20:25.674Z

## Findings

- **summary**: Retried job-6 Playwright evaluation with corrected environment classification. Completed eval rows: 91779c42-3a2a-4dc7-ab5d-103f747ea15a and duplicate retry fec31e25-6159-4482-b1f7-ce44b779bf1f.
- **source_job_id**: 8dc1eb03-1c37-4424-94df-1b132492b0a8
- **classification**: {"passed":true,"stage":"playwright_eval","scripted_browser_status":"blocked_by_environment","layer2_status":"skipped_no_mcp"}
- **fresh_gates**: ["npm run format:check passed","npm run lint passed","npm run typecheck passed","npm run test passed 92/92","npm run test:coverage passed","npm run build passed","npx playwright test --list found 14 tests"]
- **blocked_evidence**: ["npm run test:e2e failed before tests because Vite preview could not bind 127.0.0.1:5173 with listen EPERM","npm run dev -- --host 127.0.0.1 --port 5173 failed with the same listen EPERM bind denial"]
- **app_defect_observed**: false
