// Mirrored replay (spec 7.1): two worlds from one seed and squads, world B reflected top to bottom by
// engine/lib/mirror.js (through the adapter: mirrorPitch) and drawing along the pitch from the other bound,
// compared after every step on the draws asked, the Math.random call counts, the 2^-20 grid and the whole
// state. A difference is one line: the seed, the step and the first differing path.
//
// Usage: node scripts/mirror-lockstep.js <equal|real|varied|adapter|adapter:NAME> <count> <seedStart> [maxSteps=150000]
//
// One line per seed, then SUMMARY; exit code 1 if any seed differs. Adapter modes play whole matches through
// lib/engine-match.js (maxSteps is their maxIterations), cycling CONFIGS by seed % 5. Stdout only: nothing is
// written. Requiring simulate.js for prepareTeam reads data/config.json and data/pitch.json at load, read-only.

const path = require('path');
const v8 = require('v8');
const engine = require('../engine/engine');
const common = require('../engine/lib/common');
const { mirrorMatch } = require('../engine/lib/mirror');
const { prepareTeam } = require('../simulate');
const { runEngineMatch } = require('../lib/engine-match');
const { mulberry32 } = require('../lib/faces');
const { equalSquad } = require('../lib/calibration-squad');

const GRID = 1048576; // 2^20
const POINT_KEYS = new Set(['currentPOS', 'originPOS', 'position', 'ballIntended']);

// The relabelled draw: the value counted from the other bound, computed here. It must never call the engine's
// draw and reflect the result, or a one-sided draw would hold.
function complementY(min, max) {
  const a = common.roundY(min);
  const b = common.roundY(max);
  if (!Number.isInteger(a) || !Number.isInteger(b) || b < a) throw new Error(`bad y bounds ${min} ${max}`);
  return b - Math.floor(Math.random() * (b - a + 1));
}

function squads(seed, league, kind) {
  if (kind === 'real') {
    const teams = league.teams.filter(
      (t) => t.players.length >= 8 && t.players.some((p) => p.position === 'GK')
    );
    const n = teams.length;
    const a = seed % n;
    const b = (a + 1 + (Math.floor(seed / n) % (n - 1))) % n;
    return [structuredClone(teams[a]), structuredClone(teams[b])];
  }
  const pair = [equalSquad(league, 'A'), equalSquad(league, 'B')];
  if (kind === 'equal') return pair;
  if (kind !== 'varied') throw new Error(`unknown squads ${kind}`);
  const r = mulberry32(seed);
  for (const team of pair) {
    for (const p of team.players) {
      for (const key of Object.keys(p.skill)) p.skill[key] = String(1 + Math.floor(r() * 99));
      p.height = 160 + Math.floor(r() * 45);
      if (seed % 2) p.fitness = 25 + Math.floor(r() * 76);
    }
  }
  return pair;
}

// initiateGame is synchronous inside its async wrapper, so Math.random is put back before anything awaits.
async function startMatch(seed, { league, pitch, squads: kind = 'equal' }) {
  const teams = squads(seed, league, kind);
  const saved = Math.random;
  Math.random = mulberry32(seed);
  let started;
  try {
    started = engine.initiateGame(...teams.map((t) => prepareTeam(t).engineTeam), pitch);
  } finally {
    Math.random = saved;
  }
  return started;
}

const world = (mirrored, height) => ({ mirrored, height, y: (v) => (mirrored ? height - v : v) });

// Installs one world's hooks: Math.random counts calls to the world's generator, the three draw helpers record
// what they are asked, and in world B the y draw is complementY. Returns the function that puts them back.
function install(w, random, log) {
  const saved = [Math.random, common.getRandomNumber, common.getRandomNumberY, common.chance];
  const [, getRandomNumber, getRandomNumberY, chance] = saved;
  const drawY = w.mirrored ? complementY : getRandomNumberY;
  Math.random = () => {
    log.calls++;
    return random();
  };
  common.getRandomNumber = (min, max) => {
    log.trace.push(['R', min, max]);
    return getRandomNumber(min, max);
  };
  common.getRandomNumberY = (min, max) => {
    log.trace.push(['Y', common.roundY(max) - common.roundY(min) + 1]);
    return drawY(min, max);
  };
  common.chance = (p) => {
    log.trace.push(['P', p]);
    return chance(p);
  };
  return () => {
    [Math.random, common.getRandomNumber, common.getRandomNumberY, common.chance] = saved;
  };
}

