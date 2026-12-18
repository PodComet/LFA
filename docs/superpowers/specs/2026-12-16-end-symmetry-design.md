# LFA end symmetry: design document

Date: 2026-12-16 · Repo: `C:\Users\talay\Labornis\LFA` (branch `roster-hof-stills-career-stats`, HEAD `515d0ed`, version 2.5.0, engine version `2.3.1`, 155 tests green) · Status: **awaiting owner approval. Nothing is implemented.**

Scope, in the owner's words (2026-12-15): "both ends identical, with the test".

Builder check (2026-12-16, independent reviewer, read-only): three questions, all settled here as the author's calls. How the engine change is split into commits when the golden test ties outcomes to the version (section 8.1). Which pitch lengths the claim covers: the league's 600, and nothing else (section 2). Which seeds each release run uses and what happens on each verdict (sections 4 and 8.2). It also corrected six statements against the code; all are fixed in this text.

How it was produced. A root-cause run on 2026-12-15 found the cause three independent ways and survived an attempt to refute it. A throwaway build of the fix was then tried by six agents: one built it, four checked the match adapter, the match outcomes, the tests and the completeness of the change, and one tried to break the result. The last one found real gaps, so the design below is the build it recommended, with simplifications of mine, built once more in a scratch copy and measured (section 9). All of this ran in scratch copies. The repo was only read.

House constraints, kept throughout: zero new dependencies, no paid calls, never touch or simulate into the live season, never start a server against the repo's `data/`, `data/.writer.lock` is left as it is, deterministic outputs, tests for every item, one `docs/<FEATURE>-<version>.md` per release, explicit `git add` paths, no amended commits, nothing is pushed.

---

## 0. In one screen

**The problem.** Release 2.5.0 measured that the side attacking down the pitch has an advantage: 0.45 goals of first-slot goal difference between the two ends (0.22 to 0.67), about 0.2 goals a match. A web match never changes ends and a coin decides which club attacks down, so the advantage goes to a random club in every match.

**The cause.** One rule carries almost all of it: at a throw-in the engine places the players at fixed offsets along the pitch, the same for both teams, so the layout that is behind the ball for one team is ahead of it for the other. Three smaller rules are one-sided in the same way, and so is ordinary floating-point rounding, because `600 - y` is not exact for a fractional `y`.

**The fix.** Every rule along the pitch becomes its own mirror image. No new switch, flag or mirror mode goes into the engine: the same code runs for both ends and has no way to tell them apart. It is about 85 lines added and 60 removed in five engine files and two adapter files.

**The test.** A mirrored replay. Two matches are played from one seed, one on a reflected pitch with its dice counted from the other end, and compared after every step. They must be exact mirror images: every stored position equal with zero tolerance. A short form runs in `npm test`. A long form runs at release.

**Measured on a scratch build of this design** (section 9). 120 of 120 complete matches and 94 of 94 matches through the match adapter are exact mirror images, and 400,000 constructed situations show no difference. The independent measurement no longer finds an end effect: 0.13 goals (-0.04 to 0.30) over 4,000 matches, against 0.39 (0.23 to 0.55) before.

**What it costs.** Every seeded match plays out differently, so the engine version goes from 2.3.1 to 2.3.2 and the app to 2.5.1. No physics match has been saved in the live league, so nothing has to be re-simulated. Shots rise by about 1%. No figure promised by an earlier release moves out of its band.

**What it does not cover.** The two team slots are still processed in a fixed order. That is a separate, smaller question, measured at 0.06 goals (-0.02 to 0.14). It is reported and not changed here. The claim is for the league's 600-long pitch.

---

## 1. What is wrong today

The pitch is 400 wide (x) and 600 long (y). The first team slot (`kickOffTeam`) attacks down toward y = 600 with its keeper at y = 0. No production code calls `engine.startSecondHalf`, so a web match keeps its ends until one side has five goals. `lib/engine-match.js` flips a seeded coin (`homeFirst`) for which club takes the first slot.

Measured end effect, as the factorial in `scripts/calibrate-kickoff.js` defines it (first-slot goal difference with normal ends minus with mirrored ends, seed-clustered 95% interval):

| Block | Seeds | Matches | Direction effect |
|---|---|---|---|
| 2.5.0 release, 97000 to 97559 | 560 | 2,240 | 0.45 (0.22 to 0.67) |
| Exploration, 99500 to 99999 | 500 | 2,000 | 0.33 (0.10 to 0.56) |
| Both pooled | 1,060 | 4,240 | 0.39 (0.23 to 0.55) |

The rules that treat the ends differently, all in `engine/lib` unless a path says otherwise:

