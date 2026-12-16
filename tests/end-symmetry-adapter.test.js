// What the adapter records (spec 6.4, 7.2): tenths of y, heat-map rows, and two complete matches through
// runEngineMatch, each played plain and mirrored and compared after every step and on the finished result.
const test = require('node:test');
const assert = require('node:assert/strict');
const engine = require('../engine/engine');
const common = require('../engine/lib/common');
const { point } = require('../lib/engine-match');
const { createTelemetry } = require('../lib/telemetry');
const { squads, adapterPair } = require('../scripts/mirror-lockstep');
const league = require('./fixtures/runtime/league.json');
const pitch = require('./fixtures/runtime/pitch.json');

test('recorded tenths mirror: point rounds y alike from both ends', () => {
  // Compared in tenth units: 600 - 499.7 is 100.30000000000001 in floats.
  const tenths = (y) => Math.round(point([7, y])[1] * 10);
  let halves = 0;
  for (let k = -200; k <= 12200; k++) {
    const y = k / 20;
    halves += Number.isInteger(y * 10 - 0.5) ? 1 : 0;
    assert.equal(tenths(600 - y), 6000 - tenths(y), `y ${y}`);
  }
  assert.ok(halves > 1000, 'the sweep reached the exact halves');
});

// One sample with every player on a row line, and its reflection.
function heatGrids(homeAttacksDown, reflect) {
  const tel = createTelemetry(pitch, true, homeAttacksDown);
  const team = (name, ks) => ({
    players: ks.map((k, i) => {
      const y = 50 * k;
      return { name: `${name}${i}`, currentPOS: [10 + 60 * i, reflect ? 600 - y : y] };
    }),
  });
  tel.sample(
    {
      kickOffTeam: team('h', [0, 1, 6, 7, 11, 12]),
      secondTeam: team('a', [12, 11, 6, 5, 1, 0]),
      ball: { position: [200, 300] },
    },
    1
  );
  return tel.result().heatmaps;
}

test('heat-map rows: a player on a row line counts on his own goal side', () => {
  const plain = heatGrids(true, false);
  const mirrored = heatGrids(false, true);
  const turned = (g) => Array.from({ length: 12 }, (_, r) => g.slice((11 - r) * 8, (12 - r) * 8)).flat();
  let counted = 0;
  for (const side of [0, 1]) {
    assert.deepEqual(Object.keys(plain[side]), Object.keys(mirrored[side]));
    for (const name of Object.keys(plain[side])) {
      assert.deepEqual(turned(mirrored[side][name]), plain[side][name], `side ${side} ${name}`);
      counted += plain[side][name].reduce((a, b) => a + b, 0);
    }
  }
  assert.equal(counted, 12);
});

const originals = () => [Math.random, engine.playIteration, common.getRandomNumberY, common.chance];

async function pinned(seed, kind, options) {
  const saved = originals();
  const [home, away] = squads(seed, league, kind);
  const r = await adapterPair({ home, away, pitch, seed, ...options });
  assert.equal(r.difference, null);
  assert.deepEqual(originals(), saved);
  assert.ok(
    r.results[0].timeline.some((e) => e.type === 'sub'),
    `seed ${seed} no longer shows a substitution: pick another seed`
  );
  assert.ok(r.steps > 1000, `seed ${seed} no longer plays a full match: pick another seed`);
}

test('real squads, coin, home advantage and momentum: seed 99883 through runEngineMatch', async () => {
  await pinned(99883, 'real', { momentum: [0.03, -0.02] });
});

test('equal squads: seed 99534 through runEngineMatch', async () => {
  await pinned(99534, 'equal', { homeFirst: true, neutral: true });
});
