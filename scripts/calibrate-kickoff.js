// Slot x opening kickoff x direction factorial for the physics engine, with a fitness mode (spec 3.1, D3-D9).
//
// Usage: node scripts/calibrate-kickoff.js [root] [output] [count] [seedStart] [fatigueFitness] [--workers N]
//
// Factorial (default): per seed four matches between equal squads in fixed slots (A first, homeFirst: true):
// the opening kickoff to slot 1 or slot 2 x normal or mirrored ends. Only the second-kickoff arms send
// input.openingKickoff, so the first-kickoff arms run the production path. lib/kickoff-design.js turns the
// rows into effects, intervals, the verdict and per-slot tallies.
//
// Fatigue (a fifth positional N): per seed two matches, both squads at fitness N. engine/lib/setPositions.js
// switchSide runs once, inside engine.initiateGame, on the second slot's six starters only: their fitness
// becomes 100, or +50 when below 51. Slot 2's substitutes stay at N and post-goal kickoffs do not touch
// fitness. In one arm the six slot-1 starters get the same reset by hand, so the two arms differ only in
// whether slot 1's starters are reset too.
//
// Read-only: matches run in isolated workers (engineChild) and only the output file is written.

const fs = require('fs');
const path = require('path');
const { engineChild } = require('../lib/web-simulation');
const { isLegalFinal } = require('../rules');
const { lineup } = require('../lib/lineup');
const { parseCalibrationArgs } = require('../lib/calibration-args');
const { equalSquad } = require('../lib/calibration-squad');
const { summarize, fatigue, matchStats } = require('../lib/kickoff-design');

const SPENT_FIRST = 95000;
const SPENT_LAST = 96023;

const { values, workers, outputDefaulted } = parseCalibrationArgs(
  process.argv.slice(2),
  [
    { name: 'root', default: path.join(__dirname, '..') },
    { name: 'output', default: null },
    { name: 'count', default: '560' },
    { name: 'seedStart', default: '97000' },
    { name: 'fatigueFitness', default: null },
  ],
  { defaultWorkers: 4 }
);
// Resolved so the require below is a path, never a package lookup.
const root = path.resolve(values.root);
const count = Number(values.count);
const seedStart = Number(values.seedStart);
const design = values.fatigueFitness == null ? 'factorial' : 'fatigue';
const fitness = Number(values.fatigueFitness);

if (!Number.isInteger(count) || count < 2) throw new Error('count must be an integer of at least 2');
if (!Number.isInteger(seedStart)) throw new Error('seedStart must be an integer');
if (seedStart <= SPENT_LAST && seedStart + count - 1 >= SPENT_FIRST) {
  throw new Error('Seeds 95000-96023 are spent: use a block from 97000 upward');
}
if (design === 'fatigue' && !(Number.isInteger(fitness) && fitness >= 51 && fitness <= 99)) {
  throw new Error('fatigueFitness must be 51-99: below 51 switchSide adds 50 instead of resetting to 100');
}
if (typeof require(path.join(root, 'lib', 'engine-match.js')).applyOpeningKickoff !== 'function') {
  throw new Error(
    'This root has no openingKickoff flag: the second-kickoff arms would silently repeat the first'
  );
}

const defaultName = design === 'fatigue' ? 'physics-2.5-fatigue.json' : 'physics-2.5-kickoff.json';
const output = path.resolve(values.output || path.join(root, 'docs', defaultName));
if (outputDefaulted) {
  console.warn(
    'Writing results into the tracked default ' + output + ' - pass an output path to keep the repo clean'
  );
}

const fixtures = path.join(root, 'tests', 'fixtures', 'runtime');
const league = JSON.parse(fs.readFileSync(path.join(fixtures, 'league.json'), 'utf8'));
const pitch = JSON.parse(fs.readFileSync(path.join(fixtures, 'pitch.json'), 'utf8'));
// Above the wall time of a 300,000-iteration match under load: an over-long match reports the engine's own
// iteration-limit error rather than a timeout, so long matches are not censored.
const timeout = Number(process.env.LFA_KICKOFF_TIMEOUT_MS || 300000);