function inWorld(w, random, fn) {
  const log = { trace: [], calls: 0 };
  const restore = install(w, random, log);
  try {
    return { value: fn(), ...log };
  } finally {
    restore();
  }
}

const same = (a, b) => a === b || (a !== a && b !== b); // NaN in both worlds is the same NaN
const show = (v) => (typeof v === 'object' && v !== null ? JSON.stringify(v).slice(0, 200) : String(v));
const at = (where, a, b) => `${where}: ${show(a)} against ${show(b)}`;
const child = (where, key) =>
  /^[A-Za-z_$][\w$]*$/.test(key) ? (where ? `${where}.${key}` : key) : `${where}[${JSON.stringify(key)}]`;
const turn = (direction) => direction.replace(/north|south/g, (s) => (s === 'north' ? 'south' : 'north'));

// The first path where a and b differ, dotted from the root; rule(a, b, where, key) may decide a node first.
function walk(a, b, where, key, rule) {
  const decided = rule(a, b, where, key);
  if (decided !== undefined) return decided;
  const objects = [a, b].filter((v) => typeof v === 'object' && v !== null).length;
  if (objects < 2 || Array.isArray(a) !== Array.isArray(b)) return same(a, b) ? null : at(where, a, b);
  if (Array.isArray(a)) {
    if (a.length !== b.length) return at(`${where}.length`, a.length, b.length);
    for (let i = 0; i < a.length; i++) {
      const d = walk(a[i], b[i], `${where}[${i}]`, null, rule);
      if (d) return d;
    }
    return null;
  }
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const d = walk(a[k], b[k], child(where, k), k, rule);
    if (d) return d;
  }
  return null;
}

// x and the rest equal, y through reflect; tolerance 0 for stored positions, 1e-9 for intentPOS.
function pointDifference(a, b, where, reflect, tolerance) {
  const r = Array.isArray(b) ? [b[0], reflect(b[1]), ...b.slice(2)] : b;
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length)
    return same(a, b) ? null : at(where, a, r);
  for (let i = 0; i < a.length; i++) {
    const close = typeof a[i] === 'number' && typeof r[i] === 'number' && Math.abs(a[i] - r[i]) <= tolerance;
    if (!same(a[i], r[i]) && !close) return at(`${where}[${i}]`, a[i], r[i]);
  }
  return null;
}

// Spec 7.1: positions reflected exactly, intentPOS within 1e-9, ball.direction turned, half and the log
// skipped, everything else equal. Without reflection (the control) nothing is reflected.
function stateRule(height, reflected) {
  const y = (v) => (reflected && typeof v === 'number' ? height - v : v);
  return (a, b, where, key) => {
    if (key === 'half' || key === 'iterationLog') return null;
    if (key === 'intentPOS') return pointDifference(a, b, where, y, 1e-9);
    if (POINT_KEYS.has(key) && Array.isArray(a)) return pointDifference(a, b, where, y, 0);
    if (key === 'ballOverIterations' && Array.isArray(a) && Array.isArray(b)) {
      if (a.length !== b.length) return at(`${where}.length`, a.length, b.length);
      for (let i = 0; i < a.length; i++) {
        const d = pointDifference(a[i], b[i], `${where}[${i}]`, y, 0);
        if (d) return d;
      }
      return null;
    }
    if (reflected && where === 'ball.direction' && typeof b === 'string') {
      return same(a, turn(b)) ? null : at(where, a, turn(b));
    }
    return undefined;
  };
}

function reflectedDifference(plain, mirrored, height) {
  return walk(plain, mirrored, '', null, stateRule(height, true));
}

// The first stored y that is not a multiple of 2^-20 (intentPOS is not claimed to be on the grid).
function offGrid(v, where, key) {
  if (typeof v !== 'object' || v === null || ['half', 'iterationLog', 'intentPOS'].includes(key)) return null;
  if (Array.isArray(v) && (POINT_KEYS.has(key) || key === 'ballOverIterations')) {
    const points = key === 'ballOverIterations' ? v.map((p, i) => [p, `${where}[${i}]`]) : [[v, where]];
    for (const [p, spot] of points) {
      if (Array.isArray(p) && typeof p[1] === 'number' && !Number.isInteger(p[1] * GRID)) {
        return `off the grid: ${spot}[1] ${p[1]}`;
      }
    }
    return null;
  }
  const entries = Array.isArray(v)
    ? v.map((x, i) => [x, `${where}[${i}]`, null])
    : Object.keys(v).map((k) => [v[k], child(where, k), k]);
  for (const [x, w, k] of entries) {
    const d = offGrid(x, w, k);
    if (d) return d;
  }
  return null;
}

