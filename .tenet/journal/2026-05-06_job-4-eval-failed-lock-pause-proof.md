# job-4 eval failed lock pause proof

type: journal
source_job: 8c03bd60-aa99-482e-8b48-8126b7c352aa
job_name: React game UI and playable loop
created: 2026-05-06T13:10:18.136Z

## Findings

- **stage**: code_critic_retry_2
- **passed**: false
- **findings**: [{"category":"test_bug","detail":"Landed-piece pause test does not prove lock-delay time is frozen. It can pass because manual callbacks before/while paused do not accumulate enough time, and after resume it only checks after enough resumed time to lock. A partial paused-time leak could pass."}]
- **action**: Use final normal retry to assert no lock after less than remaining unpaused lock delay, then lock only after the remaining unpaused delay.
