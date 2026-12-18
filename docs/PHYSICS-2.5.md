# Physics 2.5

Version 2.5.0 measures whether the physics engine favours a slot, the opening kickoff or an end of the pitch. The engine itself is unchanged. The verdict is "review": the slot and the opening kickoff lie inside the equivalence margin, and the end of the pitch does not. The end effect is recorded below as a known bias, with its interval. Whether a later release acts on it is the owner's decision.

## What was measured

The first slot of a match is the team the engine processes first. In a normal match it also attacks down the pitch and takes the opening kickoff. `npm run calibrate:kickoff` separates these three. For each seed it plays four matches between two equal squads, with club A always in the first slot: the opening kickoff goes to slot 1 or to slot 2, and the ends are normal or mirrored. The response is the first slot's goal difference. Both squads are the fixture league's first club with at least eight players, with every skill at 70, keeper saving at 70 and fitness at 100.

The block was seeds 97000 to 97559: 560 seeds and 2,240 matches. All 2,240 completed. There were no failures, so no match timed out, hit the iteration limit or ended on an illegal score. The run used 12 workers and took 29 minutes 30 seconds of wall time. Every match reports engine version 2.3.1. The summary and one row per match are in `physics-2.5-kickoff.json` beside this document.

Each effect is a contrast of the first slot's goal difference. The slot effect is the mean over all four configurations. The opening-kickoff effect is the mean when slot 1 kicks off minus the mean when slot 2 kicks off. The direction effect is the mean with normal ends, where slot 1 attacks down, minus the mean with mirrored ends, where slot 1 attacks up. The interaction is halved, so it sits on the same scale. The clustered interval treats each seed's four matches as one unit. The per-match interval treats every match as independent. Both are the mean plus or minus 1.96 standard errors.

An effect passes when its clustered 95% interval lies inside plus or minus 0.5 goals with a half-width of at most 0.25.

## Results

Each entry is in goals of first-slot goal difference.

| Effect | Clustered mean (95% interval) | Half-width | Per-match 95% interval | Inside plus or minus 0.5 |
|---|---:|---:|---:|---:|
| Slot: mean of all four configurations | 0.01 (-0.10 to 0.12) | 0.11 | -0.10 to 0.12 | Yes |
| Opening kickoff: slot 1 kicks off minus slot 2 kicks off | -0.20 (-0.44 to 0.03) | 0.23 | -0.43 to 0.02 | Yes |
| Direction: slot 1 attacks down minus slot 1 attacks up | 0.45 (0.22 to 0.67) | 0.22 | 0.22 to 0.67 | No |
| Interaction, halved | -0.15 (-0.38 to 0.07) | 0.23 | -0.38 to 0.08 | Not judged |

All three judged intervals are precise: each half-width is at most 0.25. The slot and opening-kickoff intervals lie inside the margin and include zero. The direction interval excludes zero, and its upper end, 0.67, is above 0.5. Judged against the margin of 0.5 and the half-width of 0.25, the decision is "review", not "balanced". The interaction is reported and not judged.

The known bias is the end of the pitch. A side attacking down does better than the same side attacking up: the first slot's goal difference is 0.45 goals higher with normal ends than with mirrored ends (0.22 to 0.67). A derived reading, secondary to that measured figure: the contrast compares two configurations in which the same end advantage changes sides, so it counts one club's advantage twice. The club attacking down therefore gains about half of 0.45, or 0.22 goals of goal difference a match, and half the interval runs from 0.11 to 0.33. This reading assumes the end is worth the same to either slot, which this design cannot separate; it is also an average over both kickoff arms (the interaction interval includes zero but does not rule out a difference). The same halving puts the opening kickoff at -0.10 goals for the side that kicks off (-0.22 to 0.01), an interval that includes zero.

(Note, 2026-12-16: version 2.5.1 removed the rules behind this end effect. On engine 2.3.2 the direction effect is -0.09 (-0.31 to 0.13). See `docs/END-SYMMETRY-2.5.1.md`.)

The four configurations gave these mean goal differences for slot 1, over 560 matches each: first kickoff with normal ends 0.05 (244 wins, 85 draws, 231 losses); first kickoff with mirrored ends -0.24 (231, 65, 264); second kickoff with normal ends 0.41 (275, 81, 204); second kickoff with mirrored ends -0.19 (230, 75, 255). The first is the configuration the default web path plays: no `openingKickoff` and no mirrored pitch. Its per-match interval, computed from the rows of the result file, is -0.17 to 0.28.

