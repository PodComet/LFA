// Mirrored replays of the raw engine (spec 7.2): from the kick-off, from thirty restarts the engine builds in
// each world, and from 150 scattered states. A difference is a one-sided site the rule checks missed.
const test = require('node:test');
const assert = require('node:assert/strict');
const { lockstep } = require('../scripts/mirror-lockstep');
const { mulberry32 } = require('../lib/faces');
const { scatter, restarts } = require('./helpers/end-symmetry');
const league = require('./fixtures/runtime/league.json');
const pitch = require('./fixtures/runtime/pitch.json');

const FEATURES = {
  'a throw-in': /^Throw in to - /,
  'a goal kick': /^Goal Kick to - /,
  'a through ball': /^through ball target: /,
};

// The seeds were pinned for reaching all three features inside their step count; after any engine change the
// same seed plays a different match, so the guard says when to pick another.
async function fromKickOff(seed, squads, maxSteps) {
  const seen = new Set();
  const observe = (m) => {
    for (const line of m.iterationLog) {
      for (const [feature, pattern] of Object.entries(FEATURES)) if (pattern.test(line)) seen.add(feature);
    }
  };
  const r = await lockstep(seed, { league, pitch, squads, maxSteps, observe });
  assert.equal(r.difference, null);
  assert.equal(r.steps, maxSteps, `seed ${seed} stopped at step ${r.steps}: pick another seed`);
  for (const feature of Object.keys(FEATURES)) {
    assert.ok(seen.has(feature), `seed ${seed} no longer reaches ${feature}: pick another seed`);
  }
}

test('from the kick-off: equal squads, seed 99523, 1,000 steps / seed 99503, 3,000 steps / real squads, seed 99500, 3,000 steps', async () => {
  await fromKickOff(99523, 'equal', 1000);
  await fromKickOff(99503, 'equal', 3000);
  await fromKickOff(99500, 'real', 3000);
});

// What a setup built, read from world A's state: `<slot>: <kind>`.
function built(m) {
  const slot = m.ball.withTeam === m.kickOffTeam.teamID ? 'kickOffTeam' : 'secondTeam';
  const holder = m[slot].players.find((p) => p.hasBall);
  if (holder?.action === 'penalty') return `${slot}: penalty`;
  if (m.ball.restart === 'freeKick') return `${slot}: free kick`;
  const line = m.iterationLog.at(-1);
  const kind = [
    ['throw-in', /^Throw in to - /],
    ['corner', /^Corner to - /],
    ['goal kick', /^Goal Kick to - /],
  ].find(([, pattern]) => pattern.test(line));
  return `${slot}: ${kind ? kind[0] : line}`;
}

test('thirty restarts, each built by the engine in its own world, then 100 steps', async () => {
  const list = restarts();
  assert.equal(list.length, 30);
  for (const [i, { name, setup }] of list.entries()) {
    const r = await lockstep(99500 + i, {
      league,
      pitch,
      setup: (m, w) => {
        setup(m, w);
        return built(m);
      },
      maxSteps: 100,
    });
    assert.equal(r.difference, null, name);
    assert.equal(r.steps, 100, name);
    assert.equal(r.returned[0], name.split(',')[0], `${name} built as ${r.returned[0]}`);
  }
});

test('150 scattered states at mixed speeds, some on grid fractions, 60 steps each', async () => {
  const placed = { fractional: 0, outfield: 0, speeds: new Set() };
  for (let i = 0; i < 150; i++) {
    const setup = (m, w) => {
      scatter(m, w, mulberry32(99500 + i), { fractions: i % 3 === 0 });
      if (w.mirrored) return;
      for (const p of [...m.kickOffTeam.players, ...m.secondTeam.players]) {
        placed.speeds.add(p.skill.speed);
        if (Number.isInteger(p.currentPOS[1])) continue;
        placed.fractional++;
        if (p.position !== 'GK') placed.outfield++;
      }
    };
    const r = await lockstep(99500 + i, { league, pitch, setup, maxSteps: 60 });
    assert.equal(r.difference, null);
    assert.equal(r.steps, 60, `state ${i}`);
  }
  assert.ok(placed.outfield > 0 && placed.fractional > placed.outfield, JSON.stringify(placed));
  assert.equal(placed.speeds.size, 4);
});
