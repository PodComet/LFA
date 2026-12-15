const test = require('node:test');
const assert = require('node:assert/strict');
const { lockstep } = require('../scripts/mirror-lockstep');
const league = require('./fixtures/runtime/league.json');
const pitch = require('./fixtures/runtime/pitch.json');

test('two unmirrored engines from one seed never diverge, and Math.random is put back', async () => {
  const random = Math.random;
  const r = await lockstep(97000, { league, pitch, maxIterations: 600, mirror: false });
  assert.deepEqual(
    { seed: r.seed, divergedAt: r.divergedAt, field: r.field, values: r.values },
    { seed: 97000, divergedAt: null, field: null, values: null }
  );
  assert.ok(r.iterations >= 1 && r.iterations <= 600);
  assert.equal(Math.random, random);
});

test('a mirrored pair reports its first divergence with both values, or none within the cap', async () => {
  const r = await lockstep(97000, { league, pitch, maxIterations: 600 });
  if (r.divergedAt === null) return assert.equal(r.values, null);
  assert.ok(Number.isInteger(r.divergedAt) && r.divergedAt >= 1 && r.divergedAt <= 600);
  assert.match(r.field, /^(score|ball|possession|player [12] \d)$/);
  assert.notDeepEqual(r.values.plain, r.values.mirrored, 'the reported values are the ones that differ');
});

test('the same call twice gives the same answer', async () => {
  const a = await lockstep(97001, { league, pitch, maxIterations: 400 });
  const b = await lockstep(97001, { league, pitch, maxIterations: 400 });
  assert.deepEqual(a, b);
});
