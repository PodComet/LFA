# Reporting upgrade — LFA 2.2

Local reports now use a larger writing library, recorded match context and distinct player/coach voices. No additional Python package, plugin or paid service is required.

## What changed

- Match stories distinguish recorded comebacks, prolific scorers, clean sheets, draws and extended finishes. Match titles, openings, questions and reactions vary deterministically with the edition and fixture.
- Reports include the stories of the round, matchday numbers, table movement, a player-of-the-matchday selection and the next scheduled fixtures.
- Interviews rotate among recorded players and coaches, including losing sides. Permanent identities preserve persona and quote memory through transfers. Recent answers are avoided; every interview is explicitly fictional.
- Reports generated after one fixture are labelled partial, including their provisional player award. Completing another fixture invalidates the partial edition so a fresh one can be generated.
- Regenerating an older report excludes later results, champions and quotes. Historical speakers come from the saved match roster where available. Regenerating an earlier edition does not reopen a story already updated by a later edition.
- Comebacks, lead changes and final-goal claims require a complete, uniquely ordered scoring record consistent with the score. Missing timing does not become an invented dramatic moment. Estimated saves are not described as observed match incidents.
- AI mode can vary headlines and fictional interviews. Its output cannot replace the factual body, scoring moment, table, coverage, summary or upcoming fixtures, and cannot substitute a different interviewee. Free-text AI headlines/interviews still require human editorial judgment; no paid request was used for validation.
- The report page has a clearer reading layout, light/dark styles, readable mobile tables, sources and a **Print / Save PDF** button. Older stored editions remain readable.

## Use

Play at least one fixture on a matchday, then choose **Local Report**. Complete the matchday for the full edition. **Regenerate report** explicitly replaces a saved edition using current corrected records. **Print / Save PDF** opens the browser's print dialog.

The upgrade preserves saved league results and existing report files. Existing reports acquire the new writing only when regenerated. The archived season context remains limited to records actually available; no undocumented incidents or historical player identities are reconstructed.

## Verification

The full suite passed 87 tests, including ten new report regressions. Targeted report tests passed after the final wording and table-order fixes. Browser checks covered partial/full editions, cache invalidation after another fixture, repeatable regeneration, legacy editions, desktop, 375-pixel mobile, light theme, 200% zoom and print styling. Test matches and reports were generated in isolated temporary leagues, never in the live season.
