// Offline, read-only paired experiments. No match is saved into a league.
const fs = require('fs'),
  path = require('path');
const { engineChild } = require('../lib/web-simulation');
const { isLegalFinal } = require('../rules');
const { parseCalibrationArgs } = require('../lib/calibration-args');
const root = path.join(__dirname, '..');
const league = JSON.parse(fs.readFileSync(path.join(root, 'tests/fixtures/runtime/league.json'), 'utf8'));
const pitch = JSON.parse(fs.readFileSync(path.join(root, 'tests/fixtures/runtime/pitch.json'), 'utf8'));
const { values, workers, outputDefaulted } = parseCalibrationArgs(
  process.argv.slice(2),
  [
    { name: 'output', default: null },
    { name: 'pairs', default: '20' },
  ],
  { defaultWorkers: 2 }
);
const output = values.output || path.join(root, 'docs/calibration-results.json');
if (outputDefaulted)
  console.warn(
    'Writing results into the tracked default ' + output + ' - pass an output path to keep the repo clean'
  );
const pairs = Number(values.pairs);
const cases = ['equal', 'direction', 'rating-gap', 'keeper', 'coach-rating', 'coach-style'];
const fixtures = [];
function squad(label) {
  const t = structuredClone(league.teams.find((t) => t.players.length >= 8));
  t.name = label;
  t.rating = '70';
  t.coach = { name: label + ' Coach', rating: '70', style: 'balanced' };
  t.players.forEach((p, i) => {
    p.id = label + '-' + i;
    p.name = label + ' Player ' + i;
    p.rating = '70';
    p.fitness = 100;
    for (const k of Object.keys(p.skill)) p.skill[k] = '70';
  });
  return t;
}
for (const scenario of cases)
  for (let pair = 0; pair < pairs; pair++)
    for (let swapped = 0; swapped < 2; swapped++) {
      const a = squad('A'),
        b = squad('B');
      if (scenario === 'rating-gap')
        for (const p of a.players) for (const k of Object.keys(p.skill)) p.skill[k] = '82';
      if (scenario === 'keeper')
        a.players.filter((p) => p.position === 'GK').forEach((p) => (p.skill.saving = '95'));
      if (scenario === 'coach-rating') {
        a.coach.rating = '95';
        b.coach.rating = '55';
      }
      if (scenario === 'coach-style') {
        a.coach.style = 'attacking';
        b.coach.style = 'defensive';
      }
      // direction: A stays home in the first slot and the second arm exchanges ends
      const swap = scenario === 'direction' ? 0 : swapped;
      fixtures.push({
        scenario,
        pair,
        swapped,
        swap,
        input: {
          home: swap ? b : a,
          away: swap ? a : b,
          pitch,
          seed: 41000 + pair,
          neutral: true,
          homeFirst: true,
          mirrorPitch: scenario === 'direction' && !!swapped,
          recordTraces: false,
        },
      });
    }
const rows = [];
let cursor = 0;
const wilson = (wins, n) => {
  if (!n) return null;
  const z = 1.96,
    p = wins / n,
    d = 1 + (z * z) / n,
    c = (p + (z * z) / (2 * n)) / d,
    h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [c - h, c + h].map((v) => +v.toFixed(3));
};
function summary() {
  return {
    generatedAt: new Date().toISOString(),
    pairsPerScenario: pairs,
    total: fixtures.length,
    completed: rows.length,
    note: 'Mirrored synthetic rosters, neutral venue; Wilson intervals for A win rate. Paired results are correlated; intervals are descriptive, not a real-world realism certificate. Failed workers are reported, never replaced by model results. ' +
      'The direction scenario keeps A in the first slot and exchanges ends; ' +
      'every other scenario exchanges home and away.',
    scenarios: Object.fromEntries(
      cases.map((s) => {
        const all = rows.filter((r) => r.scenario === s),
          good = all.filter((r) => !r.error),
          wins = good.filter((r) => r.aGoals > r.bGoals).length,
          times = good.map((r) => r.seconds).sort((a, b) => a - b);
        return [
          s,
          {
            attempts: all.length,
            completed: good.length,
            failures: all.length - good.length,
            aWins: wins,
            bWins: good.filter((r) => r.bGoals > r.aGoals).length,
            draws: good.filter((r) => r.aGoals === r.bGoals).length,
            aWinInterval95: wilson(wins, good.length),
            meanAGoals: good.length ? good.reduce((n, r) => n + r.aGoals, 0) / good.length : null,
            meanBGoals: good.length ? good.reduce((n, r) => n + r.bGoals, 0) / good.length : null,
            medianSeconds: times[Math.floor(times.length / 2)],
            p95Seconds: times[Math.floor(times.length * 0.95)],
            substitutions: good.reduce((n, r) => n + r.substitutions, 0),
          },
        ];
      })
    ),
    rows,
  };
}
async function worker() {
  while (cursor < fixtures.length) {
    const f = fixtures[cursor++],
      start = Date.now();
    let row = { scenario: f.scenario, pair: f.pair, swapped: f.swapped };
    try {
      const m = await engineChild(f.input, { root, timeout: 45000 });
      if (!isLegalFinal(...m.score)) throw new Error('Illegal score');
      row = {
        ...row,
        aGoals: m.score[f.swap ? 1 : 0],
        bGoals: m.score[f.swap ? 0 : 1],
        iterations: m.iterations,
        substitutions: m.timeline.filter((e) => e.type === 'sub').length,
        shots: m.observedStats.map((ps) => ps.reduce((n, p) => n + (p.stats.shots?.total || 0), 0)),
        saves: m.observedStats.map((ps) => ps.reduce((n, p) => n + (p.stats.saves || 0), 0)),
      };
    } catch (e) {
      row.error = e.message.slice(0, 400);
    }
    row.seconds = (Date.now() - start) / 1000;
    rows.push(row);
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.writeFileSync(output, JSON.stringify(summary(), null, 2));
    if (rows.length % 20 === 0) console.log(rows.length + '/' + fixtures.length + ' fixtures measured');
  }
}
Promise.all(Array.from({ length: workers }, () => worker()))
  .then(() => console.log('Calibration complete: ' + output))
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