1. **Throw-in layout** (`setPositions.js`, the four `*ThrowInPlayerPosition` helpers). The attacking side's two near players stand at `place + 10` and `place - 10`, the defending side's at `place + 5` and `place - 15`, whichever way each team plays. On-target shots from beside a touchline score 25.9% of the time for the side attacking down and 2.6% for the other. Making the offsets follow the direction of attack moved the direction effect from 0.33 to 0.02 (-0.22 to 0.25) on the exploration block. This is the root cause.
2. **Throw-in limit** (`setPositions.js`, the four `set*ThrowIn` functions). The throw-in spot is kept inside 30 to 591, so it can be 30 from one goal line and 9 from the other.
3. **Attacking third** (`ballMovement.js:272`). `0.33 * 600` is 198 and `0.66 * 600` is 396, so the third is 198 deep at the top and 204 deep at the bottom.
4. **Rounding** (`common.getBallTrajectory` and four target sites). `Math.round` sends an exact half toward +y, which is forward for one team and backward for the other.
5. **Draws on fractional ranges** (`common.getRandomNumber`). With a range that is not a whole number the draw starts at the low bound and can overshoot the high bound by up to 1, again toward +y.
6. **Floating-point noise.** A keeper stands on a fractional y. `600 - y` is then not exact, so a comparison that is an exact tie from one end can fall just to one side from the other. Found in play: the marking radius (`ballMovement.getPlayersInDistance`), the keeper's reach (`goalkeeper.trySave`), two closest-player sums and the intercept sum. Each is rare and none is a bias, but each makes one end play a different match from the other.
7. **Recording, not play.** `lib/engine-match.js` rounds recorded positions half toward +y, and `lib/telemetry.js` counts a player standing exactly on a heat-map row line in the row toward y = 600.

## 2. The claim, stated exactly

> On the league's pitch, reflecting the pitch changes nothing. A match replayed on a reflected pitch, with each draw along the pitch counted from the other end, is the exact mirror image of the original at every step. So both ends of the pitch give the same chances.

Three points about what this does and does not say.

- **It is exact, not statistical.** Stored positions are compared with zero tolerance. Counting a draw from the other end (`max - k` in place of `min + k`) is a one-to-one relabelling that keeps every probability, so two matches that mirror each other under it have the same distribution of play.
- **It is about ends, not slots.** In a web match the first slot is also the side attacking down. The mirrored replay keeps the slots where they are, so it cannot see a rule keyed on the slot, and four exist: movement order alternates by iteration parity starting with the first slot (`engine.js:66-68`), an exact closest-player tie goes to the first slot on odd iterations (`ballMovement.js:363`), `checkOffside` handles the first slot first, and `switchSide` resets fitness for the second slot's starters only. Their sum is bounded by the factorial's slot effect and is out of scope (section 3).
- **It is for a pitch 600 long.** That is the only length the league uses and the only one tested. Two things are known to break at other lengths and are left alone: `roundY` (section 6.2) is a mirror only on an even length, and the penalty row at `pitchHeight / 6` (`setPositions.js:391`, `410`) leaves the grid of section 6.3 unless the length divides by 3. The release document words the claim for 600.

## 3. Goals, non-goals, anti-goals

**Goals**

- G1. The engine's rules are mirror images along the pitch, with no new mirror switch in the product.
- G2. A permanent test proves G1 and fails when any one rule is made one-sided again (section 7.3 lists the 27 one-line breaks it must catch).
- G3. The test also covers the match adapter: substitutions, the coin, home advantage, momentum, the clock, the 4-4 extension and playoff overtime, and what the adapter records.
- G4. The existing measurement (`calibrate-kickoff.js`) stays as an independent second check.
- G5. `npm test` stays inside its 45 second budget.

**Non-goals**

- Left-right symmetry (x).
- Slot effects, as described in section 2.
- Pitch lengths other than 600.
- Calling `startSecondHalf`, or changing ends at all.
- The exhibition path in `simulate.js --exhibition`, where team 1 always takes the first slot.
- Removing dead engine code. Section 12 lists what was seen and left.
- Any realism tuning. The shot-quality work comes after this and fits on the new engine version.

**Anti-goals: these would make it a failure even if the numbers looked right**

- A new mirror switch, global, environment variable or "which world am I" argument anywhere under `engine/`, `lib/` or `simulate.js`. The existing calibration input `mirrorPitch` and `engine/lib/mirror.js` stay exactly as they are; the test and the measurement use them.
- Cancelling the bias instead of removing it, for example by choosing ends at random.
- A test that passes on a build with a one-sided rule.
- A claim in the release document that is stronger than what was tested.

## 4. Constraints

- The house constraints at the top.
- Seeded outcomes and the engine version move together: `tests/engine-golden.test.js` fails if seeds 95000 to 95002 change without a version change, and refuses to regenerate its fixture twice under one version. Section 8.1 orders the work around that.
- The working tree has mixed line endings. Every file this design edits is LF and stays LF. `simulate.js`, which break 20 of section 7.3 edits in a scratch copy, is CRLF. Check with node, not grep: Git Bash's grep hides the carriage returns.
- The engine files are legacy code in two styles. Edits follow the style of the file they are in.
- Seed blocks. A block used to measure something is not used to measure it again.

| Block | Use |
|---|---|
| 95000 to 96023 | spent before 2.5.0; `calibrate-kickoff.js` refuses it |
| 97000 to 97559 | the 2.5.0 release factorial |
| 99000 to 99479 | the 2.5.0 fitness run |
| 99500 to 99999 | the design of this change; may be pinned in exact tests, not used to measure the result |
| 98000 to 98499 | a second exploration block for this design (section 9) |
| 100000 to 101999 | reserved: the release factorial, 560 seeds first (section 8.2) |
| 102000 to 102047 | reserved: `calibrate:physics` at release |
| 102100 to 102499 | reserved: the release replays of section 7.4 |

## 5. Approaches

**A. Make each rule its own mirror image, and prove it with a mirrored replay. Picked.** The engine gets no notion of which end is which. Draws along the pitch go through one named function so a test can count them from the other end. What it trades: the proof needs the relabelled dice, which takes a paragraph to explain, and two tiny distributions change at both ends (sections 6.2 and 9).

