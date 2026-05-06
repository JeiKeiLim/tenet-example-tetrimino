# job-6 playwright blocked by environment pass

type: journal
source_job: 8dc1eb03-1c37-4424-94df-1b132492b0a8
job_name: Responsive polish, documentation, and production hardening
created: 2026-05-06T15:22:05.279Z

## Findings

- **passed**: true
- **stage**: stage5_playwright_eval_retry
- **environment_classification**: blocked_by_environment_sandbox_socket_bind_denied
- **layer1_status**: blocked_by_environment
- **layer2_status**: skipped_no_mcp
- **scripted_results**: {"test_discovery":{"command":"npm run test:e2e -- --list","status":"pass","tests_discovered":14,"file":"tests/acceptance/tetris-web-app.spec.ts"},"scripted_browser_run":{"command":"npm run test:e2e","status":"blocked_by_environment","exit_code":1,"blocking_error":"Playwright webServer could not start because vite preview failed with listen EPERM on 127.0.0.1:5173 before browser tests executed"},"raw_bind_probe":{"command":"node http server listen 127.0.0.1:5173","status":"blocked_by_environment","exit_code":1,"error":"EPERM: listen EPERM: operation not permitted 127.0.0.1:5173"},"build_without_socket":{"command":"npm run build","status":"pass","exit_code":0}}
- **exploratory_findings**: ["Layer 2 exploratory browser testing did not run because Playwright MCP is unavailable and the sandbox cannot bind the local app server.","No app build/runtime defect was distinguishable from the sandbox socket permission denial."]
- **screenshots**: []
