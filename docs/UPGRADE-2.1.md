# LFA 2.1 — follow-up upgrades

Version 2.1 implements the functionality review after the P0–P4 overhaul. Installation adds permanent identities to existing records without resetting the league, replaying fixtures, changing ages or rewriting ratings. Existing portraits, settings, saved reports and model files remain in place.

## Using the new features

- **Season** shows the remaining steps: regular fixtures, playoff qualification, playoffs, awards, development and the next season. Development applies once. Corrections after playoffs start require explicitly reopening the season, which clears dependent playoffs and awards. After development, restore a checkpoint from before development first.
- **Jobs** shows queued and running matches, reports, videos and photos. You can change screens while they run, cancel a job, or explicitly retry a failed/interrupted job. Jobs show elapsed time rather than an invented completion percentage. Each lane processes one job at a time; the photo worker is also shared across reports and portraits to avoid simultaneous GPU model loads.
- **Controls** creates and restores checkpoints, explains awards, lists eligibility, and edits league lore and named derby pairings. Major season/roster edits save automatic checkpoints. A restore first saves the current state and requires active jobs to finish or be cancelled.
- **Archive** browses the original seasons 1–13 independently of the current league: champions, tables, player records, awards, fixtures, search and head-to-head results.
- **Photos** shows player and coach identity sheets. Generate candidates, inspect them, and choose a canonical portrait explicitly. Generating a candidate does not replace the current portrait. The canonical image follows its permanent identity through renames and transfers. Local candidates expose elapsed time and available GPU metrics.
- The **theme** control remembers dark/light mode. Dialogs trap and restore focus and close with Escape. Navigation is keyboard accessible; mobile roster fields wrap to remain readable.

## Reliability and identity

League changes use a multi-file recovery journal. The journal is the commit point: an interruption before it leaves existing files unchanged; a restart finishes an already committed set of writes. Conflicting changes reject stale work with an explanation instead of overwriting a newer league. A data-directory lock prevents two server processes from writing the same league.

Jobs commit a receipt with their result. On restart, a receipt marks a finished job as completed; uncertain work is marked interrupted and requires an explicit retry. External requests are never retried automatically after a restart. Cancelling an external request cannot guarantee cancellation of provider billing. A photo/video file produced before cancellation may remain as an unused cache file; cancelled work does not publish a new canonical portrait or saved match result.

Checkpoints include league settings, rosters, schedules, history, reports and archived season JSON. They do not delete generated image/video files, model caches or job logs. Checkpoints are retained, so periodically copy the data directory to external storage and review disk usage. They are an undo mechanism, not a substitute for an independent backup.

New records carry permanent player, coach and club IDs. Transfers have explicit ledger entries, and championship rosters are captured when the final is decided. Historical links use the existing name and club where there is one identifiable match. Ambiguous/unmatched records retain a separate legacy identity; the migration cannot reconstruct undocumented transfers or prove old championship membership.

CLI matches, edits and portrait batches use the same server as the website. If no server is running they start and stop their own server. `node simulate.js` plays the next pending fixture; two club indices restrict that selection. `--exhibition` runs an unsaved friendly. `node scripts/gen-portraits.js 1` creates one reviewable candidate; `--all` explicitly requests the entire missing batch. Each portrait job loads the model independently, so a large batch has repeated loading overhead.

## Match statistics and calibration

Physics matches now retain observed engine counters for shots, passes, tackles and saves, including substituted players. Grades use the formula visible in Controls. Model/manual supporting statistics remain labelled estimates. Grade and coach awards require at least half of scheduled regular-season fixtures, rounded up; scoring/assist awards count all appearances. Youth eligibility uses recorded match age, and missing ages do not qualify. Ties use documented statistical ordering followed by permanent identity.

Substitutions occur during dead balls, protect the goalkeeper role, preserve substitute fitness and assign a replacement captain. Match analysis includes tactic and substitution information.

`npm run calibrate` runs 240 seeded synthetic fixtures without changing league data. It compares paired, side-swapped squads across six scenarios; `docs/calibration-results.json` contains the measured results. These intervals are descriptive because paired outcomes are correlated, and the experiment does not establish real-world realism.

| Scenario | A wins / B wins / draws | Mean goals A / B |
|---|---|---|
| Equal squads | 18 / 18 / 4 | 3.80 / 3.80 |
| Direction held for A | 22 / 14 / 4 | 4.10 / 3.50 |
| A skills 82, B skills 70 | 32 / 6 / 2 | 4.65 / 2.45 |
| A keeper saving 95, B saving 70 | 19 / 18 / 3 | 3.83 / 3.88 |
| A coach 95, B coach 55 | 28 / 9 / 3 | 4.33 / 2.60 |
| A attacking, B defensive | 21 / 17 / 2 | 3.73 / 3.53 |

All 240 fixtures completed without worker failure or an illegal final score. Stronger player skills and coach ratings produced a clear advantage in this sample. Keeper improvement did not show a clear advantage, and the direction comparison needs more investigation. Larger paired experiments and targeted keeper/directional tuning are the next engine improvements. The release does not claim these effects are fully calibrated.

## Validation

- **77 automated tests passed**, including forced process exits during journal application, rollback, conflict handling, job receipts/restarts, actual worker cancellation, identity-preserving renames/transfers/recalls, canonical reuse and shared CLI/web writes.
- Complete **4-, 7-, 10- and 15-club seasons** passed through playoffs, awards, one development application, rollover and checkpoint restoration.
- **20 current-roster physics fixtures** completed with no model fallback. A saved input and seed reproduced score, goal events and traces. Total time was 87.49 seconds; mean 4.37, minimum 0.76, maximum 9.12 seconds.
- Browser checks covered new pages, checkpoints, editorial changes, background matches, keyboard navigation, dialog focus/Escape, dark/light mode, expanded mobile roster editing at 375 pixels and 200% zoom. This is not a full screen-reader or contrast certification.
- The user's updated Python stack passed imports, CUDA detection and `pip check`. A real reference-based FLUX portrait candidate completed while a match was saved, left the canonical portrait unchanged until selection, and survived a transfer after selection. End-to-end time was 46.50 seconds; generation reported 27.98 seconds and 8.59 GiB peak GPU allocation on the RTX 5070 Ti laptop GPU. Latency can vary substantially.
- Build and ESLint passed. No paid Claude or fal request was made during this upgrade.

## Python environment

The image environment is `C:\Tools\lfa-img`; the simulator points at its `Scripts\python.exe`. Install image helpers into that environment with its Python interpreter from any working directory. `requirements-images.txt` pins the tested helper versions: Diffusers 0.40.0, Transformers 5.17.0, Accelerate 1.15.0, huggingface-hub 1.32.0, Safetensors 0.8.0 and Pillow 12.3.0. CUDA PyTorch 2.14.0+cu130 remains installed separately. No additional plugin is required for the local features.

## Remaining limits

Physics retains an iteration/worker limit with a clearly labelled model fallback. Local AI photos offer approximate identity and kit consistency; they are illustrative. Cloud features need live credentialed validation when enabled. The archive cannot supply missing historical identity evidence. Background calculations may fail with a conflict if the underlying league changes, in which case review and retry. Full accessibility auditing, broader story variety and further sporting calibration remain useful follow-up work.