**B. Orient every draw by the acting team's direction of attack**, so that the same dice give the mirror match and no relabelling is needed. Rejected. About thirty call sites would each need a direction passed in. Worse, a draw oriented by the wrong team, for example always by the first slot, passes every mirror test while only moving the advantage from "the end" to "the slot", which in production is the same club. It also makes the measurement in G4 exactly zero by construction, so it stops being an independent check.

**C. Cancel it**: let a coin choose the ends, or reflect the frame at random. Rejected. Averaged over many matches nobody is favoured, but in each match one side still is, and the faulty throw-in stays in half of all throw-ins. It hides the defect the owner asked to have removed.

**D. A statistical test only**: run the factorial and require "balanced". Rejected as the test. Two thousand matches take half an hour and bound the effect to about plus or minus 0.24 goals. It cannot show zero, cannot say which rule broke, and reads wrong by chance about one run in fifteen (section 8.2). It stays as the second check (G4).

**Inside A, how to deal with floating-point noise.** The first throwaway build rounded noise away at each site found and compared within a tolerance of 0.0001. It held 440 of 440 fresh matches, then one real-squad match through the adapter (seed 99566) played a different match from each end because of a tie nobody had listed, and two more unlisted sites turned up. That is a search without an end. The design therefore makes the reflection exact instead (section 6.3): three small changes replace the per-site patches, and the comparison uses zero tolerance. A pinned test seed can then never start failing because of noise.

---

## 6. The design

File paths are relative to the repo. Line numbers are HEAD `515d0ed`.

### 6.1 The one-sided rules

**R1. Throw-in layout follows the direction of attack.** In `engine/lib/setPositions.js`, each of the four helpers takes a sign from the team's own keeper and applies it to the y offsets:

```js
// attack helpers
const k = (attack.players[0].originPOS[1] > pitchHeight / 2) ? 1 : -1
attack.players[3].currentPOS = [10, Math.min(pitchHeight, Math.max(0, place + 10 * k))]
attack.players[5].currentPOS = [10, Math.min(pitchHeight, Math.max(0, place - 10 * k))]
// defence helpers
const k = (defence.players[0].originPOS[1] > pitchHeight / 2) ? -1 : 1
defence.players[4].currentPOS = [30, Math.min(pitchHeight, Math.max(0, place + 5 * k))]
defence.players[5].currentPOS = [25, Math.min(pitchHeight, Math.max(0, place - 15 * k))]
```

The x values shown are the left-touchline ones; each helper keeps its own. With these signs both teams get the layout that the side attacking up has today. That is my call (section 11): it is the layout without the 25.9% touchline shot, and with it goals a match did not move.

**R2. Throw-in limit is the same from both goal lines.** In the four `set*ThrowIn` functions the second clamp becomes `place = (place > pitchHeight - 30) ? (pitchHeight - 30) : place`, so the spot stays inside 30 to 570.

**R3. Attacking third is the same depth at both ends.** `ballMovement.js:272` becomes `aTop ? positionY < pitchHeight * 0.33 : positionY > pitchHeight - pitchHeight * 0.33`.

### 6.2 Rounding and draws along the pitch

**R4. `common.roundY(value)`.** New, in `engine/lib/common.js`, exported:

```js
// Rounds a y coordinate alike from both ends: noise under 1e-6 is dropped and exact halves go to the even
// integer, so roundY(H - y) === H - roundY(y) on a pitch of even length H. The + 0 turns -0 into 0.
function roundY(value) {
  const snapped = Math.round(value * 1e6) / 1e6
  const rounded = Math.round(snapped)
  return (rounded - snapped === 0.5 && rounded % 2 !== 0 ? rounded - 1 : rounded) + 0
}
```

It replaces `common.round(y, 0)` for the y coordinate at five places: `getBallTrajectory` (`common.js:49`), the through-ball, pass and cross targets (`ballMovement.js:287`, `615`, `704`) and the intercept points (`playerMovement.js:311`). The x and z coordinates keep `common.round`. `setTargetPlyPos` (`ballMovement.js:634`) has no caller and is not touched.

The property has one stated exception: a value within 5e-7 of a half sits on the snap's own tie and is not covered. Play cannot produce one (0 violations in 618,832 probes outside that band; the band needs a y with six exact decimals next to a half).

**R5. `common.getRandomNumberY(min, max)`.** New, exported:

```js
// A draw along the pitch length, on whole-number bounds: both ends then draw from the same number of
// values, and the draw counted from the other bound (max - k for min + k) is its mirror image.
function getRandomNumberY(min, max) {
  return getRandomNumber(roundY(min), roundY(max))
}
```

Every draw whose result is a y value, a y offset or an index into a table of y moves goes through it, always as `common.getRandomNumberY(...)` (inside `common.js`: `module.exports.getRandomNumberY(...)`), so a test can replace it. The sites:

| File | Function | What is drawn |
|---|---|---|
| `ballMovement.js` | `newKickedPosition` | the y offset of a kick (bounds are fractions of kick power) |
| `ballMovement.js` | `throughBall`, `ballPassed`, `ballCrossed` | the y spread of the target (fractional bounds) |
| `ballMovement.js` | `ballCrossed` | the two `targetY` zone draws (0 to 120, 480 to 600) |
| `ballMovement.js` | `setDeflectionDirectionPos` | east and west: written as an offset, `defPosition[1] + common.getRandomNumberY(-3, 3)`; `wait`: the y offset |
| `common.js` | `getRandomTopPenaltyPosition`, `getRandomBottomPenaltyPosition` | the y of the spot |
| `playerMovement.js` | `getRunMovement`, `getSprintMovement` | every y move and every index into `movementRun` or `movementSprint` that sets `move[1]`, including the six single-valued ones such as `getRandomNumber(2, 2)` (lines 328, 329, 330, 337, 359, 366) |

