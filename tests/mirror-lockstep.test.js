const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const engine = require('../engine/engine');
const common = require('../engine/lib/common');
const { equalSquad } = require('../lib/calibration-squad');
const {
  lockstep,
  startMatch,
  mirrorCase,
  complementY,
  reflectedDifference,
  adapterPair,
} = require('../scripts/mirror-lockstep');
const league = require('./fixtures/runtime/league.json');
const pitch = require('./fixtures/runtime/pitch.json');

const hooks = () => [
  Math.random,
  common.getRandomNumber,
  common.getRandomNumberY,
  common.chance,
  engine.playIteration,
];

test('two unmirrored engines never differ, and every hook is put back', async () => {
  const saved = hooks();
  const r = await lockstep(97000, { league, pitch, maxSteps: 600, mirror: false });
  assert.equal(r.difference, null);
  assert.deepEqual(hooks(), saved);
});

test('complementY counts from the other bound and never calls the engine draw', () => {
  const saved = [Math.random, common.getRandomNumberY];
  common.getRandomNumberY = () => {
    throw new Error('the engine draw was called');
  };
  const at = (u, min, max) => {
    Math.random = () => u;
    return complementY(min, max);
  };
  try {
    assert.equal(at(0, -16.7, 16.7), 17);
    assert.equal(at(0.999999, -16.7, 16.7), -17);
    assert.equal(at(0.5, 2, 2), 2);
    assert.throws(() => at(0.5, 5, 1), /bad y bounds/);
    assert.throws(() => at(0.5, NaN, 2), /bad y bounds/);
  } finally {
    [Math.random, common.getRandomNumberY] = saved;
  }
});

test('a y draw relabelled from the other end holds; the same through getRandomNumber does not', async () => {
  const base = await startMatch(99500, { league, pitch });
  const before = JSON.stringify(base);
  const zero = () => () => 0; // the low end of every draw, so a one-sided draw cannot match by chance
  const moveY = (m, w) => {
    m.ball.position[1] = w.y(100) + common.getRandomNumberY(-5, 5);
  };
  assert.equal(mirrorCase(base, zero, moveY).difference, null);
  const oneSided = (m, w) => {
    m.ball.position[1] = w.y(100) + common.getRandomNumber(-5, 5);
  };
  assert.match(mirrorCase(base, zero, oneSided).difference, /^ball\.position\[1\]: 95 against 105$/);
  assert.equal(JSON.stringify(base), before, 'mirrorCase never changes the match it is given');
});

test('odds that depend on the end are caught even when the dice keep the states equal', async () => {
  const base = await startMatch(99500, { league, pitch });
  const odds = (roll) => (m, w) => {
    m.ball.position[1] = w.y(100);
    roll(m.ball.position[1]);
  };
  assert.equal(
    mirrorCase(
      base,
      99500,
      odds(() => common.chance(0.2))
    ).difference,
    null
  );
  const chance = odds((y) => common.chance(y > 300 ? 0.3 : 0.2));
  assert.match(mirrorCase(base, 99500, chance).difference, /^draw 0 asked differently: /);
  const drawY = odds((y) => common.getRandomNumberY(0, y > 300 ? 10 : 12));
  assert.match(mirrorCase(base, 99500, drawY).difference, /^draw 0 asked differently: /);
});

test('a y off the 2^-20 grid is reported', async () => {
  const base = await startMatch(99500, { league, pitch });
  const offGrid = (m, w) => {
    m.kickOffTeam.players[2].currentPOS[1] = w.y(100.3);
  };
  assert.equal(
    mirrorCase(base, 99500, offGrid).difference,
    'off the grid: kickOffTeam.players[2].currentPOS[1] 100.3'
  );
});

test('an error inside a world surfaces and every hook is put back', async () => {
  const saved = hooks();
  const setup = () => common.getRandomNumberY(5, 1);
  await assert.rejects(lockstep(99500, { league, pitch, maxSteps: 10, setup }), /bad y bounds/);
  assert.deepEqual(hooks(), saved);
});

test('on engine 2.3.1 a mirrored pair reports its first difference as one line', async () => {
  const r = await lockstep(97000, { league, pitch, maxSteps: 600 });
  assert.match(r.difference, /^seed 97000: step \d+, .+$/); // 2.3.1 diverges within its first steps
});

test('the same call twice gives the same answer', async () => {
  const a = await lockstep(97001, { league, pitch, maxSteps: 400 });
  const b = await lockstep(97001, { league, pitch, maxSteps: 400 });
  assert.deepEqual(a, b);
});

test('reflectedDifference reflects y, turns the direction, skips half and the log', () => {
  const plain = { currentPOS: [1, 100], ball: { direction: 'north' }, half: 1, iterationLog: ['a'] };
  const mirrored = { currentPOS: [1, 500], ball: { direction: 'south' }, half: 2, iterationLog: ['b'] };
  assert.equal(reflectedDifference(plain, mirrored, 600), null);
  assert.equal(
    reflectedDifference(plain, { ...mirrored, currentPOS: [1, 501] }, 600),
    'currentPOS[1]: 100 against 99'
  );
  assert.equal(
    reflectedDifference(plain, { ...mirrored, ball: { direction: 'north' } }, 600),
    'ball.direction: north against south'
  );
  assert.equal(reflectedDifference({ intentPOS: [1, 100] }, { intentPOS: [1, 500 + 1e-10] }, 600), null);
  assert.match(
    reflectedDifference({ intentPOS: [1, 100] }, { intentPOS: [1, 500 + 1e-8] }, 600),
    /^intentPOS\[1\]: 100 against 99\.99/
  );
});

test('adapterPair on engine 2.3.1 reports a difference as one line and puts its hooks back', async () => {
  const saved = hooks();
  const input = {
    home: equalSquad(league, 'A'),
    away: equalSquad(league, 'B'),
    pitch,
    seed: 99500,
    homeFirst: true,
    neutral: true,
  };
  const r = await adapterPair(input);
  assert.match(r.difference, /^seed 99500: step \d+, .+$/);
  assert.deepEqual(hooks(), saved);
});

test('the CLI prints a line per seed and a SUMMARY last, and rejects a bad mode', () => {
  const run = (...args) =>
    spawnSync(process.execPath, ['scripts/mirror-lockstep.js', ...args], {
      cwd: path.join(__dirname, '..'),
      encoding: 'utf8',
    });
  const lines = run('equal', '1', '99500', '50').stdout.trim().split('\n');
  assert.equal(lines.length, 2);
  assert.ok(lines[0].startsWith('seed 99500: '), lines[0]);
  assert.ok(lines[1].startsWith('SUMMARY equal seeds 99500-99500: '), lines[1]);
  const bad = run('sideways', '1', '99500');
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /Usage/);
});
