const test = require('node:test');
const assert = require('node:assert/strict');
const { summarize, verdict, fatigue, matchStats, COUNTERS } = require('../lib/kickoff-design');

const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, msg + ': ' + a + ' vs ' + b);
// Slot-1 goal difference for each arm; shift moves a whole seed up or down.
const block = (seed, shift = 0, y = { fd: 2, fu: 0, sd: 1, su: -1 }) => [
  { seed, ko: 'first', mirror: false, score: [5, 5 - y.fd - shift] },
  { seed, ko: 'first', mirror: true, score: [5, 5 - y.fu - shift] },
  { seed, ko: 'second', mirror: false, score: [5, 5 - y.sd - shift] },
  { seed, ko: 'second', mirror: true, score: [5, 5 - y.su - shift] },
];
const iv = (low, high) => ({
  clustered: { mean: (low + high) / 2, se: (high - low) / 3.92, low, high, seeds: 500 },
});

test('known effects are recovered exactly', () => {
  const s = summarize([1, 2, 3, 4].flatMap((seed) => block(seed)));
  assert.equal(s.matches, 16);
  assert.equal(s.failures, 0);
  assert.equal(s.seeds, 4);
  for (const [name, want] of [
    ['slot', 0.5],
    ['openingKickoff', 1],
    ['direction', 2],
    ['interaction', 0],
  ]) {
    near(s.effects[name].perMatch.mean, want, name + ' per match');
    near(s.effects[name].clustered.mean, want, name + ' clustered');
  }
  near(s.effects.openingKickoff.clustered.se, 0, 'identical seeds have no spread');
  assert.deepEqual(
    s.arms.find((a) => a.ko === 'first' && a.mirror === false),
    { ko: 'first', mirror: false, matches: 4, meanGd: 2, wins: 4, draws: 0, losses: 0 }
  );
  const tilted = { fd: 3, fu: 0, sd: 1, su: 0 }; // ((3 - 1) - (0 - 0)) / 2 = 1
  const t = summarize([1, 2].flatMap((seed) => block(seed, 0, tilted)));
  near(t.effects.interaction.perMatch.mean, 1, 'interaction per match, halved');
  near(t.effects.interaction.clustered.mean, 1, 'interaction clustered, halved');
});

test('standard errors: clustered over seeds, per match over rows', () => {
  const s = summarize(
    [
      [1, 1],
      [2, -1],
      [3, 1],
      [4, -1],
    ].flatMap(([seed, shift]) => block(seed, shift))
  );
  near(s.effects.slot.clustered.mean, 0.5, 'slot mean');
  near(s.effects.slot.clustered.se, Math.sqrt(4 / 3) / 2, 'seed means 1.5, -0.5, 1.5, -0.5');
  near(s.effects.slot.clustered.low, 0.5 - (1.96 * Math.sqrt(4 / 3)) / 2, 'low');
  near(s.effects.openingKickoff.clustered.se, 0, 'a seed shift cancels inside a contrast');
  const ys = [1, -1, 1, -1].flatMap((shift) => [2 + shift, shift, 1 + shift, -1 + shift]);
  const mean = ys.reduce((a, b) => a + b, 0) / 16;
  near(
    s.effects.slot.perMatch.se,
    Math.sqrt(ys.reduce((a, b) => a + (b - mean) ** 2, 0) / 15 / 16),
    'per-match se'
  );
  assert.equal(s.effects.slot.perMatch.matches, 16);
});

test('a failed arm: counted, kept out of the clustered seeds, its good arms kept per match', () => {
  const rows = [1, 2, 3].flatMap((seed) => block(seed));
  rows[5] = { seed: 2, ko: 'first', mirror: true, error: 'Physics match timed out' };
  const s = summarize(rows);
  assert.equal(s.matches, 11);
  assert.equal(s.failures, 1);
  assert.equal(s.seeds, 2);
  assert.equal(s.effects.slot.clustered.seeds, 2);
  assert.equal(s.effects.slot.perMatch.matches, 11);
});

test('too few rows give null intervals and the more-seeds decision', () => {
  const s = summarize(block(1));
  assert.equal(s.effects.slot.clustered.se, null);
  assert.equal(s.effects.slot.clustered.low, null);
  assert.equal(s.verdict.decision, 'more-seeds');
  assert.deepEqual(
    s.verdict.effects.slot,
    { inside: false, precise: false, excludesZero: false },
    'a null interval sets no flag'
  );
  const empty = summarize([]);
  assert.equal(empty.verdict.decision, 'more-seeds');
  assert.equal(empty.effects.slot.perMatch.mean, null);
  assert.deepEqual(empty.tallies, {});
});