## The 2.3 figure, read again

`PHYSICS-2.3.md` reported a kickoff-team disadvantage of -0.81 goals, with an approximate 95% interval of -1.51 to -0.11. That figure was the first slot's goal difference, averaged over both ends, on one block of 32 seeds: seeds 95000 to 95031, 64 matches with both keepers at saving 70, on engine 2.3.0. In that setup the first slot was processed first and took the opening kickoff in every match. The figure therefore mixed processing order with the opening kickoff. Averaging the two ends balanced the end.

On the new block the same quantity, the two first-kickoff configurations averaged over both ends, is -0.09 (-0.26 to 0.07). It was computed from the rows of the result file, clustered by seed. It equals the slot effect plus half the opening-kickoff effect: 0.01 plus half of -0.20 gives -0.09. Taken one at a time, the new block shows a slot effect, which carries processing order, of 0.01 (-0.10 to 0.12); an opening-kickoff effect of -0.20 (-0.44 to 0.03); and an end effect of 0.45 (0.22 to 0.67). The 2.3 direction figure, 1.13 (-0.20 to 2.45), measured the same change between attacking down and attacking up, so it is on the same scale as 0.45.

A 32-seed block has a wide interval. The 2.3 kickoff interval was 1.40 goals wide; the new one is 0.33 goals wide. The two intervals overlap between -0.26 and -0.11. The blocks also differ in engine version, 2.3.0 against 2.3.1, and in the interval rule: 2.3 used two standard errors and 2.5 uses 1.96. This document does not explain the difference between -0.81 and -0.09 beyond these numbers.

## Per-slot tallies

Each counter is a per-match mean. The difference is slot 1 minus slot 2, relative to the mean of the two slots; a negative difference means slot 2 is higher.

| Counter | Slot 1 | Slot 2 | Difference | Outside 5% | Matches |
|---|---:|---:|---:|---:|---:|
| Shots | 97.96 | 98.25 | -0.3% | No | 2,240 |
| Shots on target | 55.87 | 56.04 | -0.3% | No | 2,240 |
| Tackles | 489.70 | 490.21 | -0.1% | No | 2,240 |
| Tackles won | 146.55 | 146.66 | -0.1% | No | 2,240 |
| Fouls | 167.37 | 167.46 | -0.1% | No | 2,240 |
| Passes | 1,409.79 | 1,405.27 | 0.3% | No | 2,240 |
| Saves | 1.54 | 1.52 | 1.1% | No | 2,240 |
| Penalties | 0.054 | 0.062 | -12.3% | Yes | 2,240 |
| Ball territory | 49.96% | 50.04% | -0.1% | No | 2,240 |

One counter is outside the 5% band: penalties, 0.054 against 0.062 a match, or 122 against 138 in total, counted from the rows. Penalties are rare, and at this sample size a gap of this kind is within sampling noise. Treating each total as a Poisson count, the standard deviation of the difference is the square root of 260, about 16, and the observed difference is 16: one standard deviation. Saves, the other low counter at about 1.5 a match, differ by 1.1%.

Free kicks, offsides and possession were not tallied. Ball territory is where the ball is, measured along the pitch toward each slot's attacking goal and sampled every 50 iterations. It is territory, not possession. Penalties are attributed to the team that last touched the ball before the iteration in which the engine awarded the penalty, not to the team named in the award, so that tally is approximate.

## The fitness reset

`switchSide` in `engine/lib/setPositions.js` runs once, when `engine.initiateGame` sets up the match, and only on the second slot's six starters. Their fitness becomes 100, or rises by 50 when it is below 51. The first slot keeps its input fitness, the substitutes are not touched, and kickoffs after goals do not change fitness. The program lowers a player's stored fitness between matches only when `gameplay.persistentFatigue` is on, so the reset matters only then, or after it is turned off while fitness it lowered is still below 100. Nothing was changed.

