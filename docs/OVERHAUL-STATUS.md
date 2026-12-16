# Overhaul status — 19 September 2026

This document records the initial overhaul. The subsequent version 2.1 implements the follow-up review: identities, recovery transactions, durable jobs, checkpoints, observed physics counters, archive exploration, portrait review and interface changes. See [UPGRADE-2.1.md](UPGRADE-2.1.md) for current behavior and remaining limits; the historical limitations below describe the earlier version.

The original checkout was clean at `1fb5684`. Its first seven P0 tasks were already implemented. This upgrade resumed with the season reset and continued across P1–P4 in an isolated working copy before installation.

## Implemented

| Area | Result |
|---|---|
| P0: trustworthy data | Seasons 14/15 reset; all 45 S15 fixtures pending; 98 matched double-age corrections; unmatched Nigtem and Polt unchanged. Rosters, skills and coaches retained. The 1–13 archive remains intact. |
| P0: consistency | Atomic JSON replacement, server error handling, serialized mutations, lifecycle guards, persistent appearances, report cache, deterministic stills, regenerated cards and editor error toasts. |
| P1: matches | Physics workers for web and playoff matches, deterministic seeds and input snapshots, explicit model fallback, shared lineup selection and saved goal traces. |
| P1: media and UI | Canvas replay, shared browser/video drawing, cached MP4 highlights, fresh page data without rebuilding, in-place match updates and progress. |
| P2: coverage | Archived context, rivalries, form, personas, bounded quote memory, persistent story threads, deterministic local reports, schema-checked Claude editorials, previews, awards race, retrospective and HOF career/departure information. |
| P3: photos | Cached FLUX.2 klein 4B, optional local portraits and reference-based press images, persisted identity prompts, profile photo fallback, batch command, configurable optional cloud adapter. |
| P4: gameplay | Six-player selection and captain editing, short-roster youth intake, per-team home advantage, momentum, optional persistent fatigue, odd-team schedules, balanced home allocation, 4/8 qualifiers and stable bracket slot assignment. |
| P4: maintenance | Source split, recommended ESLint rules for application code, formatter configuration, development watcher, safe launcher, responsive match cards/tables, keyboard controls, dashboard and positional match analysis. |

## Validation

- 20 web physics matches completed without model fallback. Every score passed the shared LFA rules, each goal had a recorded trace, and a saved input/seed reproduced the score, scorers and trace exactly.
- The final measured batch took 105.54 seconds in total: mean 5.28 seconds, minimum 0.62, maximum 39.51. Home won 9 and away won 11. This is a smoke test, not a statistical calibration of realism.
- Automated tests cover score laws, reset invariants, atomic replacement, lifecycle guards, deterministic illustrations, persistence, route failures, duplicate-click serialization, lineup and schedule invariants, report consistency, roster validation and physics regressions.
- Desktop and 375-pixel browser checks exercised navigation, keyboard matchday changes, lineup controls, replay play/pause, report rendering and overflow. Screenshots were inspected and mobile card clipping was corrected.
- MP4 output rendered with the installed encoder. Portrait and four reference-image scenes ran on the RTX 5070 Ti laptop GPU. The repeated scene has an identical SHA-256 hash.
- The first portrait benchmark took 36.81 seconds with 7.83 GiB peak GPU allocation. The consistency batch used up to 8.60 GiB. Three later reference scenes took 14–18 seconds; one earlier reference scene recorded a 2,903-second stall. Do not treat the fastest time as a guaranteed latency.
- No paid Claude or fal request was made. Claude schema integration is exercised with a stubbed SDK response; cloud support is implemented from the provider's documented interface but needs a live credentialed smoke test when enabled.

## Engine defects corrected during validation

Players now receive their team identifier, and substitutes inherit it. Dribbling moves the ball with its carrier in the correct direction. Kick power reaches the ball-flight/save calculation; previously an absent value made certain saves automatic. Boundary handlers receive team IDs and deflection handlers receive team objects. Players cannot collect aerial balls above their reach. Kickoff orientation is seeded independently of home status and recordings are normalized to home/away order.

## Deliberate limits and further work

- Supporting player statistics and grades are still estimated; only engine goals/assists and spatial observations are presented as engine-derived. The spatial display does not claim calibrated expected goals.
- The historical engine has asymmetric tactical routines. Random kickoff orientation avoids permanently assigning one direction to the home team; a larger mirrored-roster calibration should measure and reduce remaining directional and role biases. (Note, 2026-12-16: the end-of-pitch rules were made symmetric in 2.5.1; slot order is not changed. See `docs/END-SYMMETRY-2.5.1.md`.)
- Physics remains bounded by an iteration limit and a worker timeout; a failure produces a clearly marked quick-model result.
- Heavy media operations share the server's mutation queue. Other writes can wait while photos or videos render. Reads remain available. A persistent background job queue with cancellation is the next reliability improvement.
- Automatic photos remain disabled. The canonical portrait approach improves continuity but does not guarantee exact hair, number or kit colours in every generated scene. SVG and replay graphics remain the deterministic representations.
- JSON writes are atomic per file, not one transaction across league, history and schedule. A database or recovery journal would further protect a season from power loss between writes.
- Legacy names are still used as identifiers. Active-season name changes are blocked to prevent breaking recorded results; stable IDs would support unrestricted renaming and richer transfer history.
- The local story library, full CSS colour consolidation/light theme and calibrated shot-quality model remain expansion opportunities. Existing text and layout were retained where compatible; generated HTML is intentionally changed by the new features rather than claimed byte-identical to the pre-overhaul page.

Provider references: [fal image-edit schema](https://fal.ai/models/fal-ai/flux-2/klein/4b/edit/api), [fal direct inference](https://fal.ai/docs/documentation/model-apis/inference/synchronous).
