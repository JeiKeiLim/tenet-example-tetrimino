# job-2 eval failed lock delay

type: journal
source_job: 2f639980-57cb-423c-a0d6-4a73273a02fe
job_name: Deterministic Tetris engine
created: 2026-05-06T10:52:44.332Z

## Findings

- **stage**: code_critic
- **passed**: false
- **findings**: [{"category":"product_bug","detail":"src/game/engine.ts:277-300 does not apply leftover elapsed time to lock delay when gravity lands a piece during the same tick. Example: an O piece one row above the floor at level 1 with deltaMs=2400 lands after 800ms, so the 500ms lock delay should expire within that tick; implementation returns landed active piece with lockElapsedMs=0."},{"category":"test_bug","detail":"src/game/engine.test.ts:331-347 codifies incorrect timing by expecting a piece one row above floor to remain playing with lockElapsedMs=0 after getGravityIntervalMs(1) * 3."}]
- **action**: Retry source dev job with product fix and test correction.
