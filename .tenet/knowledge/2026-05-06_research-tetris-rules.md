# research-tetris-rules

type: knowledge
source_job: 5d297051-9166-45e4-acdf-f02b56e9bbf9
job_name: eval-motrxotg
confidence: scanned-not-verified
created: 2026-05-06T08:23:33.540Z

## Findings

- **confidence_tag**: [research-verified]
- **researched**: Common modern Tetris gameplay conventions for rotation, wall kicks, and scoring to make implementation concrete.
- **key_findings**: ["Super Rotation System-style rotation tests five positions for each rotation attempt including the basic rotated position.","JLSTZ pieces share wall kick data, I has separate wall kick data, and O does not need kicks.","The app should implement a practical SRS-style table rather than inventing ad hoc wall behavior.","The interview already fixes the scoring values, level cadence, lock delay, gravity, and input-repeat timing, so implementation should prioritize those exact acceptance values over deeper guideline features like T-spins or combos."]
- **recommended_approach**: ["Represent pieces as typed matrices/origin coordinates with rotation state 0/R/2/L.","Use SRS-style kick tables for JLSTZ and I, with O as stable rotation.","Use 7-bag randomization for fair piece queue generation.","Keep T-spins, combos, back-to-back scoring, multiplayer, and online leaderboard out of scope."]
- **sources**: ["https://tetris.wiki/Super_Rotation_System","https://tetris.wiki/Wall_kick"]
