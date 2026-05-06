# job-2 eval failed post lock remainder

type: journal
source_job: 2f639980-57cb-423c-a0d6-4a73273a02fe
job_name: Deterministic Tetris engine
created: 2026-05-06T11:04:08.787Z

## Findings

- **stage**: code_critic_retry_1
- **passed**: false
- **findings**: [{"category":"product_bug","detail":"advanceLockDelay applies leftover time to lock delay but drops lockElapsedMs - LOCK_DELAY_MS after the lock occurs. Example deltaMs=2400: 800ms to land, 500ms to lock, 1100ms remains and should advance the newly spawned piece, preserving equivalence with slicing into 800 + 500 + 1100."},{"category":"test_bug","detail":"engine.test.ts proves the original O locks but does not assert equivalence between one large tick and equivalent smaller ticks, so it misses dropped post-lock remainder."}]
- **action**: Retry job-2 with frame-rate deterministic remainder propagation after lock/spawn.
