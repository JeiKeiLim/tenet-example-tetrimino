# job-6 eval failed tests

type: journal
source_job: 8dc1eb03-1c37-4424-94df-1b132492b0a8
job_name: Responsive polish, documentation, and production hardening
created: 2026-05-06T14:40:59.915Z

## Findings

- **summary**: job-6 code critic failed with test_bug findings; implementation retry required to strengthen acceptance tests without weakening assertions.
- **failed_stage**: code_critic
- **findings**: [{"category":"test_bug","detail":"Focus-state acceptance path presses R immediately after page.goto('/?seed=blocked-spawn-demo'), so React key listener may not be installed and reset can remain disabled. Test should wait for app readiness/start via reliable UI action before asserting focus state."},{"category":"test_bug","detail":"Remote-request test registers listener after beforeEach already loaded '/', so initial production-load requests are unobserved. Listener must be installed before navigation for that test."},{"category":"test_bug","detail":"Remote-request test only records cross-origin HTTP(S) requests. Spec also forbids same-origin backend/API/tracking calls, so same-origin /api calls or beacons should fail acceptance."}]
- **dispatch**: Retry source dev job with explicit test-strengthening requirements for acceptance focus-state and remote-request coverage.