Draws that set x, pick a direction name from the two index-aligned direction lists, or roll a skill stay on `getRandomNumber`.

Two things follow from the whole-number bounds, and both are intended.

- On whole-number bounds, which is 98% of these draws, the result is exactly what `getRandomNumber` gives today for the same dice.
- On fractional bounds the range is rounded first. For a spread of 16.7 the target offset is one of the 35 whole numbers from -17 to 17. Today it is one of 35 values from -16.7 to 17.3, each then rounded, which gives the same 35 whole numbers. For 16.4 it is -16 to 16 where today it is -16 to 17. The first throwaway build drew fractional values centred on the range instead, and more than half of all pass targets then landed on even y only. Rounding the bounds avoids that.

The east and west deflection is written as an offset because a range built from an absolute fractional y can come out as 5.999999999999999 at one end and 6 at the other.

### 6.3 Exact reflection

The principle, which is also the rule for any later engine change:

> A y that the engine stores is a whole number or a multiple of 2^-20. A calculation along the pitch uses differences between stored values, or a depth from the acting team's own goal line. It never mixes an absolute y with a fraction.

On that grid `600 - y` is exact, and so is every sum and difference, so a calculation done from differences gives the same number from both ends.

**R6. The keeper moves in his own frame.** In `engine/lib/goalkeeper.js`, `movement` computes the ball's depth and the keeper's depth from the keeper's own goal line, does all the arithmetic on those, snaps the new depth to the grid and only then turns it back into a y move:

```js
const own=v=>top?v:height-v,grid=v=>Math.round(v*1048576)/1048576;
const ballD=own(ball.position[1]),curD=own(keeper.currentPOS[1]);
const targetD=Math.min(depth-2,8+Math.max(0,ballD)*0.025);
// the goal-threat intercept uses dD=own(last[1])-ballD and t=dD?(targetD-ballD)/dD:-1
const moveD=grid(curD+clamp(targetD-curD,-step,step))-curD;
return [clamp(targetX-keeper.currentPOS[0],-step,step),top?moveD:-moveD];
```

`targetX`, `step` and the fitness line are unchanged. This is the only place a fractional y is created, so it is the only place the grid is applied. Other players can inherit the keeper's fraction: a free kick given where a keeper held the ball lines players up relative to his y (`restarts.js`, `freeKick`). They stay on the grid, because sums and differences of grid values are on the grid, so tests must not assume that outfield players stand on whole numbers.

**R7. The keeper's reach is measured from himself.** In `goalkeeper.trySave`, the y term of the reach test becomes `((from[1]-y)+t*dy)/reachY` in place of `(point[1]-y)/reachY`. `point` is still computed for the height test. Without R7 the save chance differs between the ends in its fifteenth digit whenever a shot passes the keeper inside one step (107,000 of 141,601 constructed cases; 0 with R7).

**R8. The shot-reach test is one expression.** In `ballMovement.shotMade`:

```js
const toGoalLine = (player.originPOS[1] > pitchHeight / 2) ? PlyPos[1] : pitchHeight - PlyPos[1]
let shotReachGoal = !((toGoalLine - shotPower) > 0)
```

Nothing else is needed for noise, and nothing else is added. `completeMovement` gets no snap. The two closest-player sums, the intercept sum and the marking test are sums and comparisons of differences, which are exact on the grid, so they get no rounding of their own. The first throwaway build had both; they are not part of this design.

One number still carries noise: a player's target position (`intentPOS`) is computed as a base plus a fraction and differs between the two worlds by up to 1.2e-13. Its only use is the sign of target minus position. No sign differed in 65 million such tests, and the test in section 7 compares it within 1e-9. It is left alone (section 12).

### 6.4 What the adapter records

**R9. Recorded tenths.** In `lib/engine-match.js`, `point()` rounds y with the engine's rule: `[Math.round(xy[0] * 10) / 10, roundY(xy[1] * 10) / 10]`, with `roundY` required from `../engine/lib/common`. Goal traces and timeline positions then mirror exactly.

**R10. Heat-map rows.** In `lib/telemetry.js`, a player standing exactly on the line between two rows counts in the row on his own goal's side:

```js
const ownGoalTop = (side === 0) === homeAttacksDown
const v = y * 12 / pitch.pitchHeight
const row = Math.max(0, Math.min(11, ownGoalTop ? Math.ceil(v) - 1 : Math.floor(v)))
```

Kick-off and formation positions sit on those lines, so today 2.8% of samples land a row apart at the two ends.

### 6.5 One small guard

**R11. Probability rolls go through one helper.** `common.chance(p)` returns `Math.random() < p`. The three rolls in `ballMovement.checkForHandball` and the save roll in `goalkeeper.trySave` (`if(!common.chance(saveChance(...)))return false`) use it. Play is unchanged: one `Math.random` call each, with the same outcome for the same dice. The reason is the test: after this, `engine/lib` and `engine/engine.js` call `Math.random` only inside `common.js`, and the test can compare the odds of every roll between the two worlds.

---

## 7. The permanent test

### 7.1 The mirrored replay

