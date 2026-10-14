# LFA development guide

Read README.md and docs/UPGRADE-2.1.md for the implemented architecture and current limits. docs/OVERHAUL-STATUS.md records the earlier overhaul. The detailed historical specification remains under docs/superpowers/.

## Source and data

- Edit frontend source in site-src/, then run node build-site.js. The generated site/index.html is not the source.
- serve-cards.js is the HTTP router. lib/ contains appearance, persistence, reports, media, gameplay and the web simulation adapter.
- GET / injects current JSON into the compiled shell. Data-only changes do not require a site rebuild.
- The physics worker is simulate.js --json --input-stdin. It prints one result and writes no league files. The server owns web-match persistence.
- Math.random seeding for physics runs in an isolated child process. Preserve input snapshots and seeds when editing replay handling.
- rules.js defines legal scores, clock endings and playoff sudden-death overtime. Keep every score-producing path consistent with it.
- Use lib/lineup.js for six-player selection. Keep own goals out of the credited team's player-goal totals.
- League JSON updates must use lib/store.js transactions through the server. A durable journal commits a set of changes, recovery completes committed writes on restart, and read-set checks reject stale computations. lib/persistence.js supplies the individual atomic replacements. Do not bypass the store for league, schedule, history or report mutations.
- Background jobs use lib/jobs.js and lib/upgrade-api.js. Receipts are committed with results. Uncertain interrupted work requires explicit retry. Match, media and report lanes can overlap; photo execution is serialized to avoid simultaneous GPU model loads. Use the transaction AbortSignal for child processes and remote calls.
- The server owns a data-directory writer lock. CLI simulations, edits and portrait batches use lib/cli-match.js to connect to that server, or start and stop only their own server. Exhibition matches are unsaved.
- Keep permanent person/club IDs when renaming, transferring, retiring or recalling. Do not merge identities merely because their names match. Preserve champion roster snapshots and transfer entries. Unmatched legacy records keep separate legacy IDs.
- data/history.json contains live seasons. Older seasons are retained in history-archive-s1-s13.json. The archive explorer reads that archive directly; merged reporting gives live seasons precedence when numbers overlap.
- The reset marker prevents repeating the age rollback. Never run archived seeders on a live league.
- API keys belong in the server environment/.env, never config.json or generated HTML.

## Checks

Run npm test and npm run lint. Tests copy tests/fixtures/runtime into temporary directories, so they do not inherit live locks or depend on the user's current season. npm run verify:engine performs twenty isolated web-engine fixtures and checks reproducibility. npm run calibrate runs paired synthetic experiments without saving a match. Tests must never simulate into the user's real season.

ESLint covers application code and tests. The inherited engine and archived seeders are excluded from the application lint pass; changed physics behavior has regression tests in tests/overhaul.test.js. Browser files share one concatenated scope, which the lint configuration declares explicitly.

npm run dev watches code, rebuilds the site and restarts only its own server. Do not watch data/ or kill every node.exe process. The normal LFA.bat launcher starts a hidden server and stops only the process it created.

## Media and text

The local image runtime is optional. Scripts never download model weights unless their job explicitly permits it. Automatic press photos default off; cached canonical portraits may be used independently. The fal backend requires an explicit configuration switch and FAL_KEY.

Treat generated editorials as text. Validate fixture identity and interviewees before persisting. Keep factual scores, bodies and statistics under local control. SVG match illustrations and physics replays are deterministic; photo scenes are labelled AI illustrations.