// What two worlds asked of the dice ({ trace, calls }): every draw entry by entry, then the Math.random calls.
function askedDifference(a, b) {
  const entry = (e) => (e ? e.map(String).join(' ') : 'nothing');
  for (let j = 0; j < Math.max(a.trace.length, b.trace.length); j++) {
    const [x, y] = [a.trace[j], b.trace[j]];
    if (!x || !y || x.length !== y.length || x.some((v, i) => !same(v, y[i]))) {
      return `draw ${j} asked differently: ${entry(x)} against ${entry(y)}`;
    }
  }
  return a.calls === b.calls ? null : `Math.random calls ${a.calls} against ${b.calls}`;
}

// One step of two worlds ({ trace, calls, state }), checked in order: draws asked, Math.random calls, grid, state.
// The grid is what makes a reflection exact, so the control (nothing reflected) does not check it: 2.3.1 moves
// a keeper off the grid in its first step.
function stepDifference(a, b, height, reflected) {
  return (
    askedDifference(a, b) ||
    (reflected && offGrid(a.state, '', null)) ||
    walk(a.state, b.state, '', null, stateRule(height, reflected))
  );
}

// act and setup must finish inside their world: anything after an await would run unhooked, after the
// comparison, and a one-sided draw there would read as held.
function synchronous(value, what) {
  if (value && typeof value.then === 'function')
    throw new Error(`${what} must be synchronous: it returned a promise`);
  return value;
}

function mirrorCase(match, dice, act) {
  const height = match.pitchSize[1];
  const runs = [false, true].map((mirrored) => {
    const m = structuredClone(match);
    if (mirrored) mirrorMatch(m);
    const w = world(mirrored, height);
    const random = typeof dice === 'function' ? dice() : mulberry32(dice);
    return { ...inWorld(w, random, () => synchronous(act(m, w), 'act')), state: m };
  });
  // returned is not compared here: a caller that tests a returned value compares it itself.
  return { difference: stepDifference(runs[0], runs[1], height, true), returned: runs.map((r) => r.value) };
}

const goals = (m) => Math.max(m.kickOffTeamStatistics.goals, m.secondTeamStatistics.goals);

// The raw engine's playIteration is synchronous inside its async wrapper: each world's hooks are put back
// when the call returns, before its promise is awaited.
async function lockstep(
  seed,
  { league, pitch, squads: kind = 'equal', mirror = true, setup, observe, maxSteps = 20000, untilGoals = 5 }
) {
  const height = pitch.pitchHeight;
  const worlds = [world(false, height), world(mirror, height)];
  const randoms = [mulberry32(seed), mulberry32(seed)];
  const matches = [];
  for (const w of worlds) {
    const m = await startMatch(seed, { league, pitch, squads: kind });
    if (m.pitchSize[1] !== height) throw new Error('pitchHeight and pitchSize[1] disagree');
    if (w.mirrored) mirrorMatch(m);
    matches.push(m);
  }
  const compare = (runs, n) => {
    const d = stepDifference(runs[0], runs[1], height, mirror);
    return d && `seed ${seed}: step ${n}, ${d}`;
  };
  const zero = [0, 1].map((k) => ({
    ...inWorld(worlds[k], randoms[k], () => synchronous(setup?.(matches[k], worlds[k]), 'setup')),
    state: matches[k],
  }));
  const returned = zero.map((r) => r.value);
  let difference = compare(zero, 0);
  let steps = 0;
  while (!difference && steps < maxSteps && goals(matches[0]) < untilGoals) {
    steps++;
    const runs = [];
    for (const k of [0, 1]) {
      const run = inWorld(worlds[k], randoms[k], () => engine.playIteration(matches[k]));
      matches[k] = await run.value;
      runs.push({ ...run, state: matches[k] });
    }
    difference = compare(runs, steps);
    if (!difference && observe) observe(matches[0], steps);
  }
  return { seed, steps, difference, returned };
}