`scripts/mirror-lockstep.js` already steps two engines from one seed. It is reworked so that a pair that holds proves something, and it exports what the tests need.

- **Two worlds.** Both are started from the same seed and squads. World B is reflected once by `engine/lib/mirror.js` after `engine.initiateGame`. Through the adapter, world B is the same input with `mirrorPitch: true`. Each world has its own `mulberry32(seed)` stream, installed as `Math.random` while that world runs.
- **The relabelled draw is computed by the harness.** While world B runs, `common.getRandomNumberY` is replaced by the harness's own function: `a = roundY(min)`, `b = roundY(max)`, return `b - Math.floor(Math.random() * (b - a + 1))`. It throws if `a` or `b` is not a whole number or `b < a`. It must not call the engine's function and reflect the result: a harness that does that passes a one-sided draw (the first throwaway build did, and it held 20 of 20 matches with the old draw put back).
- **What is asked of the dice is compared, not only what they gave.** In both worlds the harness records, for each step, the `(min, max)` of every `common.getRandomNumber` call, the number of values `b - a + 1` of every `common.getRandomNumberY` call and the `p` of every `common.chance` call, in order. The two lists must be equal, exactly. A rule that gives one end different odds is then caught the first time it is evaluated, whatever the dice do.
- **The whole state is compared after every step**, with world B reflected on the fly. For every position the engine stores (`currentPOS`, `originPOS`, `ball.position`, every point of `ball.ballOverIterations`, and `ballIntended`): x equal and `yA === H - yB`, zero tolerance. `intentPOS`: within 1e-9. `ball.direction`: north and south exchanged. `half` and `iterationLog` are skipped, since log lines quote positions. Everything else, at any depth, is equal exactly: scores, statistics, fitness, flags, actions, possession, last touch.
- **Call counts.** The number of `Math.random` calls in the two worlds must be equal after every step.
- **Grid.** Every stored y in world A must be a multiple of 2^-20. This is what turns a future stray fraction into a loud failure instead of a rare tie.
- **Squads.** Equal 70-rated squads, real fixture squads, and varied squads (the equal shells with every skill drawn from 1 to 99, heights 160 to 204 and, on odd seeds, fitness 25 to 100, all from the seed). Equal squads cannot reach rules gated on an attribute: their marking radius is a whole number and they have one speed class.
- **A failure is one line**: the seed, the step and the path of the first differing value, for example `seed 99506: step 402, kickOffTeam.players[4].currentPOS[1]: 351 against 341`. Do not pass two whole match objects to `assert.deepEqual`: on a real difference it ran out of memory after 200 seconds.
- **Through the adapter** the relabelled draw stays in place for the whole awaited match, and the step-by-step comparison is done by wrapping `engine.playIteration` from the test. A synchronous `try`/`finally` around the call removes the draw after the first step.

### 7.2 In `npm test`: three new files and one changed

Each new file runs in its own process, so together they add about nothing to the wall time (measured on a candidate: 25 to 27 s for 175 tests against 27 s for the 155 on the same loaded machine).

**`tests/end-symmetry.test.js`: the rules, one by one, with no match (about 5 s).** Each check runs a rule on a state and on its reflection and requires mirror images. Required checks:

1. `roundY`: the mirror property on a 600 pitch and halves to even, no `-0`.
2. `getRandomNumberY`: for the dice value swept across 0 to 1, equal to `roundY(min) + floor(u * n)`, one `Math.random` call, and equal to `getRandomNumber` on whole-number bounds.
3. Ball trajectories.
4. Throw-in layouts along both touchlines, for both slots, for every `place` from 0 to 600.
5. End-line exits: corners, goal kicks and goals.
6. Free kicks and penalties, with the dice value swept so that both outcomes of every roll occur.
7. The kicking functions (shot, pass, through ball, cross, penalty) from scattered states.
8. The attacking third, for every y.
9. Run and sprint moves at speeds 30, 50, 70 and 90.
10. Intercept steps and ball reach.
11. The keeper: `movement` gives mirrored moves and leaves him on the grid. `trySave` reaches the same decision and passes the same `p` to `common.chance` from both ends, for keepers of varied agility and saving, on flight segments that pass the keeper inside one step (a segment from above his depth to below it), which is where an absolute y would meet a fraction.
12. `shotMade` decides alike from both ends, on scattered shooters and on the known tie: a header with `head_game` 25, strength 16 or 64 and the power roll at 95, taken exactly 57 or 114 from the goal line. The power is then 56.99999999999999 or 113.99999999999999, and today the side attacking down reaches the goal line and the side attacking up does not.
13. A text scan: no file under `engine/lib` other than `common.js`, and not `engine/engine.js`, contains `Math.random`, and none destructures `getRandomNumber`, `getRandomNumberY` or `chance` out of `common`.

Checks that enumerate must assert that they were not empty: that corners, goal kicks, goals and at least 20 penalties occurred, and both outcomes of each roll.

**`tests/end-symmetry-lockstep.test.js`: mirrored replays of the raw engine (about 9 s).**

- From the kick-off: two equal-squad seeds, 1,000 and 3,000 steps, and one real-squad pair, 3,000 steps.
- Thirty restarts: a penalty, six throw-ins, four end-line exits and four free kicks for each slot. Each world builds its restart with the engine's own rule after the reflection, then plays 100 steps. Reflecting a finished restart would hide a one-sided setter.
- 150 scattered states, 60 steps each, with players at mixed speeds and some of them, outfield players included, on fractions of the grid.

