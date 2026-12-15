// Pure statistics for scripts/calibrate-kickoff.js: the 2 x 2 factorial (opening kickoff x direction, slot as
// the intercept), its per-match and seed-clustered 95% intervals, the equivalence verdict, per-slot tallies and
// the fitness contrast. The response is y = score[0] - score[1], the slot-1 goal difference. No I/O.

const COUNTERS = [
  'shots',
  'shotsOn',
  'tackles',
  'tacklesWon',
  'fouls',
  'passes',
  'saves',
  'penalties',
  'territory',
];
const ARMS = [
  ['first', false],
  ['first', true],
  ['second', false],
  ['second', true],
];

const num = (v) => (Number.isFinite(v) ? v : 0);
const gd = (r) => r.score[0] - r.score[1];
const good = (r) => r.error == null;

// Mean and standard error (sample sd, divisor n - 1) of one group: mean null when empty, se null below two values.
function stat(values) {
  const n = values.length;
  if (!n) return { mean: null, se: null, n };
  const mean = values.reduce((a, b) => a + b, 0) / n;
  if (n < 2) return { mean, se: null, n };
  const variance = values.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1);
  return { mean, se: Math.sqrt(variance / n), n };
}

// A weighted sum of independent group means: null mean if any group is empty, null se if any has under two values.
function combine(groups, weights) {
  const mean = groups.some((g) => g.mean === null)
    ? null
    : groups.reduce((a, g, i) => a + weights[i] * g.mean, 0);
  const se = groups.some((g) => g.se === null)
    ? null
    : Math.sqrt(groups.reduce((a, g, i) => a + weights[i] ** 2 * g.se ** 2, 0));
  return { mean, se, n: groups.reduce((a, g) => a + g.n, 0) };
}

function interval({ mean, se }) {
  const open = mean === null || se === null;
  return { mean, se, low: open ? null : mean - 1.96 * se, high: open ? null : mean + 1.96 * se };
}

const perMatch = (s) => ({ ...interval(s), matches: s.n });
const clustered = (values) => ({ ...interval(stat(values)), seeds: values.length });

// Groups good rows by seed and keeps the seeds where every key is present; returns one { key: y } per seed.
function completeSeeds(rows, keyOf, keys) {
  const bySeed = new Map();
  for (const r of rows) {
    if (!bySeed.has(r.seed)) bySeed.set(r.seed, {});
    bySeed.get(r.seed)[keyOf(r)] = gd(r);
  }
  return [...bySeed.values()].filter((cells) => keys.every((k) => k in cells));
}

function verdict(effects, { margin = 0.5, maxHalfWidth = 0.25 } = {}) {
  const flags = {};
  for (const name of ['slot', 'openingKickoff', 'direction']) {
    const { low = null, high = null } = effects[name]?.clustered || {};
    flags[name] =
      low === null || high === null
        ? { inside: false, precise: false, excludesZero: false }
        : {
            inside: low > -margin && high < margin,
            precise: (high - low) / 2 <= maxHalfWidth,
            excludesZero: low > 0 || high < 0,
          };
  }
  const all = Object.values(flags);
  let decision = 'balanced';
  if (flags.slot.precise && !flags.slot.inside) decision = 'slot-outside-margin';
  else if (all.some((f) => !f.precise)) decision = 'more-seeds';
  else if (!flags.openingKickoff.inside || !flags.direction.inside) decision = 'review';
  return { margin, maxHalfWidth, effects: flags, decision };
}

function tallies(rows) {
  const out = {};
  for (const name of COUNTERS) {
    const carried = rows.filter((r) => Array.isArray(r.stats?.[name]));
    if (!carried.length) continue;
    const slot1 = carried.reduce((a, r) => a + num(r.stats[name][0]), 0) / carried.length;
    const slot2 = carried.reduce((a, r) => a + num(r.stats[name][1]), 0) / carried.length;
    const relative = slot1 + slot2 === 0 ? 0 : (slot1 - slot2) / ((slot1 + slot2) / 2);
    out[name] = { slot1, slot2, relative, outside: Math.abs(relative) >= 0.05 };
  }
  return out;
}

