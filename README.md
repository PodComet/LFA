# LFA simulator

Open **LFA.bat** to build and start the simulator. Its window stops only the server it started. The site is available at http://127.0.0.1:3456. Close an older simulator window before launching this upgraded version.

## Playing

- **Home** shows the next matchday, table leaders, form and leading scorer.
- **Season** opens the next unfinished matchday. Choose **Physics + replays** or **Instant model**. The result records which method ran; an engine failure is explicitly labelled as a model fallback.
- Completed physics matches have goal replays, a timeline, shot locations, ball territory, player heatmaps and MP4 export. Shots, passes, tackles and saves now use observed engine counters. Grades use a published formula. Instant-model supporting statistics remain labelled estimates; engine counters are not calibrated real-world measurements.
- Matchday reports are saved. Open the existing report without generating it again; **Regenerate** explicitly replaces it. Local reports are free and deterministic. Claude reports require `ANTHROPIC_API_KEY`; their interviews are fictional and validated against the roster.
- Version 2.2 adds varied match stories and player/coach interviews, table movement, next fixtures, clearly labelled partial editions and **Print / Save PDF**. Report facts stay anchored to the selected matchday. See `docs/REPORTS-2.2.md`.
- Version 2.3 improves goalkeeper positioning and saves, shares decisions between pitch directions, and fixes possession, tackle, rebound and restart behavior. New physics results record the engine version. See `docs/PHYSICS-2.3.md` for the paired comparison and limits.
- Version 2.3.1 gives opening, post-goal and second-half kickoffs one consistent reset of positions, movement targets, possession and temporary state. See `docs/KICKOFF-RESTARTS-2.3.1.md`. (Note, 2026-12-14: web matches have no second half; see `docs/PHYSICS-2.5.md`.)
- Version 2.5.1 (engine 2.3.2) makes every engine rule along the pitch its own mirror image, so both ends give the same chances. See `docs/END-SYMMETRY-2.5.1.md`.
- Version 2.4 adds all 45 home, away and third kit designs. Open **Statistics → Teams → a club** for complete strips, front/back views and **Download kit**. See `docs/KITS-2.4.md`.
- Version 2.5 measures slot, opening-kickoff and end-of-pitch balance on 2,240 fresh matches and pins seeded outcomes to the engine version. See `docs/PHYSICS-2.5.md`.
- Team profiles contain **Choose lineup and captain**. Choose six available players including a goalkeeper and a captain. Short teams can request a youth intake up to ten players.
- Complete the league, playoffs and awards before applying development. Development ages players once. Starting the next season does not age them again. The previous schedule is archived in `data/seasons/`.
- Four- to seven-team competitions use four playoff qualifiers; eight or more use eight. Odd team counts have round-robin byes. Corrections after playoffs begin require explicitly reopening the season, clearing its playoffs and awards. After development, restore a checkpoint from before development first.
- **Jobs** shows matches, reports, videos and photos running in the background, with elapsed time, cancellation and explicit retry after an interruption.
- **Controls** contains recovery checkpoints, award eligibility and tie-breaks, league lore and derby labels. Major edits automatically save a checkpoint. Restore also saves the state you are leaving.
- **Archive** explores seasons 1–13 separately from live seasons. Permanent identities link new career records and transfers even after a rename. Ambiguous older records are retained without assuming they belong to a current player.
- **Photos** reviews player and coach identities. Generate a candidate, then choose it to replace the canonical portrait. The theme button switches between dark and light; dialogs support keyboard focus and Escape.

Keyboard: Tab/Enter navigate controls, `[` and `]` change matchdays, `s` simulates the next pending match, and Escape closes supported dialogs. Replays start paused. Tables scroll within their containers on phones.

## Local AI photos

The downloaded FLUX.2 klein 4B model runs through `C:\Tools\lfa-img\Scripts\python.exe`, with its cache in `C:\Tools\lfa-img\models`. Use **Photos** to generate and select portrait candidates. A canonical portrait follows the person through renames and transfers and is reused as a reference for action images. The generated imagery is illustrative, with approximate appearance and kit interpretation.

`data/config.json` contains the photo, video and gameplay settings:

- `aiPhotos: false`: automatic report photos remain off. Set true to generate optional press images with reports.
- `imagegen.backend: "local"`: use the installed local GPU model. `"fal"` selects the optional paid cloud service and requires a server-side `FAL_KEY`. Cloud billing and live output were not exercised during this upgrade.
- `video.autoHighlights: true`: reports embed cached highlights when physics traces exist. The configured FFmpeg path points to the installed Windows encoder; hardware encoding falls back to software if necessary.
- `gameplay.persistentFatigue: false`: optional matchday fatigue is off by default. Enabling it reduces effective skills with fitness and restores some fitness after a completed matchday.
- `gameplay.homeAdvantage` defaults to 0.02; a team's `homeAdvantage` overrides it. Semifinals and finals are neutral. Form momentum can be disabled with `gameplay.formMomentum: false`.

`node scripts/gen-portraits.js 1` queues at most one missing portrait candidate through the same server as the website. `--all` deliberately requests candidates for all people without a portrait or candidate; each image loads the model independently. Review candidates on **Photos** before selecting them. Local generation never downloads models automatically. GPU time varies; use small batches first. The tested Python package versions are recorded in `requirements-images.txt`.

## Development

Use `npm run build`, `npm run serve`, `npm test`, and `npm run lint`. `npm run dev` watches application code, rebuilds the page and restarts the server without watching live data. `npm run verify:engine` runs twenty matches on a throwaway copy of the league. `npm run calibrate` runs 240 seeded synthetic fixtures and writes a comparison report without changing league data. `npm run calibrate:physics` runs 192 paired fixtures focused on goalkeeper saving, end-of-pitch balance and kickoff ownership. `npm run calibrate:kickoff` separates slot, opening kickoff and end of the pitch on fresh seeds.

`npm start` and `node simulate.js [homeIndex awayIndex]` play a pending scheduled fixture through the same transaction service as the website. Use `--exhibition` for an unsaved friendly. Command-line edits also use the server. Only one server may own a data directory.

The SPA source is in `site-src/`. `build-site.js` concatenates it without a bundler. The server injects current JSON on each page request, so API data changes do not need a rebuild. `lib/` contains simulation, reports, persistence, appearance, media and gameplay helpers. The adapted legacy physics engine is in `engine/`.

Tests start isolated temporary servers from frozen fixtures and never play fixtures in the real league. Do not run archived seeders against live data. The one-time season 14/15 reset has already been applied and is protected by `data/.reset-done`. Version 2.1 adds identities without resetting seasons or replaying matches.

See `docs/UPGRADE-2.1.md` for the current features, validation and limits, `docs/OVERHAUL-STATUS.md` for the first overhaul, and `docs/FUNCTIONALITY-REVIEW.md` for the review and follow-up status.