**`tests/end-symmetry-adapter.test.js`: complete matches through `runEngineMatch` (about 10 s).** Two matches, each played plain and mirrored and compared after every step and again on the finished result: one with real squads, the coin, home advantage and momentum; one with equal squads. Each must contain a substitution. The finished results must be mirror images in every field: score, goal events, timeline with positions, goal traces, substitutions, statistics, fitness, heat maps turned over, territory within 1e-9, and `homeAttacksDown` flipped.

**`tests/mirror-lockstep.test.js`, changed.** Its mirrored case today passes whether the pair diverges or not. It becomes an assertion that the pair holds.

**Pinned seeds.** Seeds come from 99500 to 99999. For the kick-off replays choose seeds whose runs reach a throw-in, a goal kick and a through ball inside their step count, and for the adapter the shortest complete matches that contain a substitution. Every pinned seed carries a guard that fails with "pick another seed" if it stops showing the feature it was chosen for, because after any engine change the same seed plays a different match.

### 7.3 The test of the test

Before the engine commit of section 8.1 is made, each of these one-line breaks is applied to the finished engine in a scratch copy, one at a time, and `npm test` must fail on every one. The table of which check caught which break goes in the release document. This is done once, at build time; the breaks are not kept as a script (my call, section 11).

| # | Break |
|---|---|
| 1 | throw-in offsets fixed again (`k = 1` for both teams) |
| 2 | throw-in limit back to its old form |
| 3 | attacking third back to `0.66` |
| 4 | trajectory y back to `common.round` |
| 5, 6, 7 | one target back to `common.round`: the pass, the through ball, the intercept points |
| 8 | one run-movement y draw back to `getRandomNumber` |
| 9 | `getRandomNumberY` without `roundY` on its bounds |
| 10 | the keeper's `grid()` removed |
| 11 | the keeper's reach back to `point[1] - y` |
| 12 | the shot-reach test back to its two forms |
| 13 | a goal kick at the high-y end taken 1 unit further out |
| 14 | a bottom corner's short option 1 unit off |
| 15 | a player reaches the ball 1 unit further on its +y side |
| 16 | a moving ball is intercepted 1 unit further toward +y |
| 17 | the penalty spot at the high-y end 1 unit further from goal |
| 18 | a penalty toward the high-y end struck 1 unit longer |
| 19 | a ball carrier with speed over 80 attacking down sprints 1 unit further |
| 20 | a substitute comes on 1 unit toward +y (`simulate.js`, `initSubEngineFields`) |
| 21 | the keeper at the high-y end saves 5 points more often |
| 22 | the same with 1 point |
| 23 | a foul in the box is a penalty 1 time in 4 for the side attacking down and 1 in 5 for the other |
| 24 | the shooting roll is 0 to 36 for the side attacking down and 0 to 40 for the other |
| 25 | the keeper at one end reaches half a unit further |
| 26, 27 | recorded tenths back to `Math.round`; heat-map rows back to `Math.floor` |

Breaks 9 to 12 are the guards for whole-number bounds and for noise. Tried on the scratch build: break 9 parts a replay within 205 steps on 6 of 6 seeds, and break 10 fails the grid check at step 1 on 6 of 6. Break 11 does not show in complete matches (6 of 6 held), because a shot rarely passes the keeper inside one step; rule check 11 catches it by construction. Break 12 needs the tie case in rule check 12. Breaks 21 to 24 are odds, not geometry: they are caught by comparing what is asked of the dice.

### 7.4 At release, outside `npm test`

`scripts/mirror-lockstep.js` run from the command line on complete matches, seeds 102100 to 102499: 120 with equal squads, 120 with real squads, 120 with varied squads, and 40 pairs through the adapter that between them include a clock ending, a 4-4 extension, a playoff overtime, the second-slot opening kick-off and `homeFirst: false`. All must hold. Its job is rare events in natural play: a match has about eleven save rolls and one corner in six matches. About 25 minutes on three processes. A replay is an exact check, so it does not use up a block for measurement; it has its own block anyway.

---

## 8. Release

### 8.1 Order of work

The golden test decides the shape: no commit that changes play can be green unless it also carries the new version and fixture, and the fixture cannot be cut twice under one version.

1. **Commit 1, no change in play.** `roundY`, `getRandomNumberY` and `chance` are added to `common.js`, and R11's four call sites use `chance`. Rule checks 1, 2 and 13 land with them. Seeded outcomes do not change, so the golden test stays green.
2. **Commit 2, the harness.** `scripts/mirror-lockstep.js` as section 7.1 specifies. The mirrored case in `tests/mirror-lockstep.test.js` stays as it is for now, because the engine at this commit does not hold.
3. **Commit 3, the engine becomes 2.3.2.** R1 to R10, `ENGINE_VERSION = '2.3.2'` in `lib/engine-match.js`, `package.json` 2.5.1, the regenerated `tests/fixtures/engine-golden.json`, the rest of the rule checks, the two other new test files, and the asserting mirrored case. It is one commit on purpose. Before it is made, with the changes in the working tree and in this order: `npm test` green apart from the golden test, the 27 breaks of 7.3, the release replay of 7.4. Only then is the fixture regenerated with `LFA_UPDATE_GOLDEN=1` and the commit made, so the fixture is cut once.
4. **Commit 4, the release.** The measurement output and the documents of 8.3.

If a one-sided site is found after commit 3, the fix is engine 2.3.3 with its own fixture. 2.3.2 is not re-cut.