function summarize(rows) {
  const ok = rows.filter(good);
  const cell = (ko, mirror) => ok.filter((r) => r.ko === ko && Boolean(r.mirror) === mirror).map(gd);
  const [fd, fu, sd, su] = ARMS.map(([ko, mirror]) => stat(cell(ko, mirror)));
  const byKo = (ko) => stat(ok.filter((r) => r.ko === ko).map(gd));
  const byMirror = (mirror) => stat(ok.filter((r) => Boolean(r.mirror) === mirror).map(gd));

  const seeds = completeSeeds(
    ok,
    (r) => r.ko + '|' + Boolean(r.mirror),
    ARMS.map(([ko, m]) => ko + '|' + m)
  );
  const per = (f) =>
    clustered(seeds.map((c) => f(c['first|false'], c['first|true'], c['second|false'], c['second|true'])));

  const effects = {
    slot: { perMatch: perMatch(stat(ok.map(gd))), clustered: per((a, b, c, d) => (a + b + c + d) / 4) },
    openingKickoff: {
      perMatch: perMatch(combine([byKo('first'), byKo('second')], [1, -1])),
      clustered: per((a, b, c, d) => (a + b) / 2 - (c + d) / 2),
    },
    direction: {
      perMatch: perMatch(combine([byMirror(false), byMirror(true)], [1, -1])),
      clustered: per((a, b, c, d) => (a + c) / 2 - (b + d) / 2),
    },
    interaction: {
      perMatch: perMatch(combine([fd, sd, fu, su], [0.5, -0.5, -0.5, 0.5])),
      clustered: per((a, b, c, d) => (a - c - (b - d)) / 2),
    },
  };

  const arms = ARMS.map(([ko, mirror]) => {
    const ys = cell(ko, mirror);
    return {
      ko,
      mirror,
      matches: ys.length,
      meanGd: stat(ys).mean,
      wins: ys.filter((y) => y > 0).length,
      draws: ys.filter((y) => y === 0).length,
      losses: ys.filter((y) => y < 0).length,
    };
  });

  return {
    matches: ok.length,
    failures: rows.length - ok.length,
    seeds: seeds.length,
    effects,
    verdict: verdict(effects),
    arms,
    tallies: tallies(ok),
  };
}

function fatigue(rows) {
  const levels = rows.map((r) => r.slot1Fitness).filter(Number.isFinite);
  const ok = rows.filter(good);
  const full = (r) => r.slot1Fitness === 100;
  const low = (r) => r.slot1Fitness < 100;
  const seeds = completeSeeds(
    ok.filter((r) => full(r) || low(r)),
    (r) => (full(r) ? 'full' : 'low'),
    ['full', 'low']
  );
  return {
    matches: ok.length,
    failures: rows.length - ok.length,
    seeds: seeds.length,
    fitness: levels.length ? Math.min(...levels) : null,
    effect: {
      perMatch: perMatch(combine([stat(ok.filter(full).map(gd)), stat(ok.filter(low).map(gd))], [1, -1])),
      clustered: clustered(seeds.map((c) => c.full - c.low)),
    },
  };
}

// One engineChild result to the row's stats, each counter [slot1, slot2]. Slot 1 is the home side ('A').
function matchStats(result) {
  const sides = [0, 1].map((i) => (Array.isArray(result.observedStats?.[i]) ? result.observedStats[i] : []));
  const sum = (pick) => sides.map((players) => players.reduce((a, p) => a + num(pick(p.stats || {})), 0));
  const timeline = Array.isArray(result.timeline) ? result.timeline : [];
  const penalties = ['A', 'B'].map(
    (team) => timeline.filter((e) => e.type === 'penalty' && e.team === team).length
  );
  const out = {
    shots: sum((s) => s.shots?.total),
    shotsOn: sum((s) => s.shots?.on),
    tackles: sum((s) => s.tackles?.total),
    tacklesWon: sum((s) => s.tackles?.on),
    fouls: sum((s) => s.tackles?.fouls),
    passes: sum((s) => s.passes?.total),
    saves: sum((s) => s.saves),
    penalties,
  };
  const home = (Array.isArray(result.territory) ? result.territory : [])
    .map((t) => t?.homeTerritory)
    .filter(Number.isFinite);
  if (home.length) {
    const t = home.reduce((a, b) => a + b, 0) / home.length;
    out.territory = [t, 1 - t];
  }
  return out;
}

module.exports = { COUNTERS, summarize, verdict, fatigue, matchStats };
