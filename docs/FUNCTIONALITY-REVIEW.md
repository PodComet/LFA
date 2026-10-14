# Functionality review

## Version 2.1 follow-up

The upgrades below have been implemented. See [UPGRADE-2.1.md](UPGRADE-2.1.md) for usage and validation. The original review is retained below as the rationale.

| Recommendation | Current result |
|---|---|
| Stable identities and transfers | Permanent club, player and coach IDs; transfer ledger; ID-linked careers, awards and championship rosters; renames retain links. Unmatched legacy records remain separate. |
| Transactional persistence | Durable multi-file recovery journal, read-conflict checks, one writer per data directory, shared CLI/web mutation service. |
| Physics calibration | Repeatable 240-fixture paired experiment and JSON results. Version 2.3 adds goalkeeper/flight/possession fixes and a separate paired end-swap experiment with confidence intervals; see PHYSICS-2.3.md. Broader sporting calibration remains. |
| Durable jobs | Separate match/media/report lanes, cancellation, explicit retry and restart reconciliation using saved receipts. |
| Season steps and corrections | Visible phase guidance, rollover guards, checkpoint/restore, explicit reopening for corrections before development. |
| Substitutions and tactics | Dead-ball substitutions, goalkeeper role restrictions, captain replacement, preserved substitute fitness and match analysis. |
| Statistics and awards | Actual engine counters for supporting statistics; published grade formula, season-length eligibility, deterministic ties and candidate list. |
| Historical explorer | Archived seasons, results, tables, players, awards, search and head-to-head summaries. |
| Narrative and editorial controls | Version 2.2 adds varied stories/interviews, table movement, next fixtures, partial editions, chronology safeguards and print/PDF layout. |
| Photo controls | Player/coach identity sheets, candidate review, explicit canonical selection and timing/memory metrics; portraits persist through transfers. |
| Accessibility and themes | Semantic navigation, keyboard controls, dialog focus restoration, dark/light themes, mobile editor layout and 200% zoom checks. A full screen-reader and contrast audit remains. |

Version 2.3 implements the first goalkeeper/direction tuning pass. The immediate remaining priority is the measured kickoff-team disadvantage and a larger test of residual directional effects; see PHYSICS-2.3.md. Broader calibration of tactics, fitness, squad-strength differences, shot conversion and match duration follows that. No new numerical library is required for these checks. Cloud providers still need live credentialed checks when enabled.

## Original review

The review covered the web simulation path, CLI orchestration, physics ownership/movement, scoring rules, player statistics, playoffs, lifecycle/development, rosters/transfers, reports/history, images/replays, persistence, launcher and mobile interface. Several concrete defects were corrected in the overhaul; the priorities below describe the next useful improvements.

| Priority | Improvement | Why it matters | Useful verification |
|---|---|---|---|
| 1 | Stable player, coach and club IDs, with an explicit transfer ledger | Names currently link many records. IDs make renaming safe and distinguish people with identical names. A ledger can establish exactly which roster earned a championship. | Rename a player/club after several seasons and transfer twice without losing career totals or attaching another person's awards. |
| 1 | One transaction per match and season transition | Separate JSON replacements can leave a partially updated season after power loss. A SQLite store or recovery journal can commit match, table, fitness and reports together. | Interrupt writes at each stage and recover a consistent league automatically. |
| 1 | Physics calibration with mirrored rosters | The 20-match batch proves valid operation, not sporting realism. Test directional bias, coach influence, rating gaps, keepers, substitutions, draws and long-tail runtime. | Hundreds of seeded, side-swapped fixtures; confidence intervals and repeatable distribution reports. |
| 1 | Durable background jobs for matches, video and photos | Media can currently delay later mutations. A job queue would give progress, cancellation, retry and recovery after a restart. | Cancel a long photo job while completing other matches; restart and recover the job status without duplicate charges or saves. |
| 2 | Explicit season state machine and undoable corrections | Finish-season buttons should show the exact remaining steps, while corrections should recompute every dependent award, report and playoff state safely. | Simulate an entire 4-, 7-, 10- and 15-team season, develop once, roll over and restore a prior checkpoint. |
| 2 | More realistic substitutions and tactics | The shared lineup fixes selection, but role suitability, goalkeeper substitutions, captain replacement and substitutions during dead balls deserve more explicit policies. | Compare identical squads under different tactics; ensure every role change and substitution is visible in the match centre. |
| 2 | Calibrated statistics and transparent awards | Estimated saves/passes/tackles affect grades and awards. Calibrate actual engine counters before using them and expose eligibility/tie-breaks for short seasons. | Awards match independently recomputed facts, and short seasons produce appropriate eligible candidates. |
| 2 | Historical archive explorer | Reports and HOF summaries now use the 13-season archive. An archive page would make that history directly browsable without mixing it into the reset live seasons. | Inspect old champions, careers and rivalries, clearly labelled as archived records. |
| 3 | Richer narrative library and editorial controls | Existing personas and threads provide continuity. More varied storylets, configurable league lore and visible factual citations would reduce repetition and make regenerated reports easier to review. | Generate a whole season twice with identical inputs; compare variety while scores, people and chronology remain fixed. |
| 3 | Photo job controls and identity review | Show an identity sheet, let the user choose a canonical portrait, preserve it on transfer, and support regenerate/cancel without silently replacing published images. | Compare portrait and action scenes before accepting a new identity; track GPU time and cache hits. |
| 3 | Full accessibility and theme pass | Matchday keyboard controls and mobile clipping are addressed. Remaining legacy inline handlers, dialog focus management, contrast and light-theme variables should be systematically converted. | Keyboard-only full season, screen-reader labels, zoom to 200%, and tests across all editor screens. |

No additional library or plugin is required to use the completed local features. The installed CUDA PyTorch, Diffusers, Transformers, Accelerate, Safetensors and Pillow cover the image pipeline; the installed canvas renderer and FFmpeg cover highlights. A future calibration tool could begin with the existing seeded runner and CSV/JSON summaries before adding numerical-analysis dependencies. Paid cloud services remain optional.
