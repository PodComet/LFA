# Physics 2.3

Version 2.3.1 subsequently standardized opening, post-goal and second-half kickoff resets. See [the restart update](KICKOFF-RESTARTS-2.3.1.md). The statistical measurements below apply to 2.3.0 and have not been rerun for 2.3.1.

New **Physics + replays** matches use the revised engine. Existing results, saved replays, teams, portraits and seasons are retained. Instant-model matches keep their existing behavior. No extra package, plugin or Python upgrade is needed.

## Goalkeepers

Keepers hold a position near their own goal, follow the ball and track the projected path of incoming shots. A reachable shot gets one save attempt per keeper per flight. Saving and agility improve that chance; shot power, distance and height reduce it. Unreachable shots cannot be saved. Intersections between consecutive flight frames are checked, so a fast ball cannot skip over the keeper.

Goal-bound deflections also allow saves, including a defender's own-goal rebound. Ordinary pass collections are no longer counted as saves. A successful catch retains the goalkeeper's position and possession instead of being overwritten by the next flight point. Save timeline entries identify the goalkeeper.

## Direction and possession

Both attacking directions share a decision policy. Free kicks and penalties use mirrored positioning, and free kicks travel through the same flight and goalkeeper checks as open-play shots. On-target shot coordinates respect the configured goal width. Shot counters credit the shooting team independently of the half or end of the pitch.

Rebounds lose energy and travel across the pitch instead of teleporting directly into goals. The deflector becomes the recorded last touch, so own goals and restart ownership can be identified. Pass-distance comparisons no longer cancel horizontal against vertical displacement.

Each side receives its own nearest-player movement instructions. Contact priority alternates between teams. Possession changes clear the previous owner's flags, and only the current ball owner can execute a ball action. A kicker waits for their own kick to depart instead of immediately collecting it again. Successful tackles remain in play; actual fouls and offsides award the opposing team a restart.

## Verification and limits

`npm run calibrate:physics` runs 192 unsaved synthetic matches: 32 seeds, two pitch orientations and goalkeeper saving ratings of 55, 70 and 90. The kickoff team is held constant in each end-swap pair and alternated across seeds. Other skills and squads are equal. Results include goalkeeper sensitivity, directional effect, kickoff advantage and approximate 95% intervals clustered by seed. Arguments can select the code folder, output JSON, seed count and starting seed.

The release comparison uses seeds 95000–95031, separate from the development experiments. Its raw baseline and revised results and summary are stored beside this document. These are controlled simulation checks, not a claim that the simulator reproduces real six-a-side statistics. Wider comparisons of tactics, fitness, squad strength, shot conversion and match duration remain useful follow-up work.

New saved physics matches record `engineVersion: "2.3.0"`. Seeded re-simulation is reproducible with the same code version and inputs; upgrading the engine can change a re-simulated result. Existing goal replays use their saved traces and do not require re-simulation.

**Remaining priority:** the release sample still shows a kickoff-team disadvantage (mean -0.81 goals, approximate 95% interval -1.51 to -0.11). The direction interval includes zero but remains too wide to establish competitive neutrality. Keep these as explicit calibration follow-ups: expand the independent-seed sample and examine kickoff/restart positioning and contact order before calling the engine fully balanced. No score adjustments or forced outcomes were used to improve these measurements.

## Release measurements

Each entry is the mean and approximate 95% interval. The independent unit is a seed, with its two mirrored orientations kept together.

| Measure | Previous engine | Physics 2.3 |
|---|---:|---:|
| Change in goal difference when attacking down versus up | -3.81 (-5.13 to -2.49) | 1.13 (-0.20 to 2.45) |
| Fewer goals conceded with keeper saving 90 versus 55 | 0.31 (-0.08 to 0.71) | 0.95 (0.49 to 1.42) |
| Kickoff-team goal difference, averaged over both ends | -0.13 (-0.66 to 0.41) | -0.81 (-1.51 to -0.11) |

All 192 fixtures completed in each version. Physics 2.3 also passed 100 automated tests, 20 website-run matches with legal results and complete goal traces, one exact seeded replay comparison, and desktop/mobile replay-control checks. A finite sample cannot prove zero directional or kickoff advantage. Save totals are not directly comparable across versions: the previous engine counted some pass collections as saves.

Note, 2026-12-14: the kickoff and direction figures above are superseded, for the current engine, by docs/PHYSICS-2.5.md, which separates slot, opening kickoff and end on an independent seed block.
