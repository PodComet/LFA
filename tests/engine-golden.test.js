const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { engineChild } = require('../lib/web-simulation');
const { ENGINE_VERSION } = require('../lib/engine-match');
const { equalSquad } = require('../lib/calibration-squad');
const league = require('./fixtures/runtime/league.json');
const pitch = require('./fixtures/runtime/pitch.json');

const ROOT = path.join(__dirname, '..');
const FILE = path.join(__dirname, 'fixtures', 'engine-golden.json');
const SEEDS = [95000, 95001, 95002];
const input = (seed) => ({
  home: equalSquad(league, 'A'),
  away: equalSquad(league, 'B'),
  pitch,
  seed,
  homeFirst: true,
  neutral: true,
});
// Spec 1.6: score, goalEvents and iterations reproduce; the goal traces are pinned by a digest (they are large).
const outcome = (m) => ({
  score: m.score,
  iterations: m.iterations,
  goalEvents: m.goalEvents,
  tracesDigest: crypto.createHash('sha256').update(JSON.stringify(m.goalTraces)).digest('hex'),
});

test('equalSquad builds the same squad the physics calibration uses', () => {
  const a = equalSquad(league, 'A', { saving: 90 });
  assert.equal(a.name, 'A');
  assert.equal(a.id, 'calibration-A');
  assert.equal(a.coach, null);
  assert.ok(a.players.length >= 8);
  assert.ok(
    a.players.every(
      (p, i) => p.id === 'A-' + i && p.name === 'A Player ' + i && p.fitness === 100 && p.injured === false
    )
  );
  assert.ok(
    a.players.every((p) =>
      Object.entries(p.skill).every(([k, v]) => v === (p.position === 'GK' && k === 'saving' ? '90' : '70'))
    )
  );
  assert.equal(equalSquad(league, 'B', { fitness: 60 }).players[3].fitness, 60);
  assert.notEqual(
    equalSquad(league, 'A').players,
    equalSquad(league, 'A').players,
    'a fresh clone each call'
  );
});

test('seeded outcomes and the engine version move together', async () => {
  const matches = await Promise.all(SEEDS.map((seed) => engineChild(input(seed), { root: ROOT })));
  for (const m of matches) assert.equal(m.engineVersion, ENGINE_VERSION);
  const got = matches.map(outcome);
  const stored = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : null;
  if (process.env.LFA_UPDATE_GOLDEN === '1') {
    const changed = stored && JSON.stringify(stored.cases) !== JSON.stringify(got);
    assert.ok(
      !(changed && stored.engineVersion === ENGINE_VERSION),
      'Seeded outcomes changed: bump ENGINE_VERSION in lib/engine-match.js before updating the golden file'
    );
    fs.writeFileSync(
      FILE,
      JSON.stringify({ engineVersion: ENGINE_VERSION, seeds: SEEDS, cases: got }, null, 2) + '\n'
    );
    return;
  }
  assert.ok(stored, 'tests/fixtures/engine-golden.json is missing: run once with LFA_UPDATE_GOLDEN=1');
  assert.equal(
    ENGINE_VERSION,
    stored.engineVersion,
    'the engine version changed without new golden outcomes'
  );
  assert.deepEqual(got, stored.cases, 'seeded outcomes changed without an engine version bump');
});
