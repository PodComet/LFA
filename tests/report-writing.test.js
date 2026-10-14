const test = require('node:test');
const assert = require('node:assert/strict');
const reports = require('../lib/reports');
const facts = require('../lib/report-facts');
const teams = ['Atlas', 'Boreal', 'Cedar', 'Dune'];
const league = {
  teams: teams.map((name, i) => ({
    id: 'club-' + i,
    name,
    stadium: { name: name + ' Ground' },
    coach: { id: 'coach-' + i, name: name + ' Coach', rating: '75', style: 'balanced' },
    players: [
      { id: 'player-' + i, name: name + ' Forward', position: 'ST' },
      { id: 'keeper-' + i, name: name + ' Keeper', position: 'GK' },
    ],
  })),
};
function match(home = 'Atlas', away = 'Boreal', order = [0, 1, 0, 1, 0, 0, 0], options = {}) {
  const club = (side) => league.teams.find((t) => t.name === (side === 0 ? home : away));
  const score = [0, 0],
    goalEvents = { home: [], away: [] };
  order.forEach((side, i) => {
    score[side]++;
    goalEvents[side === 0 ? 'home' : 'away'].push({
      scorer: club(side).players[0].name,
      scorerId: club(side).players[0].id,
      iteration: i + 10,
      og: false,
      missed: false,
    });
  });
  return {
    home,
    away,
    score,
    status: 'completed',
    method: 'engine',
    statsSource: 'Observed engine counters',
    goalEvents,
    coaches: { home: club(0).coach, away: club(1).coach },
    playerStats: Object.fromEntries(
      ['home', 'away'].map((side, i) => [
        side,
        club(i).players.map((p, j) => ({
          ...p,
          goals: j ? 0 : score[i],
          assists: 0,
          saves: j ? 4 : 0,
          grade: j ? 3 : 4,
        })),
      ])
    ),
    ...options,
  };
}
function generate(schedule, md, narrative = {}, history = { seasons: [] }) {
  const matches = schedule.matchdays
    .find((d) => d.number === md)
    .matches.filter((m) => m.status === 'completed');
  const context = reports.buildReportContext(matches, [], league, history, schedule, md, narrative, {});
  return reports.localReport(context, matches, league);
}
test('report describes a recorded three-goal comeback and preserves both score orientation and the final scorer', () => {
  const m = match('Atlas', 'Boreal', [0, 0, 0, 1, 1, 1, 1, 1]);
  const r = generate({ season: 20, matchdays: [{ number: 1, matches: [m] }] }, 1);
  assert.equal(r.matchReports[0].angle, 'comeback');
  assert.match(r.matchReports[0].body, /Boreal/);
  assert.match(r.matchReports[0].body, /5–3/);
  assert.match(r.matchReports[0].body, /3.goal/);
  assert.match(r.matchReports[0].keyMoment, /Boreal Forward.*3–5/);
  assert.deepEqual(r.matchReports[0].score, [3, 5]);
  assert.equal(r.context.matches[0].facts.leadChanges, 1);
});
test('missing, duplicate or incomplete goal timing never invents a comeback or a scoreless match', () => {
  for (const mode of ['missing', 'duplicate', 'incomplete']) {
    const m = match('Atlas', 'Boreal', [0, 0, 0, 1, 1, 1, 1, 1]);
    if (mode === 'missing') delete m.goalEvents.home[0].iteration;
    if (mode === 'duplicate') m.goalEvents.away[0].iteration = m.goalEvents.home[0].iteration;
    if (mode === 'incomplete') m.goalEvents.home.pop();
    assert.equal(facts.goalOrder(m), null);
    const r = generate({ season: 20, matchdays: [{ number: 1, matches: [m] }] }, 1);
    assert.notEqual(r.matchReports[0].angle, 'comeback');
    assert.doesNotMatch(
      r.matchReports[0].body + ' ' + r.matchReports[0].keyMoment,
      /Neither side scored|goals down|deficit|lead changed|late winner/i
    );
  }
});
test('own goals remain own goals and clock draws do not claim a race-to-five finish', () => {
  const m = match('Atlas', 'Boreal', [0, 1], { clockEnded: true });
  const goal = m.goalEvents.away[0];
  goal.og = true;
  goal.scorer = 'Atlas Keeper';
  m.playerStats.away[0].goals = 0;
  const r = generate({ season: 20, matchdays: [{ number: 1, matches: [m] }] }, 1);
  assert.match(r.matchReports[0].keyMoment, /own goal by Atlas Keeper/);
  assert.match(r.matchReports[0].body, /clock|time expired/i);
  assert.doesNotMatch(r.matchReports[0].body, /first.to.five|reaching five|5–5/i);
  assert.equal(r.coverage.partial, false);
});
test('earlier editions and previews cannot see future results, champions or quotes', () => {
  const m = match();
  const schedule = {
    season: 20,
    matchdays: [
      { number: 1, matches: [m] },
      { number: 2, matches: [match('Cedar', 'Dune', [0, 0, 0, 0, 0])] },
    ],
  };
  const before = generate(schedule, 1);
  const narrative = reports.updateNarrative({}, before);
  const speaker = before.matchReports[0].interview;
  narrative.personas[speaker.id].quotes.push(
    { season: 20, md: 2, a: 'FUTURE SECRET' },
    { season: 21, md: 1, a: 'FUTURE SECRET' }
  );
  schedule.matchdays[1].matches[0].score = [999, 777];
  const history = {
    seasons: [
      {
        number: 20,
        champion: 'FUTURE SECRET',
        playerSeasonStats: [{ name: 'FUTURE SECRET', goals: 999 }],
        matchResults: [{ home: 'Atlas', away: 'Boreal', score: [999, 777], matchday: 2 }],
      },
      {
        number: 21,
        champion: 'FUTURE SECRET',
        matchResults: [{ home: 'Atlas', away: 'Boreal', score: [999, 777] }],
      },
    ],
  };
  const after = generate(schedule, 1, narrative, history);
  assert.deepEqual(after, before);
  assert.doesNotMatch(JSON.stringify(after), /FUTURE SECRET|999|777/);
  const preview = reports.buildReportContext(
    [m],
    [],
    league,
    history,
    schedule,
    1,
    narrative,
    {},
    { preview: true }
  );
  assert.equal(preview.matches[0].facts, null);
  assert.equal(preview.matches[0].score, undefined);
  assert.ok(preview.standings.every((r) => r.p === 0));
});
test('partial editions label coverage and provisional awards, and retain clubs with byes in the table', () => {
  const schedule = {
    season: 20,
    matchdays: [
      { number: 1, matches: [match(), { home: 'Cedar', away: 'Dune', status: 'pending' }] },
      { number: 2, matches: [{ home: 'Atlas', away: 'Cedar', status: 'pending' }] },
    ],
  };
  const report = generate(schedule, 1);
  assert.deepEqual(report.coverage, { completed: 1, total: 2, partial: true });
  assert.match(report.lede, /partial round-up.*1 fixture remains/);
  assert.equal(report.manOfMatchday.provisional, true);
  assert.equal(report.tableWatch.length, 4);
  assert.equal(report.tableWatch.find((r) => r.team === 'Cedar').played, 0);
  assert.ok(report.tableWatch.every((r) => r.movement === 0));
  assert.deepEqual(report.nextRound, { matchday: 2, matches: [{ home: 'Atlas', away: 'Cedar' }] });
});
test('interview identities and personas survive transfers, and the saved match roster supplies historical speakers', () => {
  const schedule = { season: 20, matchdays: [{ number: 1, matches: [match()] }] };
  const report = generate(schedule, 1),
    speaker = report.matchReports[0].interview;
  assert.equal(speaker.role, 'player');
  const narrative = reports.updateNarrative({}, report);
  assert.ok(narrative.personas[speaker.id]);
  const transferred = reports.persona(
    { id: speaker.id, name: 'Renamed', position: 'ST' },
    'Cedar',
    narrative
  );
  assert.deepEqual(transferred.traits, narrative.personas[speaker.id].traits);
  assert.equal(transferred.quotes.length, 2);
  const changed = structuredClone(league);
  changed.teams[0].players = [];
  changed.teams[0].coach = { name: 'Replacement' };
  const context = reports.buildReportContext(
    schedule.matchdays[0].matches,
    [],
    changed,
    { seasons: [] },
    schedule,
    1,
    narrative,
    {}
  );
  assert.equal(context.matches[0].interviewee.id, speaker.id);
  assert.equal(context.matches[0].interviewee.name, speaker.interviewee);
});
test('an older regenerated report cannot reopen a story resolved by a later edition', () => {
  const report = generate({ season: 20, matchdays: [{ number: 1, matches: [match()] }] }, 1);
  const original = report.context.threads[0];
  const newer = {
    ...original,
    state: 'resolved',
    updated: { season: 20, md: 5 },
    resolvedBy: { season: 20, md: 6 },
  };
  const result = reports.updateNarrative({ personas: {}, threads: { [original.id]: newer } }, report);
  assert.deepEqual(result.threads[original.id], newer);
});
test('whole-season local editions are reproducible and vary match titles, questions and reactions', () => {
  const schedule = {
    season: 20,
    matchdays: Array.from({ length: 12 }, (_, i) => ({
      number: i + 1,
      matches: [
        match('Atlas', 'Boreal', i % 2 ? [1, 0, 1, 0, 1, 1, 1] : [0, 1, 0, 1, 0, 0, 0]),
        match('Cedar', 'Dune', [0, 1, 0, 1], { clockEnded: true }),
      ],
    })),
  };
  const run = () => {
    let narrative = {};
    return schedule.matchdays.map((d) => {
      const r = generate(schedule, d.number, narrative);
      narrative = reports.updateNarrative(narrative, r);
      return r;
    });
  };
  const first = run();
  assert.deepEqual(run(), first);
  const titles = new Set(first.flatMap((r) => r.matchReports.map((m) => m.title)));
  const reactions = new Set(first.flatMap((r) => r.matchReports.map((m) => m.interview.questions[0].a)));
  assert.ok(titles.size >= 10, 'match titles should vary across a season');
  assert.ok(reactions.size >= 20, 'most reactions should differ');
  for (const r of first)
    for (const m of r.matchReports) {
      const c = r.context.matches.find((c) => c.home === m.home && c.away === m.away);
      assert.ok(!c.recentQuotes.some((q) => q.a === m.interview.questions[0].a));
    }
});
test('estimated goalkeeper saves are not presented as observed match incidents', () => {
  const m = match();
  m.statsSource = 'Estimated match and player statistics';
  m.playerStats.home[1].saves = 100;
  const r = generate({ season: 20, matchdays: [{ number: 1, matches: [m] }] }, 1);
  assert.doesNotMatch(r.matchReports[0].body, /recorded 100 saves/);
  assert.match(r.matchReports[0].statisticsNote, /Estimated/);
});
test('AI editing cannot replace the recorded key moment or swap the selected interviewee', () => {
  const local = generate({ season: 20, matchdays: [{ number: 1, matches: [match()] }] }, 1);
  const m = local.matchReports[0];
  const editorial = {
    headline: 'A new headline',
    subheadline: 'Subtitle',
    lede: 'Lead',
    lookAhead: 'Next',
    matchReports: [
      {
        home: m.home,
        away: m.away,
        title: 'New title',
        keyMoment: 'An invented goal',
        interview: m.interview,
      },
    ],
  };
  assert.equal(reports.mergeEditorial(local, editorial, league).matchReports[0].keyMoment, m.keyMoment);
  assert.equal(reports.mergeEditorial(local, editorial, league).lede, local.lede);
  assert.equal(reports.mergeEditorial(local, editorial, league).lookAhead, local.lookAhead);
  editorial.matchReports[0].interview = { ...m.interview, interviewee: 'Invented Player' };
  assert.throws(() => reports.mergeEditorial(local, editorial, league), /selected matchday interviewee/);
});