### 8.2 Validation

On the build of commit 3:

1. `npm test` green inside 45 s, `npm run lint` clean, `npm run verify:engine` passes, `node build-site.js` leaves `site/` unchanged.
2. The release replay of 7.4 holds on every pair (already run before commit 3; its result is what the release document reports).
3. `node scripts/calibrate-kickoff.js . docs/end-symmetry-2.5.1-kickoff.json 560 100000`. Every match must complete with a legal final. Then, by the verdict of `lib/kickoff-design.js`:
   - **"balanced"**: done.
   - **"more-seeds"**: the 2.5.0 rule. Rerun one contiguous block from 100000 with `count = min(2000, ceil(seeds * (h / 0.24)^2))`, where `h` is the largest half-width, once, and judge that.
   - **"review" or "slot-outside-margin"**: rerun one contiguous block from 100000 with 1,120 seeds, once, and judge that.
   - If the second run is still not "balanced", stop and report. The proof and the measurement then disagree and one of them is wrong. The release does not go out on the proof alone.
4. `node scripts/calibrate-physics.js . <scratch file> 48 102000`, to restate the keeper-benefit figure on the new engine version in the release document.

A symmetric engine will read "review" by chance. With 560 seeds the direction interval is about plus or minus 0.23 wide, so it leaves the 0.5 margin when the estimate passes 0.27, which a true zero does about one run in fifty; the opening kick-off effect, which nobody has shown to be zero, adds a few in a hundred more. Roughly one run in fifteen needs the second block. The design's own exploration met exactly this (section 9).

### 8.3 Documents

`docs/END-SYMMETRY-2.5.1.md` is the release document: the claim as worded in section 2, the measured figures, the table from 7.3, the seed blocks used, what is not covered. `docs/PHYSICS-2.5.md` gets one dated line under its direction verdict pointing to it, in the way it marks the 2.3 figures as superseded. `README.md` gets one line for version 2.5.1. The bullet on asymmetric routines in `docs/OVERHAUL-STATUS.md` gets a dated note.

**What the owner will see.** Nothing changes on screen. Heat maps can move by one row for players standing exactly on a row line. Matches played after the upgrade differ from what the old engine would have produced for the same seed. Matches already saved are not touched: the live season has no saved physics match.

**Later releases move down one number**: shot quality becomes 2.5.2, narrative 2.5.3, accessibility 2.5.4.

---

## 9. Evidence

All in scratch copies, on seeds 99500 to 99999 and, for the measurement, a second block 98000 to 98499. "Final build" is this design as written, built in a scratch copy on 2026-12-16. The existing 155 tests pass on it once the golden fixture is regenerated.

**Mirrored replays of the final build**, as section 7.1 specifies: relabelled draw computed by the harness, draw arguments compared, stored positions at zero tolerance, `intentPOS` within 1e-9, everything else exact, every stored y on the grid:

| Run | Result |
|---|---|
| Complete matches, equal squads, 99500 to 99539 | 40 of 40 hold, 1,812,538 steps |
| Complete matches, real squads, 99700 to 99739 | 40 of 40 hold, 2,179,313 steps |
| Complete matches, varied squads, 99600 to 99639 | 40 of 40 hold, 2,148,650 steps (3 stopped at the 150,000 cap) |
| Through the adapter, six configurations | 94 of 94 hold, 4,108,552 steps, every recorded coordinate and heat-map cell exact |
| One-step probe from constructed states | 0 differences in 400,000 states and 1,600,000 steps: 200,000 from whole-number positions and 200,000 with fractions on the grid. The first throwaway build had 54. |

The adapter configurations: equal squads; `homeFirst: false`; real squads with the coin, home advantage and momentum; forced substitutions; the second-slot opening kick-off; playoff with clock endings and overtime. Seed 99566, the match that parted on the first throwaway build, holds.

**The end effect** (`calibrate-kickoff.js`, seed-clustered 95% intervals, 2,000 matches per row unless stated):

| Build, block | Direction | Slot | Opening kick-off | Verdict |
|---|---|---|---|---|
| HEAD, 99500 to 99999 | 0.33 (0.10 to 0.56) | 0.09 (-0.03 to 0.21) | 0.04 (-0.21 to 0.29) | more-seeds |
| Throw-in layout and limit only, 99500 to 99999 | 0.02 (-0.22 to 0.25) | | | |
| First throwaway build, 99500 to 99999 | -0.10 (-0.33 to 0.13) | 0.04 (-0.08 to 0.15) | -0.09 (-0.33 to 0.16) | balanced |
| Final build, 99500 to 99999 | 0.22 (-0.02 to 0.46) | 0.07 (-0.05 to 0.19) | 0.03 (-0.21 to 0.27) | balanced |
| Final build, 98000 to 98499 | 0.04 (-0.20 to 0.28) | 0.05 (-0.07 to 0.16) | 0.27 (0.04 to 0.50) | balanced |
| Final build, both blocks, 4,000 matches | 0.13 (-0.04 to 0.30) | 0.06 (-0.02 to 0.14) | 0.15 (-0.02 to 0.31) | balanced |

How to read these. The replay is the proof. This measurement is a second instrument with an error bar of about a quarter of a goal per block, and it was read with that in mind.