// What the adapter path records per step: the fields the rules cover, never the whole match.
const player = (p) => ({
  name: p.name,
  currentPOS: p.currentPOS,
  originPOS: p.originPOS,
  intentPOS: p.intentPOS,
  hasBall: p.hasBall,
  fitness: p.fitness,
});
const view = (m) => ({
  kickOffTeamStatistics: { goals: m.kickOffTeamStatistics.goals },
  secondTeamStatistics: { goals: m.secondTeamStatistics.goals },
  ball: {
    position: m.ball.position,
    withTeam: m.ball.withTeam,
    Player: m.ball.Player,
    direction: m.ball.direction,
    ballOverIterations: m.ball.ballOverIterations,
  },
  ballIntended: m.ballIntended,
  kickOffTeam: { players: m.kickOffTeam.players.map(player) },
  secondTeam: { players: m.secondTeam.players.map(player) },
});

// One whole match through the adapter. Its hooks stay installed for the whole awaited match (a synchronous
// try/finally would remove them after the first step); onStep sees each step's view with the draws asked and
// the Math.random calls made since the step before, runEngineMatch's own draws included; tail holds the draws
// made after the last step.
async function playAdapter(input, w, onStep) {
  const log = { trace: [], calls: 0 };
  const play = engine.playIteration;
  const restore = install(w, mulberry32(input.seed), log);
  let steps = 0;
  try {
    engine.playIteration = async (m) => {
      const out = await play(m);
      const record = { trace: log.trace, calls: log.calls, state: view(out) };
      log.trace = [];
      log.calls = 0;
      onStep(record, ++steps);
      return out;
    };
    const result = await runEngineMatch(w.mirrored ? { ...input, mirrorPitch: true } : input);
    return { result, steps, tail: { trace: log.trace, calls: log.calls } };
  } finally {
    engine.playIteration = play;
    restore();
  }
}

// The finished results as mirror images: timeline y and goal-trace points reflected, heat-map rows turned over
// (row r against row 11 - r), homeAttacksDown flipped, recorded tenths and territory within 1e-9 (a tenth is
// not exact in binary: 600 - 499.7 !== 100.3), everything else equal.
const TOLERANT =
  /^results\.(timeline\[\d+\]\.y|goalTraces\[\d+\]\.frames\[\d+\]\.(ball|ko\[\d+\]|st\[\d+\])\[1\]|territory\[\d+\]\.homeTerritory)$/;
function resultDifference(a, b, height) {
  const y = (v) => (typeof v === 'number' ? height - v : v);
  const point = (p) => (Array.isArray(p) ? [p[0], y(p[1]), ...p.slice(2)] : p);
  const rows = (g) =>
    Array.isArray(g) && g.length === 96 ? g.map((_, i) => g[(11 - (i >> 3)) * 8 + (i & 7)]) : g;
  const reflected = {
    ...b,
    homeAttacksDown: !b.homeAttacksDown,
    timeline: b.timeline?.map((e) => ('y' in e ? { ...e, y: y(e.y) } : e)),
    goalTraces: b.goalTraces?.map((t) => ({
      ...t,
      frames: t.frames?.map((f) => ({
        ...f,
        ball: point(f.ball),
        ko: f.ko?.map(point),
        st: f.st?.map(point),
      })),
    })),
    heatmaps: b.heatmaps?.map((side) =>
      Object.fromEntries(Object.entries(side).map(([n, g]) => [n, rows(g)]))
    ),
  };
  return walk(a, reflected, 'results', null, (u, v, where) =>
    TOLERANT.test(where) && typeof u === 'number' && typeof v === 'number' && Math.abs(u - v) <= 1e-9
      ? null
      : undefined
  );
}