The fitness mode of the script measures the reset alone. Both squads start at fitness 60. In one match of each seed the six first-slot starters get the same reset by hand. The first slot kicks off and the ends are normal. Seeds 99000 to 99479 gave 960 matches with no failures, on 12 workers, in 12 minutes 13 seconds of wall time. Giving the first slot the reset changed its goal difference by -0.10 goals: clustered interval -0.43 to 0.23, per-match interval -0.45 to 0.25. The interval includes zero. Its half-width, 0.33, is wider than the 0.25 used for the factorial; it bounds the effect and was not judged against the margin. The results are in `physics-2.5-fatigue.json`.

This isolates the reset at skill 70. With `persistentFatigue` on, `lib/web-simulation.js` also scales every player's skills by fitness before the match. That scaling applies to both clubs alike, whichever slot they take, and it is not part of this number. The -0.10 is therefore not the whole effect of `persistentFatigue`.

## Where a mirrored match first differs

`scripts/mirror-lockstep.js` steps a plain and a mirrored engine from the same seed side by side, reflects the mirrored one back and compares the two after every iteration. It compares the score, the ball, possession and every player, on unrounded positions; two numbers count as equal when they differ by at most 0.000001. The run on seeds 97000 to 97019, capped at 20,000 iterations, is in `physics-2.5-lockstep.txt`.

All 20 seeds diverged, every one at iteration 1. The engine's very first step is not reflection-symmetric, so a mirrored configuration is a different match from the start. The first field to differ, in the locator's check order (score, ball, possession, then the first slot's players before the second slot's), was the ball in 16 seeds and a player in 4, all four in the first slot. In seed 97000 the ball ended the first iteration at [202, 308, 0] in the plain match and at [202, 304, 0] in the mirrored match reflected back. The ball started on the centre spot, at 300 along the length, so it moved 8 units along the pitch in one match and 4 in the other.

Every ball difference was 4 units along the length of the pitch, with no difference across it or in height. The player differences were 2 or 4 units along the length. The pitch is 400 units wide and 600 long, so 4 units is 0.67% of its length. The engine rounds ball trajectory points half-up to whole units, and one such rounding can separate a value from its reflection by at most 1 unit. The first steps are two to four times that, so they are larger than a rounding-sized step, and this evidence does not point to reflection-exact rounding as the remedy. The locator does not name the line that produces the step. It locates an asymmetry; it does not measure a bias. The size of the bias is the factorial's direction effect.

## One fixed direction

No production path calls `engine.startSecondHalf`. The web runner, `lib/engine-match.js`, never calls it, so a web match never changes ends. The first slot always attacks down: `engine.initiateGame` turns only the second slot around. Which club takes the first slot is a seeded coin flip per match. The web simulator does not pass `homeFirst`, so `lib/engine-match.js` draws it from the match's seeded random stream. The first slot also takes the opening kickoff. In each web match, then, the club chosen by that flip is processed first, attacks down and kicks off: the first-kickoff, normal-ends configuration in the results above.

## What changed

`lib/engine-match.js` accepts an `openingKickoff` input for calibration. Without it, or with `'first'`, nothing changes and no random number is drawn; `'second'` hands the opening kickoff to the second slot, and any other value throws. The module now exports the engine version. A golden test, `tests/engine-golden.test.js`, pins the seeded outcomes of seeds 95000 to 95002 to that version, so those outcomes cannot change without a version bump, and the version cannot change without new outcomes.

`scripts/calibrate-kickoff.js` runs the factorial and the fitness mode, with its statistics in `lib/kickoff-design.js` and the shared equal squad in `lib/calibration-squad.js`. It refuses the spent seeds 95000 to 96023. `scripts/mirror-lockstep.js` is the locator. `scripts/calibrate-engine.js` now reads its squads and pitch from the test fixtures instead of the live league. Its direction scenario keeps A in the first slot and exchanges ends; before, its two arms were the same match.

Validation: 155 automated tests pass and lint is clean. `npm run verify:engine` played 20 isolated web-engine matches and reproduced the first exactly from its seed. `node build-site.js` leaves `site/` unchanged.

The match engine remains version 2.3.1 and seeded outcomes are unchanged: the app version changes to 2.5.0. No new dependency is required.

## Limits

The squads are synthetic and equal. These are controlled simulation checks, not a claim about real six-a-side football. Processing order was not switched on its own: the slot effect carries it, with the opening kickoff and the ends balanced. A finite sample bounds an effect; it does not prove that the effect is zero. The slot and opening-kickoff intervals include zero, and effects up to their ends remain possible.
