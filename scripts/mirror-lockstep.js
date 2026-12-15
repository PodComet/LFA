// Mirror lockstep: the first iteration where a mirrored match stops being a reflection of the plain one (spec 3.1).
//
// Usage: node scripts/mirror-lockstep.js [count=20] [seedStart=97000] [maxIterations=20000]
//
// Per seed two engines between equal squads from the fixture league, one reflected top to bottom by
// engine/lib/mirror.js, are stepped in turn and compared after every iteration on unrounded state
// (score, ball, possession, players; numbers equal within 1e-6). Stdout only: nothing is written.
// Requiring simulate.js for prepareTeam reads data/config.json and data/pitch.json at load, read-only.

const path = require('path');
const engine = require('../engine/engine');
const { mirrorMatch } = require('../engine/lib/mirror');
const { prepareTeam } = require('../simulate');
const { mulberry32 } = require('../lib/faces');
const { equalSquad } = require('../lib/calibration-squad');

const TOLERANCE = 1e-6;

function view(match, reflect, height) {
  const point = (p) => [p[0], reflect ? height - p[1] : p[1], ...p.slice(2)];
  return {
    score: [match.kickOffTeamStatistics.goals, match.secondTeamStatistics.goals],
    ball: point(match.ball.position),
    possession: match.ball.withTeam,
    players: [match.kickOffTeam, match.secondTeam].map((team) =>
      team.players.map((p) =>
        p.currentPOS[0] === 'NP' ? 'NP' : [...point(p.currentPOS).slice(0, 2), p.hasBall]
      )
    ),
  };
}

function same(a, b) {
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) <= TOLERANCE;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => same(v, b[i]));
  return a === b;
}

function firstDifference(a, b) {
  for (const field of ['score', 'ball', 'possession']) if (!same(a[field], b[field])) return field;
  for (let s = 0; s < 2; s++) {
    for (let i = 0; i < Math.max(a.players[s].length, b.players[s].length); i++) {
      if (!same(a.players[s][i], b.players[s][i])) return 'player ' + (s + 1) + ' ' + i;
    }
  }
  return null;
}

function pick(v, field) {
  const player = /^player (\d) (\d+)$/.exec(field);
  return player ? v.players[player[1] - 1][player[2]] : v[field];
}

// Two engines from one seed, one reflected top to bottom, stepped in turn. Each owns its random stream:
// Math.random is swapped before every call. Both engine functions run synchronously inside their async
// wrapper, so nothing else can draw in between. A locator for the first reflection asymmetry: it has no
// substitutions and none of the match-ending rules, so it is not a match simulator.
async function lockstep(seed, { league, pitch, maxIterations = 20000, mirror = true }) {
  const original = Math.random;
  const streams = [mulberry32(seed), mulberry32(seed)];
  const height = pitch.pitchHeight;
  try {
    const matches = [];
    for (const stream of streams) {
      Math.random = stream;
      matches.push(
        await engine.initiateGame(
          prepareTeam(equalSquad(league, 'A')).engineTeam,
          prepareTeam(equalSquad(league, 'B')).engineTeam,
          pitch
        )
      );
    }
    if (height !== matches[0].pitchSize[1]) throw new Error('pitchHeight and pitchSize[1] disagree');
    if (mirror) mirrorMatch(matches[1]);
    for (let i = 1; i <= maxIterations; i++) {
      for (const k of [0, 1]) {
        Math.random = streams[k];
        matches[k] = await engine.playIteration(matches[k]);
      }
      const a = view(matches[0], false, height);
      const b = view(matches[1], mirror, height);
      const field = firstDifference(a, b);
      if (field) {
        return {
          seed,
          divergedAt: i,
          iterations: i,
          field,
          values: { plain: pick(a, field), mirrored: pick(b, field) },
        };
      }
      if (Math.max(matches[0].kickOffTeamStatistics.goals, matches[0].secondTeamStatistics.goals) >= 5) {
        return { seed, divergedAt: null, iterations: i, field: null, values: null };
      }
    }
    return { seed, divergedAt: null, iterations: maxIterations, field: null, values: null };
  } finally {
    Math.random = original;
  }
}

module.exports = { lockstep };

if (require.main === module) {
  (async () => {
    const [count = 20, seedStart = 97000, maxIterations = 20000] = process.argv.slice(2).map(Number);
    if (![count, seedStart, maxIterations].every(Number.isInteger) || count < 1 || maxIterations < 1) {
      throw new Error(
        'Usage: node scripts/mirror-lockstep.js [count=20] [seedStart=97000] [maxIterations=20000]'
      );
    }
    const fixtures = path.join(__dirname, '..', 'tests', 'fixtures', 'runtime');
    const league = require(path.join(fixtures, 'league.json'));
    const pitch = require(path.join(fixtures, 'pitch.json'));
    const show = (v) => JSON.stringify(v).replace(/,/g, ', ');
    const diverged = [];
    const kinds = {};
    for (let seed = seedStart; seed < seedStart + count; seed++) {
      const r = await lockstep(seed, { league, pitch, maxIterations });
      if (r.divergedAt === null) {
        console.log(`seed ${seed}: no divergence in ${r.iterations} iterations`);
        continue;
      }
      diverged.push(r.divergedAt);
      const kind = r.field.split(' ')[0];
      kinds[kind] = (kinds[kind] || 0) + 1;
      console.log(
        `seed ${seed}: first divergence at iteration ${r.divergedAt} ` +
          `(${r.field}: plain ${show(r.values.plain)}, mirrored ${show(r.values.mirrored)})`
      );
    }
    diverged.sort((x, y) => x - y);
    const mid = diverged.length >> 1;
    const median = !diverged.length
      ? 'n/a'
      : diverged.length % 2
        ? diverged[mid]
        : (diverged[mid - 1] + diverged[mid]) / 2;
    const fields = Object.entries(kinds)
      .map(([k, n]) => k + ' ' + n)
      .join(', ');
    console.log(
      `${diverged.length} of ${count} seeds diverged within ${maxIterations} iterations; ` +
        `median first divergence ${median}; first fields: ${fields || 'none'}`
    );
  })().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
}