- The first block read 0.22. A build one line away from the final one read 0.26 (0.02 to 0.50) on the same seeds, a verdict of "review" by 0.001. That build also snapped positions in `completeMovement`, which changes about one match in twelve.
- An exactly mirrored engine cannot have an end effect, so that reading had to be chance. Inside that run the first half of the seeds gave 0.51 and the second half 0.01.
- A second block on seeds nothing had touched gave 0.04.
- Pooled, the final build reads 0.13 (-0.04 to 0.30), against 0.39 (0.23 to 0.55) for HEAD on its two blocks.

Two things follow for the release. Section 8.2 prescribes a second block on a "review" verdict before anyone is asked to look. And the measurement could not have been the test: on its own it would still allow a remainder of 0.3 goals.

**What else moves** (first throwaway build against HEAD, 500 seeds; the final build differs from it only in fractional-range draws and noise handling). The side attacking up scores more, 3.76 to 3.90 goals a match; the side attacking down 3.93 to 3.85. Shots per 10,000 steps rise from 43.76 to 44.13 (+0.37, 0.10 to 0.65), and the rise comes from the throw-in change. Match length, the score distribution, the 5-5 share, saves, tackles, fouls, passes and penalties do not move by more than noise. Against the 2.5 rule the slot and opening kick-off effects stay inside their bands. The keeper-benefit figure of 2.3 was 0.27 (-0.04 to 0.58) on HEAD and 0.49 (0.13 to 0.85) on that build over 48 seeds. On the final build all 4,000 matches completed with legal finals, at 7.73 goals a match against 7.69 on HEAD. Of the per-slot counters, saves left the 5% band on the first block (6.6%) and penalties on the second (10.5%), each on one block only; both are small counts, about 1.5 saves and 0.05 penalties a team a match.

**The tests.** A candidate version of the three test files (20 tests) caught all 20 geometry and guard breaks then tried. An independent attempt then found that it passed three odds breaks (22, 23 and 24 in the table). Comparing what is asked of the dice caught 23 and 24 within 175 steps on 3 of 3 seeds. Break 22 needs R11 and the keeper checks, which is why both are in this design.

**Earlier builds, for the record.** The first throwaway build (noise rounded away per site, tolerance 0.0001) held 440 of 440 fresh complete matches under an independent harness and 199 of 200 through the adapter. With exact reflection added it held 180 of 180 at zero tolerance. The final build differs from that one in four ways: the draw of R5, the reach of R7, the helper of R11, and no snap in `completeMovement`.

---

## 10. Left to the builder

- How the harness code is split between `scripts/mirror-lockstep.js` and a helper under `tests/`, and its option names.
- The exact pinned seeds, chosen by the rule in 7.2.
- The internals of each rule check, as long as the thirteen required checks exist, enumerate what they say they enumerate and assert that they were not empty.
- Comment wording, and formatting to match each file.
- Any further site the zero-tolerance replay exposes during the build. It is fixed by the principle in 6.3 and reported in the release document. If a site cannot be fixed that way, stop and report.

## 11. Calls I made

The owner decided the scope. These are mine; change any of them before implementation.

1. **Both teams get the throw-in layout of the side attacking up.** The other layout is the one behind the 25.9% touchline shot.
2. **Exact reflection instead of rounding noise away site by site.** Three small changes and zero tolerance, in place of an open list of patches and a tolerance.
3. **Draws along the pitch use whole-number bounds.** It changes a spread by at most one unit at both ends and keeps pass targets off an even-only lattice.
4. **The adapter's two recording differences are fixed too**, so recorded data mirrors as well as play. The alternative was to leave them and exclude recorded coordinates from the claim.
5. **The claim is for the 600 pitch only.** Other lengths are untested and two things are known to break there.
6. **One engine commit**, with the long replay run before it, because the golden test allows no smaller green step.
7. **The one-line breaks are applied once, at build time**, and recorded in the release document, not kept as a mutation script. They are tied to line contents that will drift.
8. **What happens on each measurement verdict** (section 8.2), including one second block before anyone is asked to look.
9. **Slot effects stay out of scope** and are reported as a bound.
10. **Versions**: engine 2.3.2, app 2.5.1, and the later releases move down one number.
11. **Dead and unreachable engine code is left alone**, and `calibrate-kickoff.js` keeps its present list of refused seeds; the blocks are tracked in the table of section 4 instead.

## 12. Seen and left alone

None of these can be reached by a valid match on the league's pitch today. Each is here so that nobody has to find it again.

- Pitch lengths other than 600: an odd length breaks `roundY`, and a length that does not divide by 3 puts the penalty row off the grid.
- `ballMovement.checkGoalScored` tests `y < 1` at one end and `y >= pitchHeight` at the other. Its callers return before reaching it. Goals are decided in `setPositions.keepInBoundaries`, which is symmetric.
- `playerMovement.offsideYPOS` is one-sided if a team has no keeper. `runEngineMatch` refuses such a lineup.
- `setPositions.setPlayerPositions` uses `parseInt` on an origin y, which is one-sided for a fractional origin. Formation rows are whole numbers.
- Side tests are written both as `> pitchHeight / 2` and as `< pitchHeight / 2`. They disagree only for an origin exactly on the halfway line.
- `getTargetPlayer`, `setTargetPlyPos`, `splitNumberIntoN` and `mergeArrays` in `ballMovement.js` have no caller.
- `intentPOS` carries rounding noise of up to 1.2e-13 (section 6.3).
- The frame keys `ko` and `st` in recorded traces hold home and away, not the two slots. The viewer reads them the same way.
- `homeAttacksDown` assumes the first slot attacks down for the whole match. If a change of ends is ever added, territory and R10 need it per half.