// Plays input plain, recording each step serialized (one compact view per step, never two whole matches),
// then mirrored, comparing step by step; stops at the first difference by throwing a private sentinel.
async function adapterPair(input) {
  const height = input.pitch.pitchHeight;
  const records = [];
  const plain = await playAdapter(input, world(false, height), (record) =>
    records.push(v8.serialize(record))
  );
  const stop = new Error('stopped at the first difference');
  let difference = null;
  let steps = plain.steps;
  let mirrored = null;
  try {
    mirrored = await playAdapter(input, world(true, height), (record, n) => {
      const d =
        n <= records.length
          ? stepDifference(v8.deserialize(records[n - 1]), record, height, true)
          : `results.iterations: ${plain.steps} against more than ${plain.steps}`;
      records[n - 1] = undefined;
      if (!d) return;
      difference = `seed ${input.seed}: step ${n}, ${d}`;
      steps = n;
      throw stop;
    });
  } catch (e) {
    if (e !== stop) throw e;
  }
  if (!difference) {
    const d =
      askedDifference(plain.tail, mirrored.tail) || resultDifference(plain.result, mirrored.result, height);
    if (d) difference = `seed ${input.seed}: step ${plain.steps}, ${d}`;
  }
  return { seed: input.seed, steps, difference, results: [plain.result, mirrored && mirrored.result] };
}

const CONFIGS = {
  equal: ['equal', { homeFirst: true, neutral: true }],
  realMomentum: ['real', { momentum: [0.03, -0.02] }],
  homeSecond: ['real', { homeFirst: false }],
  kickSecond: ['equal', { openingKickoff: 'second' }],
  playoff: ['real', { playoff: true }],
};

async function main(args) {
  const [mode = '', ...numbers] = args;
  const [count, seedStart, maxSteps = 150000] = numbers.map(Number);
  const names = Object.keys(CONFIGS);
  const fixed = /^adapter:(.+)$/.exec(mode)?.[1];
  const adapter = mode === 'adapter' || names.includes(fixed);
  if (
    !(adapter || ['equal', 'real', 'varied'].includes(mode)) ||
    numbers.length < 2 ||
    numbers.length > 3 ||
    ![count, seedStart, maxSteps].every(Number.isInteger) ||
    count < 1 ||
    seedStart < 0 ||
    maxSteps < 1
  ) {
    console.error(
      'Usage: node scripts/mirror-lockstep.js <equal|real|varied|adapter|adapter:NAME> <count> <seedStart> [maxSteps=150000]' +
        `\nNAME is one of ${names.join(', ')}`
    );
    process.exitCode = 1;
    return;
  }
  const fixtures = path.join(__dirname, '..', 'tests', 'fixtures', 'runtime');
  const league = require(path.join(fixtures, 'league.json'));
  const pitch = require(path.join(fixtures, 'pitch.json'));
  const coverage = { clock: 0, extended: 0, overtime: 0, 'second-slot kickoff': 0, 'homeFirst false': 0 };
  let held = 0;
  let total = 0;
  for (let seed = seedStart; seed < seedStart + count; seed++) {
    let r;
    let score = '0-0';
    if (adapter) {
      const [kind, options] = CONFIGS[fixed || names[seed % names.length]];
      const [home, away] = squads(seed, league, kind);
      r = await adapterPair({ home, away, pitch, seed, maxIterations: maxSteps, ...options });
      const result = r.results[0];
      score = result.score.join('-');
      coverage.clock += Number(result.clockEnded);
      coverage.extended += Number(result.extended);
      coverage.overtime += Number(result.overtime);
      coverage['second-slot kickoff'] += Number(options.openingKickoff === 'second');
      coverage['homeFirst false'] += Number(!result.homeAttacksDown); // plain run: homeAttacksDown is homeFirst
    } else {
      const observe = (m) => {
        score = `${m.kickOffTeamStatistics.goals}-${m.secondTeamStatistics.goals}`;
      };
      r = await lockstep(seed, { league, pitch, squads: mode, maxSteps, observe });
    }
    total += r.steps;
    if (r.difference) console.log(r.difference);
    else {
      held++;
      console.log(`seed ${seed}: held ${r.steps} steps (${score})`);
    }
  }
  if (adapter) {
    console.log(
      'coverage: ' +
        Object.entries(coverage)
          .map(([k, n]) => `${k} ${n}`)
          .join(', ')
    );
  }
  console.log(
    `SUMMARY ${mode} seeds ${seedStart}-${seedStart + count - 1}: ${held} of ${count} held, ${total} steps`
  );
  if (held < count) process.exitCode = 1;
}

module.exports = {
  complementY,
  squads,
  startMatch,
  mirrorCase,
  lockstep,
  adapterPair,
  reflectedDifference,
  resultDifference,
};

if (require.main === module) {
  main(process.argv.slice(2)).catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
}