test('verdict rules in order', () => {
  const ok = iv(-0.1, 0.2);
  assert.equal(verdict({ slot: ok, openingKickoff: ok, direction: ok }).decision, 'balanced');
  assert.equal(
    verdict({ slot: iv(-0.4, 0.4), openingKickoff: ok, direction: ok }).decision,
    'more-seeds',
    'half-width 0.4'
  );
  assert.equal(
    verdict({ slot: iv(0.35, 0.75), openingKickoff: ok, direction: ok }).decision,
    'slot-outside-margin'
  );
  assert.equal(verdict({ slot: ok, openingKickoff: ok, direction: iv(0.2, 0.6) }).decision, 'review');
  assert.equal(
    verdict({ slot: iv(0.35, 0.75), openingKickoff: ok, direction: iv(0.2, 0.6) }).decision,
    'slot-outside-margin',
    'slot wins over review'
  );
  const v = verdict({ slot: iv(0.05, 0.45), openingKickoff: ok, direction: ok });
  assert.equal(v.decision, 'balanced', 'a real but small bias is inside the margin');
  assert.deepEqual(v.effects.slot, { inside: true, precise: true, excludesZero: true });
  assert.deepEqual([v.margin, v.maxHalfWidth], [0.5, 0.25]);
  assert.equal(
    verdict({ slot: iv(-0.5, -0.1), openingKickoff: ok, direction: ok }).decision,
    'slot-outside-margin',
    'the margin itself is outside'
  );
  assert.equal(
    verdict({ slot: iv(0.35, 0.75), openingKickoff: iv(-0.4, 0.4), direction: ok }).decision,
    'slot-outside-margin',
    'a precise slot failure is not held back by an imprecise contrast'
  );
  assert.equal(
    verdict({ slot: iv(-0.1, 0.2), openingKickoff: iv(-0.4, 0.4), direction: ok }).decision,
    'more-seeds',
    'a precise, inside slot still waits for the contrasts'
  );
});

test('tallies: per-slot means, relative difference, the 5% flag, missing counters', () => {
  const rows = block(1).map((r, i) => ({
    ...r,
    stats: { shots: [100, 94], saves: [2, i < 2 ? 2 : i === 2 ? undefined : null], territory: [0.51, 0.49] },
  }));
  const t = summarize(rows).tallies;
  near(t.shots.relative, 6 / 97, 'shots');
  assert.equal(t.shots.outside, true);
  near(t.saves.slot2, 1, 'a missing or null side counts as zero');
  assert.equal(t.territory.outside, false);
  assert.equal(t.passes, undefined, 'a counter no row carries is left out');
  assert.ok(Object.keys(t).every((k) => COUNTERS.includes(k)));
  assert.ok(Object.values(t).every((c) => [c.slot1, c.slot2, c.relative].every(Number.isFinite)));
  assert.deepEqual(summarize(block(1)).tallies, {});
});

test('fatigue contrast: full fitness minus the lower one', () => {
  const rows = [1, 2, 3, 4].flatMap((seed) => [
    { seed, slot1Fitness: 60, score: [4, 5] },
    { seed, slot1Fitness: 100, score: [5, 4 + (seed % 2)] },
  ]);
  rows.push({ seed: 5, slot1Fitness: 60, error: 'x' }, { seed: 5, slot1Fitness: 100, score: [5, 0] });
  const f = fatigue(rows);
  assert.equal(f.fitness, 60);
  assert.equal(f.matches, 9);
  assert.equal(f.failures, 1);
  assert.equal(f.seeds, 4);
  near(f.effect.clustered.mean, 1.5, 'seeds give 1, 2, 1, 2');
  near(f.effect.clustered.se, Math.sqrt(1 / 3) / 2, 'sd of 1, 2, 1, 2 over sqrt(4)');
  near(f.effect.perMatch.mean, (0 + 1 + 0 + 1 + 5) / 5 - -1, 'five full-fitness rows against four low ones');
  assert.equal(fatigue([]).fitness, null);
});

test('matchStats: per-slot sums, penalties by team, territory mean, missing values as zero', () => {
  const player = (stats) => ({ id: 'x', name: 'x', position: 'CM', stats });
  const result = {
    observedStats: [
      [
        player({ shots: { total: 3, on: 1 }, tackles: { total: 5, on: 2, fouls: 1 }, passes: { total: 10 } }),
        player({ saves: 2 }),
      ],
      [player({ shots: { total: 4, on: null } }), player({})],
    ],
    timeline: [
      { type: 'penalty', team: 'A' },
      { type: 'penalty', team: null },
      { type: 'shot_on', team: 'B' },
    ],
    territory: [],
  };
  assert.deepEqual(matchStats(result), {
    shots: [3, 4],
    shotsOn: [1, 0],
    tackles: [5, 0],
    tacklesWon: [2, 0],
    fouls: [1, 0],
    passes: [10, 0],
    saves: [2, 0],
    penalties: [1, 0],
  });
  assert.equal(
    matchStats({ observedStats: result.observedStats, timeline: [] }).territory,
    undefined,
    'no territory list, no counter'
  );
  const t = matchStats({
    ...result,
    territory: [{ homeTerritory: 0.6 }, { homeTerritory: 0.4 }, { homeTerritory: 0.5 }],
  }).territory;
  near(t[0], 0.5, 'territory mean');
  near(t[1], 0.5, 'territory complement');
});
