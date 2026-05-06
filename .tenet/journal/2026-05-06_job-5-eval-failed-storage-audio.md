# job-5 eval failed storage audio

type: journal
source_job: 1a333058-e144-4644-b802-7b57a5537572
job_name: Local leaderboard and generated audio integration
created: 2026-05-06T13:51:58.273Z

## Findings

- **stage**: code_critic
- **passed**: false
- **findings**: [{"category":"product_bug","detail":"tetris.highScore.v1 is persisted with extra name field; spec high-score schema allows only score, lines, level, completedAt."},{"category":"product_bug","detail":"Audio unavailable status is not detected until first attempted sound; no AudioContext initially shows Audio: ready instead of unavailable/disabled."},{"category":"test_bug","detail":"High-score persistence tests use toMatchObject and do not assert exact stored high-score shape, missing extra name property."}]
- **action**: Retry job-5 to normalize high-score shape and eager audio availability/status detection; strengthen tests.
