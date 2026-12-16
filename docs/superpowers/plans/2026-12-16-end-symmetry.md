# LFA End Symmetry (2.5.1, engine 2.3.2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make every engine rule along the pitch its own mirror image, so both ends of the pitch give the same chances, and leave a permanent mirrored-replay test that fails if any rule becomes one-sided again.

**Architecture:** Three helpers land in `engine/lib/common.js` first (`roundY`, `getRandomNumberY`, `chance`), with no change in play. The mirrored-replay harness in `scripts/mirror-lockstep.js` is then reworked so a pair that holds proves something: its own relabelled draw, draw-argument traces, call counts, a zero-tolerance whole-state comparison and a grid check. The engine change (rules R1 to R10 of the design) is built in the working tree over five tasks, tested rule by rule, broken on purpose 27 times in a scratch copy, replayed on 400 release seeds, and only then committed once as engine 2.3.2 with its new golden fixture. The release measures the end effect independently and documents the claim.

**Tech Stack:** Node 24, CommonJS, `node:test`, `node:child_process` and `node:fs` (stdlib), the existing `lib/faces.js mulberry32`, `lib/calibration-squad.js equalSquad`, `engine/lib/mirror.js mirrorMatch`, `lib/engine-match.js runEngineMatch`. No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-16-end-symmetry-design.md` (approved 2026-12-16). Rules are cited as R1 to R11, rule checks as "check 1" to "check 13", the one-line breaks as "break 1" to "break 27", all as numbered there. The spec carries the code for R1 to R11; this plan does not repeat it. Executors read both.

**Decided while planning (each with its reason):**
- **Harness split.** `scripts/mirror-lockstep.js` holds the two-world machinery, the raw-engine replay, the adapter pair and the release CLI (section 7.4 runs it from the command line). `tests/helpers/end-symmetry.js` holds the test-only state builders (scattered states, the 30 restarts). The spec leaves the split to the builder.
- **Draw arguments are compared exactly**, as the spec says. Checked on the scratch build of the design on 2026-12-16 before writing this: 18 of 18 complete matches (equal 99500 to 99505, varied 99600 to 99605, real 99700 to 99705; 895,096 steps) held with every `getRandomNumber` bound compared without rounding. The scratch harness had rounded them to 1e-9; that is not needed.
- **The adapter's per-step comparison uses a compact view**: every player's `currentPOS`, `hasBall`, `fitness` and name, the ball position, the score and possession, at zero tolerance, plus draw arguments and call counts per step. The finished results are compared in full. Reason: the plain adapter run has to be stored step by step before the mirrored run plays, and a whole state per step for a 50,000-step match does not fit in memory. Whole-state comparison is the raw-engine replay's job, where both worlds step side by side.
- **"`npm test` must fail on every break" is read as: one of the four end-symmetry test files fails.** The golden test fails on almost every break by construction (play changes) and does not count as a catch. The breaks run in a scratch copy with its own regenerated golden fixture.
- **Two recording checks are direct unit checks.** A recorded tenth only lands on a half in rare positions, so two adapter matches may never exercise break 26. `lib/engine-match.js` therefore also exports `point`, and the adapter test file checks `point` and `createTelemetry` directly. This adds one name to an export list, nothing else.
- **`package-lock.json` carries the version twice** (the 2.5.0 release bumped it too). It moves to 2.5.1 with `package.json` in commit 3.
- **The release replay output is kept** as `docs/end-symmetry-2.5.1-replay.txt`, as 2.5.0 kept `physics-2.5-lockstep.txt`.
- **Work stays on the current branch** (`roster-hof-stills-career-stats`), as the 2.5.0 release did. No worktree.

## Global Constraints

- Zero new dependencies, no paid calls, never touch or simulate into the live season, never start a server against the repo's `data/`, `data/.writer.lock` is left as it is (it reads `{"pid":43664}`; check before and after every task), deterministic outputs, tests for every item, one `docs/<FEATURE>-<version>.md` per release, explicit `git add` paths, no amended commits, nothing is pushed.
- No new mirror switch, global, environment variable or "which world am I" argument anywhere under `engine/`, `lib/` or `simulate.js`. `mirrorPitch` and `engine/lib/mirror.js` stay exactly as they are. (Test code may branch on the world; product code may not.)
- Engine code calls the draw helpers through the module object: `common.getRandomNumberY(...)`, `common.chance(...)`; inside `common.js`, `module.exports.getRandomNumberY(...)`. Never destructure them.
- Every file this plan edits is LF and stays LF. Check with node, not grep (Git Bash hides carriage returns): `node -e "const s=require('fs').readFileSync(process.argv[1],'utf8');console.log(/\r\n/.test(s)?'CRLF':'LF')" <file>`. `simulate.js` is CRLF and is only edited in the scratch copy (break 20).
- Engine files are legacy code in two styles (`goalkeeper.js` is dense one-liners). Edits follow the file they are in. `engine/` is outside ESLint; `lib/`, `scripts/`, `tests/` are linted and `npm run lint` must stay clean.
- New `.js` files: after writing, run `npx prettier --write <those files>` (only them). Never `npm run format`. The golden fixture stays exactly as the golden test writes it.
- `npm test` stays inside 45 s wall on this machine.
- Versions: `ENGINE_VERSION = '2.3.2'` in `lib/engine-match.js`; app 2.5.1. Later releases move down one number (shot quality 2.5.2, narrative 2.5.3, accessibility 2.5.4).
- The claim is for a pitch 600 long only. Nothing checks or enforces other lengths (the spec dropped the even-length check).
- Seed blocks (a block used to measure something is not used to measure it again):

| Block | Use |
|---|---|
| 95000 to 96023 | spent; `calibrate-kickoff.js` refuses it (95000 to 95002 stay pinned in the golden test) |
| 97000 to 97559 | the 2.5.0 release factorial (the existing `mirror-lockstep.test.js` cases may keep 97000 and 97001: a replay is exact, not a measurement) |
| 99000 to 99479 | the 2.5.0 fitness run |
| 99500 to 99999 | design exploration; pinned seeds for the new exact tests come from here |
| 98000 to 98499 | second design exploration block |
| 100000 to 101999 | the release factorial, 560 seeds first |
| 102000 to 102047 | `calibrate:physics` at release |
| 102100 to 102499 | the release replays |

- Shell: start every command with `export PATH=/usr/bin:$PATH; cd /c/Users/talay/Labornis/LFA &&`. Write scripts with the editor tools, never through a heredoc or `node -e` with backslashes.
- Commits: explicit paths, never `git add -A`, never amend, never push. Every message ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **A y off the pitch** (a kick overshooting below 0 or past 600) goes through `roundY` and `getRandomNumberY` like any other: the mirror property must hold there too, and `roundY` never returns `-0`. Pinned in Task 1, check 1 sweeps -50 to 650.
2. **Bounds that round to an inverted range** (`getRandomNumberY(5, 1)`): production keeps `getRandomNumber`'s behaviour for the same dice; the harness's relabelled draw throws, naming the bounds, so a replay fails loudly instead of holding by accident. Pinned in Task 1 (check 2) and Task 2.
3. **A harness error mid-step** (the relabelled draw throwing, an engine exception): `Math.random`, `common.getRandomNumber`, `common.getRandomNumberY`, `common.chance` and `engine.playIteration` must be put back and the error must surface, never read as "held". Pinned in Task 2.
4. **A pinned seed that stops showing its feature** after a later engine change: its guard fails with "pick another seed" rather than passing on a run that no longer reaches a throw-in or a substitution. Pinned in Tasks 6 and 7.
5. **A long run killed partway** (the release replay takes about 25 minutes and the factorial longer; this machine has restarted mid-run before): the CLI prints one line per seed and the `SUMMARY` line only at the end, so a partial output has no `SUMMARY` and is visibly partial; the whole block is rerun, which for an exact replay is the same check, not a second one. Pinned in Task 2 (CLI test).

## File Structure

| File | Responsibility |
|---|---|
| `engine/lib/common.js` (modify) | `roundY`, `getRandomNumberY`, `chance`; R4 in `getBallTrajectory`; R5 in the two penalty-position draws |
| `engine/lib/ballMovement.js` (modify) | R3, R4, R5, R8, R11 |
| `engine/lib/playerMovement.js` (modify) | R4 at the intercept points, R5 in run and sprint moves |
| `engine/lib/setPositions.js` (modify) | R1, R2 |
| `engine/lib/goalkeeper.js` (modify) | R6, R7, R11 |
| `lib/engine-match.js` (modify) | R9, `ENGINE_VERSION`, export `point` |
| `lib/telemetry.js` (modify) | R10 |
| `scripts/mirror-lockstep.js` (rewrite) | Two worlds, relabelled draw, comparison, raw replay, adapter pair, release CLI |
| `tests/helpers/end-symmetry.js` (new) | Scattered states and the 30 restarts |
| `tests/end-symmetry.test.js` (new) | Checks 1 to 13 |
| `tests/end-symmetry-lockstep.test.js` (new) | Kick-off replays, restarts, scattered states |
| `tests/end-symmetry-adapter.test.js` (new) | Two complete matches through `runEngineMatch`; recording checks |
| `tests/mirror-lockstep.test.js` (modify) | Harness tests; the mirrored case asserts from commit 3 |
| `tests/fixtures/engine-golden.json`, `package.json`, `package-lock.json` (modify) | Version 2.3.2 / 2.5.1 |
| `docs/END-SYMMETRY-2.5.1.md`, `docs/end-symmetry-2.5.1-kickoff.json`, `docs/end-symmetry-2.5.1-replay.txt` (new); `docs/PHYSICS-2.5.md`, `README.md`, `docs/OVERHAUL-STATUS.md` (one line each) | The release |

## Commit map

| Commit | Tasks | Golden test |
|---|---|---|
| 1. helpers, no change in play | 1 | green, unchanged fixture |
| 2. the harness | 2 | green, unchanged fixture |
| 3. engine 2.3.2 | 3 to 9 (3 to 8 leave their work uncommitted) | regenerated once, in Task 9 |
| 4. the release | 10 | green |

Tasks 3 to 8 build in the working tree. When a task creates a file, run `git add -N <file>` (intent to add) so the checkpoint diff includes it. At the end of each task, save a checkpoint outside the repo: `git diff > ../lfa-end-symmetry-task<N>.patch` (in `C:\Users\talay\Labornis\`), so a lost working tree can be restored with `git apply`. Delete the patches after commit 3.

---

### Task 1: Draw helpers and one-place probability rolls (commit 1)

**Files:**
- Modify: `engine/lib/common.js` (add three functions after `getRandomNumber` and `round`; three names in `module.exports` at `:153`)
- Modify: `engine/lib/ballMovement.js:477-479` (`checkForHandball`)
- Modify: `engine/lib/goalkeeper.js:35` (`trySave`, the save roll)
- Create: `tests/end-symmetry.test.js`

**Interfaces:**
- Produces: `common.roundY(value: number) -> number`, `common.getRandomNumberY(min: number, max: number) -> number`, `common.chance(p: number) -> boolean`, bodies as spec R4, R5, R11.

- [ ] **Step 1: Write the failing tests** in `tests/end-symmetry.test.js` (checks 1, 2, 13, and `chance`):

```js
test('check 1: roundY is the same from both ends of a 600 pitch, halves go to even, never -0', () => {
  for (let k = -400; k <= 5200; k++) { const y = k / 8; assert.equal(roundY(600 - y), 600 - roundY(y), `y ${y}`); }
  for (const y of gridFractions(10000)) assert.equal(roundY(600 - y), 600 - roundY(y), `y ${y}`); // multiples of 2^-20 from mulberry32
  assert.deepEqual([roundY(2.5), roundY(3.5), roundY(-2.5), roundY(56.99999999999999)], [2, 4, -2, 57]);
  assert.ok(!Object.is(roundY(-0.4), -0) && !Object.is(roundY(-0.5), -0));
});
test('check 2: getRandomNumberY draws roundY(min) + floor(u * n), one Math.random call', () => {
  // for [min, max] in [[-16.7, 16.7], [-16.4, 16.4], [0, 120], [480, 600], [2, 2], [-3, 3], [0.3, 0.4]]
  // and u in [0, 0.2, 0.5, 0.999999]: result === roundY(min) + Math.floor(u * (roundY(max) - roundY(min) + 1)); calls === 1
  // on whole-number bounds, and on the inverted [5, 1], result === getRandomNumber(min, max) for the same u
});
test('chance(p) is u < p with one Math.random call', () => { /* u 0.3: chance(0.3) false, chance(0.31) true; calls 1 each */ });
test('check 13: the engine draws only through common', () => {
  // files: engine/engine.js and every engine/lib/*.js except common.js; assert files.length >= 10
  // each: no /Math\.random/; no destructuring of getRandomNumber, getRandomNumberY or chance out of common or require('./common')
});
```

`gridFractions(n)` is a local helper: `n` values `Math.floor(r() * 600 * 1048576) / 1048576` from `mulberry32(99500)`.

- [ ] **Step 2: Run, expect failure.** `node --test tests/end-symmetry.test.js` fails: `roundY is not a function`, and check 13 names `ballMovement.js` and `goalkeeper.js`.

- [ ] **Step 3: Implement** `roundY`, `getRandomNumberY`, `chance` in `common.js` with the spec's bodies and comments (R4, R5, R11) and export them. Replace the three `Math.random() < p` in `checkForHandball` with `common.chance(p)`, and in `trySave` write `if(!common.chance(saveChance(...)))return false` in place of `if(Math.random()>=saveChance(...))return false` (same outcome for any finite p; `saveChance` is clamped to 0.05 to 0.90). No call site uses `roundY` or `getRandomNumberY` yet.

- [ ] **Step 4: Run, expect pass.** `node --test tests/end-symmetry.test.js` passes; `npm test` passes in full, golden test included (seeded outcomes unchanged); `npm run lint` clean.

- [ ] **Step 5: Commit.**

```bash
git add engine/lib/common.js engine/lib/ballMovement.js engine/lib/goalkeeper.js tests/end-symmetry.test.js
git commit -m "feat(engine): draw helpers for end symmetry, probability rolls in one place (no change in play)"
```

---

### Task 2: The mirrored-replay harness (commit 2)

**Files:**
- Rewrite: `scripts/mirror-lockstep.js`
- Modify: `tests/mirror-lockstep.test.js`

**Interfaces:**
- Consumes: Task 1's three helpers.
- Produces, all exported from `scripts/mirror-lockstep.js`:
  - `complementY(min, max) -> integer`: `a = roundY(min)`, `b = roundY(max)`; throws `Error('bad y bounds <min> <max>')` unless both are integers and `b >= a`; returns `b - Math.floor(Math.random() * (b - a + 1))`. Never calls `common.getRandomNumberY`.
  - `squads(seed, league, kind) -> [teamA, teamB]`, `kind` in `'equal' | 'real' | 'varied'`. Equal: `equalSquad(league, 'A' | 'B')`. Real: the fixture teams with at least 8 players and a GK, `a = seed % n`, `b = (a + 1 + floor(seed / n) % (n - 1)) % n`, cloned. Varied: the equal shells with every skill `1 + floor(r() * 99)` (as a string), height `160 + floor(r() * 45)`, and on odd seeds fitness `25 + floor(r() * 76)`, `r = mulberry32(seed)` drawn before the match.
  - `startMatch(seed, { league, pitch, squads = 'equal' }) -> Promise<match>`: `engine.initiateGame` of the two prepared teams with `Math.random = mulberry32(seed)`, restored after.
  - A world is `{ mirrored: boolean, height: number, y: (v) => mirrored ? height - v : v }`.
  - `mirrorCase(match, dice, act) -> { difference: string | null, returned: [any, any] }`, synchronous. Clones `match` twice (`structuredClone`; `match` is never mutated), reflects the second with `mirrorMatch`, runs `act(m, world)` once in each world, then compares. `dice` is a seed (each world gets `mulberry32(dice)`) or a factory `() => () => number` called once per world.
  - `lockstep(seed, { league, pitch, squads = 'equal', mirror = true, setup, observe, maxSteps = 20000, untilGoals = 5 }) -> Promise<{ seed, steps, difference, returned }>`. Starts both worlds from `startMatch`, reflects world B (unless `mirror: false`), runs `setup(m, world)` as step 0, then steps `engine.playIteration` in both worlds in turn, comparing after every step; stops at the first difference, when either side reaches `untilGoals`, or at `maxSteps`. `observe(plainMatch, step)` is called after each step for seed guards.
  - `adapterPair(input) -> Promise<{ seed, steps, difference, results: [plain, mirrored] }>`. Plays `runEngineMatch(input)` with `Math.random = mulberry32(input.seed)`, recording the compact view, draw trace and call count after each step through a wrapper on `engine.playIteration`; then plays `{ ...input, mirrorPitch: true }` with the relabelled draw installed for the whole awaited match, comparing step by step (stopping at the first difference by throwing a private sentinel from the wrapper), then compares the two results (Task 7 lists the rules).
  - `reflectedDifference(plain, mirrored, height) -> string | null`: the first differing path, dotted from the match root (`kickOffTeam.players[4].currentPOS[1]`), as `<path>: <plain> against <reflected mirrored>`.
- Comparison rules (spec 7.1), shared by `mirrorCase`, `lockstep` and the adapter view: positions under keys `currentPOS`, `originPOS`, `position`, `ballIntended` and every point of `ballOverIterations`: x equal and `yA === H - yB` with zero tolerance; `intentPOS` within 1e-9; `ball.direction` with north and south exchanged; `half` and `iterationLog` skipped; everything else equal at any depth. Per step also: the draw trace (`['R', min, max]` per `common.getRandomNumber`, `['Y', n]` per `common.getRandomNumberY` with `n = roundY(max) - roundY(min) + 1`, `['P', p]` per `common.chance`) equal entry by entry; `Math.random` call counts equal; every stored y in world A a multiple of 2^-20. Checked in this order: draw trace, call counts, grid, state. With `mirror: false`, world B is neither reflected nor relabelled and nothing is reflected in the comparison (the control).
- Hooks: the trace wraps are installed per world and removed in a `finally`, as is the relabelled draw in world B. The raw engine's `playIteration` is synchronous inside its async wrapper, so per-step hooks may be removed when the call returns. The adapter is not: its hooks stay installed for the whole awaited `runEngineMatch` (a synchronous `try`/`finally` around it removes the relabelled draw after the first step). Never `assert.deepEqual` two whole matches: on a real difference it ran out of memory after 200 s.
- Difference strings, one line: `seed S: step N, <path>: <a> against <b>`, `seed S: step N, draw J asked differently: <a> against <b>`, `seed S: step N, Math.random calls <a> against <b>`, `seed S: step N, off the grid: <path> <y>`. `mirrorCase` uses the same text without the `seed S: step N, ` prefix.
- CLI: `node scripts/mirror-lockstep.js <equal|real|varied|adapter|adapter:NAME> <count> <seedStart> [maxSteps=150000]`. One line per seed (`seed S: held N steps (score)` or the difference); then `SUMMARY <mode> seeds <first>-<last>: <held> of <count> held, <steps> steps`; exit code 1 if any seed differs or on a usage error. Adapter mode cycles five configurations by `seed % 5`: `equal` (equal squads, `homeFirst: true, neutral: true`), `realMomentum` (real squads with the coin, home advantage and `momentum: [0.03, -0.02]`), `homeSecond` (real squads, `homeFirst: false`), `kickSecond` (equal squads, `openingKickoff: 'second'`), `playoff` (real squads, `playoff: true`); `adapter:NAME` uses one of them for every seed. Adapter modes print a coverage line before `SUMMARY`: `coverage: clock N, extended N, overtime N, second-slot kickoff N, homeFirst false N`.

- [ ] **Step 1: Write the failing tests** in `tests/mirror-lockstep.test.js`, replacing the three existing ones (the engine is still 2.3.1, so most tests build their own case through `setup`):

```js
test('two unmirrored engines never differ, and every hook is put back', async () => {
  const saved = [Math.random, common.getRandomNumber, common.getRandomNumberY, common.chance, engine.playIteration];
  const r = await lockstep(97000, { league, pitch, maxSteps: 600, mirror: false });
  assert.equal(r.difference, null);
  assert.deepEqual([Math.random, common.getRandomNumber, common.getRandomNumberY, common.chance, engine.playIteration], saved);
});
test('complementY counts from the other bound and never calls the engine draw', () => {
  // with common.getRandomNumberY replaced by a function that throws, and Math.random stubbed to u:
  // complementY(-16.7, 16.7) is 17 at u 0 and -17 at u 0.999999; complementY(2, 2) is 2
  // complementY(5, 1) and complementY(NaN, 2) throw /bad y bounds/
});
test('a y draw relabelled from the other end holds; the same through getRandomNumber does not', async () => {
  const base = await startMatch(99500, { league, pitch });
  const zero = () => () => 0; // the low end of every draw, so a one-sided draw cannot match by chance
  const moveY = (m, w) => { m.ball.position[1] = w.y(100) + common.getRandomNumberY(-5, 5); };
  assert.equal(mirrorCase(base, zero, moveY).difference, null);
  const oneSided = (m, w) => { m.ball.position[1] = w.y(100) + common.getRandomNumber(-5, 5); };
  assert.match(mirrorCase(base, zero, oneSided).difference, /^ball\.position\[1\]: 95 against 105$/);
});
test('odds that depend on the end are caught even when the dice keep the states equal', async () => {
  // act sets m.ball.position[1] = w.y(100), then:
  //   common.chance(m.ball.position[1] > 300 ? 0.3 : 0.2): /draw 0 asked differently/
  //   common.getRandomNumberY(0, m.ball.position[1] > 300 ? 10 : 12): /draw 0 asked differently/
});
test('a y off the 2^-20 grid is reported', async () => {
  // act: m.kickOffTeam.players[2].currentPOS[1] = w.y(100.3): /off the grid/
});
test('an error inside a world surfaces and every hook is put back', async () => {
  // lockstep with setup: () => common.getRandomNumberY(5, 1): rejects with /bad y bounds/; hooks as in the first test
});
test('on engine 2.3.1 a mirrored pair reports its first difference as one line', async () => {
  const r = await lockstep(97000, { league, pitch, maxSteps: 600 });
  assert.match(r.difference, /^seed 97000: step \d+, .+/); // 2.3.1 diverges within its first steps
});
test('the same call twice gives the same answer', async () => { /* lockstep(97001, 400 steps) twice: deepEqual */ });
test('reflectedDifference reflects y, turns the direction, skips half and the log', () => {
  // { currentPOS: [1, 100], ball: { direction: 'north' }, half: 1, iterationLog: ['a'] } against
  // { currentPOS: [1, 500], ball: { direction: 'south' }, half: 2, iterationLog: ['b'] }, H 600: null
  // currentPOS [1, 501]: 'currentPOS[1]: 100 against 99'; intentPOS differing by 1e-10: null, by 1e-8: a difference
});
test('adapterPair on engine 2.3.1 reports a difference as one line and puts its hooks back', async () => {
  // input: equal squads, seed 99500, homeFirst true, neutral true, pitch: /^seed 99500: step \d+, .+/
});
test('the CLI prints a line per seed and a SUMMARY last, and rejects a bad mode', () => {
  // spawnSync(process.execPath, ['scripts/mirror-lockstep.js', 'equal', '1', '99500', '50']):
  // stdout line 1 starts 'seed 99500: '; last line starts 'SUMMARY equal seeds 99500-99500: '
  // spawnSync with mode 'sideways': status 1, stderr /Usage/
});
```

- [ ] **Step 2: Run, expect failure.** `node --test tests/mirror-lockstep.test.js`: `startMatch is not a function` and the other missing exports.

- [ ] **Step 3: Rewrite `scripts/mirror-lockstep.js`** to the interfaces above. Keep the file comment as a short usage header. `mirrorCase` installs hooks per world in this order: `Math.random` (a counting wrapper around the world's generator), trace wraps on `common.getRandomNumber`, `common.getRandomNumberY`, `common.chance`, then in world B the relabelled draw as the inner `getRandomNumberY`. Then `npx prettier --write scripts/mirror-lockstep.js tests/mirror-lockstep.test.js`.

- [ ] **Step 4: Run, expect pass.** `node --test tests/mirror-lockstep.test.js` passes; `npm test` passes (golden unchanged); `npm run lint` clean.

- [ ] **Step 5: Commit.**

```bash
git add scripts/mirror-lockstep.js tests/mirror-lockstep.test.js
git commit -m "feat(scripts): mirror-lockstep compares draw arguments, whole states and the grid, with its own relabelled draw"
```

---

### Task 3: The keeper (working tree)

The keeper comes first among the engine tasks because every kick, cross and ball-reach check passes through `goalkeeper.trySave`.

**Files:**
- Modify: `engine/lib/goalkeeper.js:29` (R7, `trySave`), `:44-58` (R6, `movement`)
- Test: `tests/end-symmetry.test.js` (check 11)

**Interfaces:**
- Consumes: `startMatch`, `mirrorCase` (Task 2).

- [ ] **Step 1: Write the test.** Here and in Tasks 4 and 5, every check starts from `base = await startMatch(99500, { league, pitch })` (or real or varied squads where named) and asserts `mirrorCase(...).difference === null` for every case, with the case named in the message. Every check that enumerates also asserts that what it enumerates occurred (the counts named).

```js
test('check 11: the keeper moves on the grid and decides saves alike from both ends', ...);
// movement: keepers of agility 1..99 at grid-fraction depths, ball anywhere incl. goal-threat flights:
//   returned [dx, dy] against [dx, -dy]; the new y is a multiple of 2^-20 (grid check inside mirrorCase)
// trySave: keepers of varied agility and saving, on flight segments from above the keeper's depth to below it
//   (the shot passes him inside one step): same decision and the same p passed to common.chance (draw trace);
//   assert >= 500 segments reached the chance roll
```

- [ ] **Step 2: Run, expect failure.** `node --test tests/end-symmetry.test.js`: check 11 fails, on the grid or on a save `p` that differs in its fifteenth digit (spec R7).

- [ ] **Step 3: Implement R6 and R7** as the spec writes them, in the file's one-line style. `targetX`, `step` and the fitness line are unchanged. No snap in `completeMovement`, no proximity snaps.

- [ ] **Step 4: Run, expect pass** for checks 1, 2, 11, 13. (The golden test now fails: play changed. Expected until Task 9.)

- [ ] **Step 5: Checkpoint.** `git diff > ../lfa-end-symmetry-task3.patch`. No commit.

---

### Task 4: Rounding and draws along the pitch (working tree)

**Files:**
- Modify: `engine/lib/common.js:49` (R4 in `getBallTrajectory`), `:105`, `:112` (R5 in the two penalty-position draws, via `module.exports.getRandomNumberY`)
- Modify: `engine/lib/ballMovement.js` R4 at `:287`, `:615`, `:704`; R5 at `:116` (`newKickedPosition`), `:287` (`throughBall`), `:503`, `:506` (east and west, written as `defPosition[1] + common.getRandomNumberY(-3, 3)`), `:518` (`wait`), `:614` (`ballPassed`), `:683` (`ballCrossed` zones), `:704` (`ballCrossed` spread)
- Modify: `engine/lib/playerMovement.js` R4 at `:311`; R5 at `:321`, `:322`, `:328`, `:329`, `:330`, `:337`, `:338`, `:339`, `:350`, `:351`, `:357`, `:358`, `:359`, `:366`, `:367`, `:368` (every y move or `movementRun`/`movementSprint` index that sets `move[1]`, the six single-valued ones included)
- Create: `tests/helpers/end-symmetry.js`
- Test: `tests/end-symmetry.test.js` (checks 3, 9, 10)

**Interfaces:**
- Consumes: `mirrorCase` and its dice factories (Task 2).
- Produces: `scatter(match, world, rng, { fractions = false }) -> void` in `tests/helpers/end-symmetry.js`. Places all players of both slots at positions drawn from `rng` (a `mulberry32`, not the world's stream) inside the pitch, keepers inside their own box (y within `pitchHeight / 20 + 5` of their goal line), speeds from {30, 50, 70, 90}, exactly one ball holder with the ball at his position; y values pass through `world.y`; with `fractions`, about a third of the players (outfield included) get a y of `n + j / 1048576`.

- [ ] **Step 1: Write the tests.**

```js
test('check 3: ball trajectories mirror point by point', ...);
// common.getBallTrajectory(from, to, power, type, 600) against the reflected from/to, 2,000 seeded pairs
// including integer and grid-fraction y and pairs whose points land on exact halves (e.g. [200, 100] to [200, 101]):
// every point [x, y, z] against [x, 600 - y, z]; assert at least one exact half occurred
test('check 9: run and sprint moves mirror at speeds 30, 50, 70 and 90', ...);
// getRunMovement / getSprintMovement with ballX, ballY offsets swept over -90..90 (ballY reflected as -ballY),
// carrier and non-carrier, both sides, formationDirection of every sign:
// returned [dx, dy] against [dx, -dy]; assert every branch of both functions was reached
test('check 10: intercept steps and ball reach mirror', ...);
// getInterceptTrajectory / getInterceptMovement / getInterceptPosition and thisPlayerIsInProximity
// from 300 scatter() states, half with fractions
```

Run `npx prettier --write tests/helpers/end-symmetry.js` after writing it.

- [ ] **Step 2: Run, expect failure** on checks 3 and 9 (check 10 may pass already; it guards breaks 7, 15 and 16).

- [ ] **Step 3: Implement R4 and R5** at the listed lines, nothing else. Draws that set x, pick a direction name, or roll a skill stay on `getRandomNumber`. `setTargetPlyPos` (`ballMovement.js:634`) is dead code and is not touched.

- [ ] **Step 4: Run, expect pass** for checks 1, 2, 3, 9, 10, 11, 13.

- [ ] **Step 5: Checkpoint.** `git diff > ../lfa-end-symmetry-task4.patch`. No commit.

---

### Task 5: Throw-ins, the attacking third, the shot reach, and every kick (working tree)

**Files:**
- Modify: `engine/lib/setPositions.js:132-230` (R2, the four `set*ThrowIn`), `:237-263` (R1, the four `*ThrowInPlayerPosition` helpers)
- Modify: `engine/lib/ballMovement.js:272` (R3, in `throughBall`), `:146-151` (R8, in `shotMade`)
- Test: `tests/end-symmetry.test.js` (checks 4, 5, 6, 7, 8, 12)

**Interfaces:**
- Consumes: `scatter` (Task 4), `mirrorCase` (Task 2).

- [ ] **Step 1: Write the tests.**

```js
test('check 4: throw-in layouts mirror along both touchlines, for both slots, at every place', ...);
// 4 setters (setLeftKickOffTeamThrowIn, setLeftSecondTeamThrowIn, setRightKickOffTeamThrowIn, setRightSecondTeamThrowIn)
// x 0 for Left, 400 for Right; place 0..600: act (m, w) => sp[setter](m, [x, w.y(place)]); 2,404 cases
test('check 5: end-line exits mirror: corners, goal kicks and goals', ...);
// act: set the ball past an end line at w.y(-5) or w.y(605), x swept 0..400 by 5, last touch by either slot,
// then setPositions.keepInBoundaries(m, teamID, ballIntended); count from iterationLog of world A:
// assert corners > 0, goal kicks > 0, goals > 0
test('check 6: free kicks and penalties mirror, both outcomes of every roll', ...);
// restarts.freeKick(m, attacksDown) for both directions at scattered spots; setTopPenalty in world A against
// setBottomPenalty in world B, then penaltyTaken; dice factories () => () => u for u = 0.0125 .. 0.9875 by 0.025;
// assert >= 20 penalties taken and both outcomes of each roll seen
test('check 7: shot, pass, through ball, cross and penalty kicks mirror from scattered states', ...);
// 300 scatter() states (half with fractions) x the five kicking functions; dice: seed per state
test('check 8: the attacking third has the same depth at both ends', ...);
// throughBall with the carrier alone (no candidate within reach) and the ball at w.y(y) for y 0..600,
// dice factories u in {0.2, 0.8}; assert both branches occurred (a kick and a pass)
test('check 12: shotMade decides alike from both ends, at the known tie too', ...);
// 200 scatter() states, the ball holder shoots: difference null
// the tie, for both slots: shooter head_game 25, strength 16 or 64, the ball higher than half his height
// (a header, no body-part draw), dice () => () => 0.65 (calculatePower's getRandomNumber(85, 100) reads 95),
// shooter exactly 57 or 114 from the goal he attacks: difference null, and the goal-line test is reached
// with shotPower 56.99999999999999 or 113.99999999999999
```

- [ ] **Step 2: Run, expect failure.** Check 4 fails at the first place whose throw-in layout differs, check 8 between y 396 and 402, check 12 at the tie; checks 6 and 7 fail where a throw-in, the third or the shot reach is reached. Check 5 may pass already (it guards breaks 13 and 14).

- [ ] **Step 3: Implement R1, R2, R3, R8** exactly as the spec writes them. In the four helpers the y clamp becomes `Math.min(pitchHeight, Math.max(0, ...))`; `common.upToMax` and `upToMin` stay in `common.js` (`actions.js` uses them).

- [ ] **Step 4: Run, expect pass** for checks 1 to 13, in about 5 s.

- [ ] **Step 5: Checkpoint.** `git diff > ../lfa-end-symmetry-task5.patch`. No commit.

---

### Task 6: Mirrored replays of the raw engine (working tree)

**Files:**
- Create: `tests/end-symmetry-lockstep.test.js`
- Modify: `tests/helpers/end-symmetry.js` (add `restarts`)
- Modify: `tests/mirror-lockstep.test.js` (the mirrored case asserts)

**Interfaces:**
- Produces: `restarts() -> Array<{ name: string, setup: (match, world) => void }>`, 30 entries: for each slot, a penalty, six throw-ins (three places along each touchline), four end-line exits (a corner and a goal kick at each end) and four free kicks. Each `setup` builds its restart with the engine's own rule in its world (`setPositions` setters, `keepInBoundaries`, `restarts.freeKick`), with positions through `world.y`.

- [ ] **Step 1: Pick the pinned seeds** from 99500 to 99999 with a throwaway finder in the scratchpad (not committed): two equal-squad seeds whose runs reach a throw-in, a goal kick and a through ball within 1,000 and 3,000 steps, and one real-squad seed that does within 3,000 (features read from world A's `iterationLog` through `observe`).

- [ ] **Step 2: Write the tests.**

```js
test('from the kick-off: equal squads, seed E1, 1,000 steps / seed E2, 3,000 steps / real squads, seed R, 3,000 steps', ...);
// lockstep(seed, { league, pitch, squads, maxSteps, observe }): difference null and steps === maxSteps;
// guard: observe saw a throw-in, a goal kick and a through ball, else fail 'seed S no longer reaches <feature>: pick another seed'
test('thirty restarts, each built by the engine in its own world, then 100 steps', ...);
// for each of restarts(): lockstep(99500 + i, { setup, maxSteps: 100 }): difference null
test('150 scattered states at mixed speeds, some on grid fractions, 60 steps each', ...);
// lockstep(99500 + i, { setup: (m, w) => scatter(m, w, mulberry32(99500 + i), { fractions: i % 3 === 0 }), maxSteps: 60 })
```

In `tests/mirror-lockstep.test.js` the 2.3.1 case becomes: `lockstep(97000, { league, pitch, maxSteps: 600 })` has `difference === null` and `steps === 600`.

- [ ] **Step 3: Run, expect pass.** `node --test tests/end-symmetry-lockstep.test.js tests/mirror-lockstep.test.js`, about 9 s for the first file. A difference here is a site the rule checks missed: fix it by the principle of spec 6.3 and add a rule check for it; if it cannot be fixed that way, stop and report (spec section 10). Run `npx prettier --write` on the new and changed test files.

- [ ] **Step 4: Checkpoint.** `git diff > ../lfa-end-symmetry-task6.patch`. No commit.

---

### Task 7: What the adapter records (working tree)

**Files:**
- Modify: `lib/engine-match.js:14` (R9: `point` with `roundY`, required from `../engine/lib/common`), `:111` (export `point`)
- Modify: `lib/telemetry.js:6` (R10)
- Create: `tests/end-symmetry-adapter.test.js`

**Interfaces:**
- Produces: `point` exported from `lib/engine-match.js` (signature unchanged).
- Result comparison inside `adapterPair` (Task 2 left the rules here): `score`, `goalEvents`, substitutions and every `timeline` entry equal with `y` reflected; `goalTraces` frames (`ball`, `ko`, `st` points) reflected; `observedStats`, `finalFitness`, `participants`, `iterations`, `clockEnded`, `extended`, `overtime` equal; `heatmaps` equal with rows turned over (row `r` against row `11 - r`); `territory` equal within 1e-9; `homeAttacksDown` flipped; any other field equal. If Task 2 compared fewer fields, extend it here.

- [ ] **Step 1: Pick the pinned seeds** (throwaway finder, scratchpad): the two shortest complete matches in 99500 to 99999 that contain a substitution, one with real squads, the coin, home advantage and `momentum: [0.03, -0.02]`, one with equal squads (`homeFirst: true, neutral: true`).

- [ ] **Step 2: Write the tests.**

```js
test('recorded tenths mirror: point rounds y alike from both ends', () => {
  for (let k = -200; k <= 12200; k++) { const y = k / 20; assert.equal(point([7, 600 - y])[1], 600 - point([7, y])[1], `y ${y}`); }
});
test('heat-map rows: a player on a row line counts on his own goal side', () => {
  // createTelemetry(pitch, true, true) and (pitch, true, false); one sample with every player at y = 50 * k (row lines)
  // and the reflected sample: grids equal with rows turned over
});
test('real squads, coin, home advantage and momentum: seed R through runEngineMatch', ...);
test('equal squads: seed E through runEngineMatch', ...);
// adapterPair(input): difference null; Math.random and engine.playIteration are the originals afterwards;
// guard: results[0].timeline has a 'sub' entry, else 'pick another seed'
```

In `tests/mirror-lockstep.test.js`, delete the test "adapterPair on engine 2.3.1 reports a difference": it needs a one-sided engine, and its hook check now lives in the two match tests above.

- [ ] **Step 3: Run, expect failure** on the two recording checks and on both matches (heat-map rows differ at kick-off positions).

- [ ] **Step 4: Implement R9 and R10** as the spec writes them; export `point`.

- [ ] **Step 5: Run, expect pass.** `node --test tests/end-symmetry-adapter.test.js`, about 10 s. `npm test`: everything passes except the golden test. `npm run lint` clean. Prettier on the new test file.

- [ ] **Step 6: Checkpoint.** `git diff > ../lfa-end-symmetry-task7.patch`. No commit.

---

### Task 8: The test of the test, and the release replay (scratch copy; nothing in the repo changes)

**Files:**
- Create (untracked until Task 10): `docs/end-symmetry-2.5.1-replay.txt`, `docs/END-SYMMETRY-2.5.1.md` (draft: the break table only)

- [ ] **Step 1: Make the scratch copy.** With a throwaway node script in the scratchpad: `fs.cpSync(repo, copy, { recursive: true, filter })` excluding `.git`, `node_modules` and `site/media`; then `fs.symlinkSync(<repo>/node_modules, <copy>/node_modules, 'junction')`. In the copy set `ENGINE_VERSION` to `'2.3.2'` and run `LFA_UPDATE_GOLDEN=1 node --test tests/engine-golden.test.js`, then `npm test` in the copy: all pass.

- [ ] **Step 2: Apply the 27 breaks one at a time** (spec 7.3), each as one concrete line edit in the copy (break 20 in the CRLF `simulate.js`: keep its line endings). For each, run `node --test tests/end-symmetry.test.js tests/end-symmetry-lockstep.test.js tests/end-symmetry-adapter.test.js tests/mirror-lockstep.test.js` and record which test failed first; then restore the line. Every break must be caught by one of these four files. A break that is not caught: strengthen the check that should catch it (in the repo's working tree, then re-copy the test file) and rerun that break.

- [ ] **Step 3: Write the table** into the draft `docs/END-SYMMETRY-2.5.1.md`: break number, the file and line, the line before and after, the test that caught it.

- [ ] **Step 4: Remove the copy safely:** `fs.unlinkSync(<copy>/node_modules)` first (removes the junction, not the target), confirm the repo's `node_modules` still exists, then `fs.rmSync(copy, { recursive: true })`.

- [ ] **Step 5: Run the release replay** on the repo's working tree, three processes in the background (about 25 minutes), output appended to `docs/end-symmetry-2.5.1-replay.txt`:

```bash
node scripts/mirror-lockstep.js equal 120 102100 > ../es-replay-equal.txt 2>&1 &
node scripts/mirror-lockstep.js real 120 102220 > ../es-replay-real.txt 2>&1 &
node scripts/mirror-lockstep.js varied 120 102340 > ../es-replay-varied.txt 2>&1 && node scripts/mirror-lockstep.js adapter 40 102460 > ../es-replay-adapter.txt 2>&1 &
```

Expected: four `SUMMARY` lines reading `120 of 120 held`, `120 of 120 held`, `120 of 120 held`, `40 of 40 held`; the adapter coverage line shows at least 1 for clock, extended, overtime, second-slot kickoff and homeFirst false. Concatenate the four files into `docs/end-symmetry-2.5.1-replay.txt`. A seed that differs is handled as in Task 6 Step 3, and the whole block is rerun after the fix. If the coverage line shows 0 for an event, run `adapter:<configuration>` over the same 40 seeds (102460 to 102499) with the configuration that produces it, append that output, and say so in the release document. Seeds never go past 102499.

- [ ] **Step 6: Checkpoint.** `git diff > ../lfa-end-symmetry-task8.patch`. No commit.

---

### Task 9: Engine 2.3.2 (commit 3)

**Files:**
- Modify: `lib/engine-match.js:6` (`ENGINE_VERSION = '2.3.2'`), `package.json:3` and `package-lock.json:3`, `:9` (`2.5.1`)
- Regenerate: `tests/fixtures/engine-golden.json`

- [ ] **Step 1: Confirm the order of spec 8.1 was kept:** `npm test` green apart from the golden test (Task 7 Step 5), the 27 breaks caught (Task 8 Step 3), the release replay held (Task 8 Step 5).

- [ ] **Step 2: Bump the versions** and run `LFA_UPDATE_GOLDEN=1 node --test tests/engine-golden.test.js` exactly once.

- [ ] **Step 3: Validate.** `npm test` all green, wall time under 45 s (report it); `npm run lint` clean; `npm run verify:engine` passes; `node build-site.js` then `git status --short site/` prints nothing; `cat data/.writer.lock` reads `{"pid":43664}`; every edited file is LF (the node check in Global Constraints).

- [ ] **Step 4: Commit.**

```bash
git add engine/lib/common.js engine/lib/ballMovement.js engine/lib/playerMovement.js engine/lib/setPositions.js engine/lib/goalkeeper.js lib/engine-match.js lib/telemetry.js package.json package-lock.json tests/fixtures/engine-golden.json tests/end-symmetry.test.js tests/end-symmetry-lockstep.test.js tests/end-symmetry-adapter.test.js tests/mirror-lockstep.test.js tests/helpers/end-symmetry.js
git commit -m "feat(engine): 2.3.2, both ends of the pitch play alike, with a mirrored-replay test"
```

Then delete the `../lfa-end-symmetry-task*.patch` checkpoints. From here, a one-sided site found later is engine 2.3.3 with its own fixture; 2.3.2 is not re-cut.

---

### Task 10: Measure and release (commit 4)

**Files:**
- Create: `docs/end-symmetry-2.5.1-kickoff.json`, `docs/END-SYMMETRY-2.5.1.md` (complete the draft)
- Add: `docs/end-symmetry-2.5.1-replay.txt` (from Task 8)
- Modify: `docs/PHYSICS-2.5.md` (one dated line under the direction verdict), `README.md` (one line for 2.5.1), `docs/OVERHAUL-STATUS.md` (a dated note on the asymmetric-routines bullet)

- [ ] **Step 1: The factorial**, in the background: `node scripts/calibrate-kickoff.js . docs/end-symmetry-2.5.1-kickoff.json 560 100000 --workers 8`. Every match must complete with a legal final. Then by the verdict of `lib/kickoff-design.js`:
  - `balanced`: done.
  - `more-seeds`: rerun one contiguous block from 100000 with `count = min(2000, ceil(560 * (h / 0.24)^2))`, `h` the largest half-width, once, into the same output path; judge that.
  - `review` or `slot-outside-margin`: rerun one contiguous block from 100000 with 1,120 seeds, once; judge that.
  - Still not `balanced`: stop, make no release commit, and report to the owner. The proof and the measurement disagree.

- [ ] **Step 2: The keeper-benefit figure:** `node scripts/calibrate-physics.js . <scratchpad>/physics-2.5.1.json 48 102000`.

- [ ] **Step 3: Write the documents** (spec 8.3). `docs/END-SYMMETRY-2.5.1.md`: the claim worded as spec section 2 (600 pitch, ends not slots, exact not statistical); the replay result; the factorial figures with their seed block and verdict, and how many blocks were run; the keeper-benefit figure; the break table from Task 8; the seed blocks used; what is not covered (slot effects, measured 0.06 (-0.02 to 0.14) in the design; other pitch lengths; x symmetry); what the owner will see. One line each in the other three files, in the style of the dated notes already there.

- [ ] **Step 4: Validate and commit.** `npm test` green, `npm run lint` clean, lock unchanged.

```bash
git add docs/END-SYMMETRY-2.5.1.md docs/end-symmetry-2.5.1-kickoff.json docs/end-symmetry-2.5.1-replay.txt docs/PHYSICS-2.5.md README.md docs/OVERHAUL-STATUS.md
git commit -m "release: 2.5.1, end symmetry"
```