const note =
  design === 'fatigue'
    ? 'Equal squads at fitness ' +
      fitness +
      '; in one arm of each seed the six slot-1 starters are reset to 100 as switchSide resets slot 2. Same seed per pair, first slot kicks off, normal ends. Effect is slot-1 goal difference with the reset minus without. Synthetic sensitivity check, not a real-world realism claim.'
    : 'Equal squads in fixed slots (A first). Per seed four matches: opening kickoff to slot 1 or 2, normal or mirrored ends. Goal difference is slot 1 minus slot 2. Clustered intervals use only seeds with all four matches. Synthetic sensitivity check, not a real-world realism claim.';

// A case is the row's identifying keys; its input is built when a worker picks it up (fresh squads each time).
const cases = [];
for (let index = 0; index < count; index++) {
  const seed = seedStart + index;
  if (design === 'factorial') {
    for (const ko of ['first', 'second'])
      for (const mirror of [false, true]) cases.push({ index, seed, ko, mirror });
  } else {
    for (const slot1Fitness of [fitness, 100]) cases.push({ index, seed, slot1Fitness });
  }
}

function inputFor(c) {
  if (design === 'factorial') {
    const input = {
      home: equalSquad(league, 'A'),
      away: equalSquad(league, 'B'),
      pitch,
      seed: c.seed,
      homeFirst: true,
      mirrorPitch: c.mirror,
      neutral: true,
    };
    if (c.ko === 'second') input.openingKickoff = 'second';
    return input;
  }
  const home = equalSquad(league, 'A', { fitness });
  // The same six prepareTeam starts; the substitutes keep fitness N, as slot 2's do.
  if (c.slot1Fitness === 100) for (const p of lineup(home)) p.fitness = 100;
  const away = equalSquad(league, 'B', { fitness });
  return { home, away, pitch, seed: c.seed, homeFirst: true, mirrorPitch: false, neutral: true };
}

const versions = new Set();

async function play(c) {
  const start = Date.now();
  const seconds = () => (Date.now() - start) / 1000;
  try {
    const m = await engineChild(inputFor(c), { root, timeout });
    if (!isLegalFinal(...m.score)) throw new Error('Illegal final score ' + JSON.stringify(m.score));
    versions.add(m.engineVersion);
    return {
      ...c,
      score: m.score,
      iterations: m.iterations,
      engineVersion: m.engineVersion,
      seconds: seconds(),
      stats: matchStats(m),
    };
  } catch (e) {
    return { ...c, error: String(e.message).slice(0, 300), seconds: seconds() };
  }
}

const results = new Array(cases.length); // a worker stores its row at its case's position: results[i] belongs to cases[i]
let rows = [];
const write = () => {
  rows = results.filter(Boolean);
  const head = {
    design,
    engineVersion: versions.size === 1 ? [...versions][0] : [...versions],
    seedStart,
    seedCount: count,
    workers,
    generatedAt: new Date().toISOString(),
    planned: cases.length,
    completed: rows.length,
    note,
    ...(design === 'fatigue' ? fatigue(rows) : summarize(rows)),
  };
  const body = rows.map((r) => '    ' + JSON.stringify(r)).join(',\n');
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(
    output,
    JSON.stringify(head, null, 2).replace(/\n\}$/, ',\n  "rows": [\n' + body + '\n  ]\n}\n')
  );
  return head;
};

let cursor = 0;
let done = 0;
async function worker() {
  while (cursor < cases.length) {
    const i = cursor++;
    results[i] = await play(cases[i]);
    done++;
    if (done % 24 === 0) write();
    if (done % 96 === 0) console.log(done + '/' + cases.length);
  }
}

Promise.all(Array.from({ length: workers }, () => worker()))
  .then(() => {
    console.log(JSON.stringify(write(), null, 2));
    if (rows.some((r) => r.error) || versions.size > 1) process.exitCode = 1;
  })
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
