const { hashStr } = require('./faces');
const FACTS = require('./report-facts');
const TRAITS = [
  'measured',
  'ambitious',
  'analytical',
  'team-first',
  'candid',
  'resilient',
  'wry',
  'competitive',
  'reserved',
  'optimistic',
  'pragmatic',
  'expressive',
];
const sum = (xs, fn) => xs.reduce((n, x) => n + fn(x), 0);
function mergeHistory(archive, history) {
  return {
    ...history,
    seasons: [
      ...new Map(
        [...(archive.archivedSeasons || []), ...(history.seasons || [])].map((s) => [s.number, s])
      ).values(),
    ].sort((a, b) => a.number - b.number),
  };
}
function h2h(history, home, away) {
  const matches = history.seasons.flatMap((s) =>
    (s.matchResults || []).filter(
      (m) => (m.home === home && m.away === away) || (m.home === away && m.away === home)
    )
  );
  return {
    meetings: matches.length,
    homeWins: matches.filter((m) => (m.home === home ? m.score[0] - m.score[1] : m.score[1] - m.score[0]) > 0)
      .length,
    awayWins: matches.filter((m) => (m.home === away ? m.score[0] - m.score[1] : m.score[1] - m.score[0]) > 0)
      .length,
    draws: matches.filter((m) => m.score[0] === m.score[1]).length,
  };
}
function form(schedule, team, through = Infinity, limit = 5) {
  return schedule.matchdays
    .filter((md) => md.number <= through)
    .flatMap((md) => md.matches)
    .filter((m) => m.status === 'completed' && (m.home === team || m.away === team))
    .map((m) => {
      const diff = m.home === team ? m.score[0] - m.score[1] : m.score[1] - m.score[0];
      return diff > 0 ? 'W' : diff < 0 ? 'L' : 'D';
    })
    .slice(-limit);
}
function streak(values) {
  let n = 0;
  for (let i = values.length - 1; i >= 0 && values[i] === values.at(-1); i--) n++;
  return { type: values.at(-1) || null, count: n };
}
function titlesFor(history, team) {
  return history.seasons.filter((s) => s.champion === team).map((s) => s.number);
}
function derby(history, home, away, config = {}) {
  const override = (config.derbies || []).find((d) => d.teams?.includes(home) && d.teams?.includes(away));
  if (override) return { derby: override.enabled !== false, reason: override.label || 'local rivalry' };
  const prefix = (name) => /^(O |Puzi |A C Π)/.exec(name)?.[0];
  const meetings = h2h(history, home, away).meetings;
  return {
    derby: !!(prefix(home) && prefix(home) === prefix(away)) || meetings >= 4,
    reason: prefix(home) && prefix(home) === prefix(away) ? 'local derby' : 'long-standing rivalry',
    meetings,
  };
}
function awardsRace(schedule, through = Infinity) {
  const players = new Map();
  for (const md of schedule.matchdays.filter((m) => m.number <= through))
    for (const match of md.matches) {
      if (match.status !== 'completed') continue;
      for (const side of ['home', 'away'])
        for (const p of match.playerStats?.[side] || []) {
          const key = p.id || match[side] + '|' + p.name;
          const row = players.get(key) || {
            name: p.name,
            team: match[side],
            position: p.position,
            goals: 0,
            assists: 0,
            saves: 0,
            appearances: 0,
            gradeSum: 0,
          };
          for (const k of ['goals', 'assists', 'saves']) row[k] += p[k] || 0;
          row.appearances++;
          row.gradeSum += p.grade || 0;
          players.set(key, row);
        }
    }
  const rows = [...players.values()].map((r) => ({ ...r, averageGrade: r.gradeSum / r.appearances }));
  const sorted = (key) =>
    [...rows].sort((a, b) => b[key] - a[key] || a.name.localeCompare(b.name)).slice(0, 10);
  return {
    scorers: sorted('goals'),
    assists: sorted('assists'),
    players: sorted('averageGrade'),
    keepers: rows
      .filter((p) => p.position === 'GK')
      .sort((a, b) => b.saves - a.saves)
      .slice(0, 10),
  };
}
function persona(person, team, narrative = {}) {
  const legacyKey = team + '|' + person.name,
    id = person.id || legacyKey,
    seed = hashStr(id);
  const saved =
    narrative.personas?.[id] ||
    (!narrative.personas?.[legacyKey]?.id || narrative.personas[legacyKey].id === person.id
      ? narrative.personas?.[legacyKey]
      : null);
  return {
    ...(saved || {
      traits: [TRAITS[seed % TRAITS.length], TRAITS[(Math.floor(seed / TRAITS.length) + 1) % TRAITS.length]],
      quotes: [],
    }),
    id: person.id || null,
    name: person.name,
    team,
    role: person.position ? 'player' : 'coach',
  };
}
function deriveThreads(schedule, history, md, standings, config = {}) {
  const threads = [],
    stamp = { season: schedule.season, md };
  const add = (type, subjects, facts) =>
    threads.push({
      id: type + ':' + schedule.season + ':' + subjects.join('|'),
      type,
      subjects,
      state: 'open',
      opened: stamp,
      updated: stamp,
      facts,
    });
  const leader = standings[0],
    runner = standings[1];
  if (leader && runner && leader.p > 0 && leader.pts - runner.pts <= 2)
    add('table-race', [leader.team, runner.team], { gap: leader.pts - runner.pts });
  if (
    leader &&
    runner &&
    standings.slice(1).every((r) => leader.pts > r.pts + 3 * FACTS.remainingFor(schedule, md, r.team))
  )
    add('clinched-table', [leader.team], { points: leader.pts });
  for (const row of standings) {
    const recent = form(schedule, row.team, md, Infinity),
      run = streak(recent);
    if (run.count >= 3) add('streak', [row.team], run);
    if (recent.length >= 4 && recent.slice(-4).filter((r) => r === 'W').length <= 1)
      add('form-watch', [row.team], { lastFour: recent.slice(-4) });
  }
  const scorers = awardsRace(schedule, md).scorers;
  if (scorers[1] && scorers[0].goals > 0 && scorers[0].goals - scorers[1].goals <= 1)
    add(
      'golden-boot',
      scorers.slice(0, 2).map((p) => p.team + '/' + p.name),
      { goals: scorers.slice(0, 2).map((p) => p.goals) }
    );
  for (const match of schedule.matchdays.find((d) => d.number === md)?.matches || []) {
    if (derby(history, match.home, match.away, config).derby)
      add('rivalry', [match.home, match.away], h2h(history, match.home, match.away));
    const facts = FACTS.matchFacts(match);
    if (!facts) continue;
    if (facts.comebackDeficit >= 2)
      add('comeback', [facts.winner], { deficit: facts.comebackDeficit, score: match.score });
    for (const p of facts.hatTricks)
      add('scoring', [p.id || p.team + '/' + p.name], { name: p.name, team: p.team, goals: p.goals });
  }
  return threads;
}
function buildReportContext(
  matches,
  standings,
  league,
  history,
  schedule,
  md,
  narrative = {},
  config = {},
  options = {}
) {
  const prior = {
    ...history,
    seasons: history.seasons
      .filter((s) => s.number <= schedule.season)
      .map((s) =>
        s.number === schedule.season
          ? {
              number: s.number,
              matchResults: (s.matchResults || []).filter(
                (m) => Number.isFinite(m.matchday) && m.matchday < md
              ),
            }
          : s
      ),
  };
  const through = options.preview ? md - 1 : md;
  const context = {
    season: schedule.season,
    md,
    lore: config.narrative?.lore || '',
    remaining: schedule.matchdays.filter((d) => d.number > md).length,
    fixtureCount: schedule.matchdays.find((d) => d.number === md)?.matches.length || matches.length,
    outstandingEarlier: schedule.matchdays
      .filter((d) => d.number < md)
      .flatMap((d) => d.matches)
      .filter((m) => m.status !== 'completed').length,
    standings: FACTS.tableAt(schedule, through),
    beforeStandings: FACTS.tableAt(schedule, md - 1),
    nextRound: FACTS.nextFixtures(schedule, md),
    reigningChampion:
      prior.seasons.filter((s) => s.number < schedule.season && s.champion).at(-1)?.champion || null,
  };
  context.threads = deriveThreads(schedule, prior, through, context.standings, config);
  context.matches = matches.map((match, i) => {
    const m = options.preview ? { home: match.home, away: match.away, status: 'pending' } : match;
    const facts = FACTS.matchFacts(m),
      winner = facts?.winner || null;
    const winnerSide = facts?.winnerSide;
    const side = winnerSide == null ? (md + i) % 2 : (md + i) % 4 === 0 ? 1 - winnerSide : winnerSide,
      teamName = m[side === 0 ? 'home' : 'away'];
    const team = league.teams.find((t) => t.name === teamName);
    const recordedPlayers = (facts?.players || [])
      .filter((p) => p.side === side)
      .sort(
        (a, b) =>
          b.goals - a.goals ||
          b.assists - a.assists ||
          (b.grade || 0) - (a.grade || 0) ||
          a.name.localeCompare(b.name)
      );
    const recordedCoach = match.coaches?.[side === 0 ? 'home' : 'away'];
    const coach = options.preview ? team?.coach : recordedCoach;
    const player = recordedPlayers[0];
    const person =
      player && ((md + i) % 3 !== 0 || !coach)
        ? { ...player, position: player.position || 'player' }
        : coach || (player && { ...player, position: player.position || 'player' }) || team?.coach;
    const voice = person ? persona(person, teamName, narrative) : null;
    const quotes = (voice?.quotes || []).filter(
      (q) => q.season < schedule.season || (q.season === schedule.season && q.md < md)
    );
    return {
      home: m.home,
      away: m.away,
      score: m.score,
      winner,
      facts,
      h2h: h2h(prior, m.home, m.away),
      derby: derby(prior, m.home, m.away, config),
      form: {
        home: form(schedule, m.home, md - 1, Infinity),
        away: form(schedule, m.away, md - 1, Infinity),
      },
      titles: { home: titlesFor(prior, m.home), away: titlesFor(prior, m.away) },
      raceStates: { clockEnded: !!m.clockEnded, extended: !!m.extended, overtime: !!m.overtime },
      interviewee: voice
        ? { id: person.id || null, name: person.name, role: voice.role, team: teamName }
        : null,
      persona: voice?.traits || [],
      recentQuotes: quotes.slice(-8),
      lastTwoQuotes: quotes.slice(-2),
    };
  });
  return context;
}
function localReport(context, matches, league) {
  return require('./report-writing').writeReport(context, matches, league);
}

const obj = (properties) => ({
  type: 'object',
  additionalProperties: false,
  properties,
  required: Object.keys(properties),
});
const text = { type: 'string' };
const editorialSchema = obj({
  headline: text,
  matchReports: {
    type: 'array',
    items: obj({
      home: text,
      away: text,
      title: text,
      interview: obj({
        interviewee: text,
        role: text,
        team: text,
        questions: { type: 'array', items: obj({ q: text, a: text }) },
      }),
    }),
  },
});
function mergeEditorial(local, editorial, league) {
  if (!editorial || editorial.matchReports?.length !== local.matchReports.length)
    throw new Error('AI report has the wrong fixture count');
  if (typeof editorial.headline !== 'string' || editorial.headline.length > 500)
    throw new Error('Invalid editorial headline');
  const keys = new Set();
  const reports = local.matchReports.map((m) => {
    const x = editorial.matchReports.find((x) => x.home === m.home && x.away === m.away);
    if (!x || keys.has(x.home + '|' + x.away)) throw new Error('AI report fixture mismatch');
    keys.add(x.home + '|' + x.away);
    if (typeof x.title !== 'string' || x.title.length > 500) throw new Error('Invalid AI match title');
    const iv = x.interview,
      team = league.teams.find((t) => t.name === iv?.team);
    const expected = local.context.matches?.find((c) => c.home === m.home && c.away === m.away)?.interviewee;
    if (expected) {
      if (iv?.team !== expected.team || iv?.interviewee !== expected.name || iv?.role !== expected.role)
        throw new Error('AI changed the selected matchday interviewee');
    } else if (
      ![m.home, m.away].includes(iv?.team) ||
      !team ||
      !(iv.role === 'coach'
        ? team.coach?.name === iv.interviewee
        : iv.role === 'player' && team.players.some((p) => p.name === iv.interviewee))
    )
      throw new Error('AI interviewee is not on the named roster');
    if (
      !Array.isArray(iv.questions) ||
      iv.questions.length < 1 ||
      iv.questions.length > 3 ||
      iv.questions.some(
        (q) => typeof q.q !== 'string' || typeof q.a !== 'string' || q.q.length > 1000 || q.a.length > 2000
      )
    )
      throw new Error('Invalid AI interview');
    // The scoring sequence remains the local fact writer's account, including when AI prose is enabled.
    return { ...m, title: x.title, interview: { ...iv, id: expected?.id || null } };
  });
  return { ...local, headline: editorial.headline, matchReports: reports };
}
async function aiReport(local, league, client, config) {
  const { jsonSchemaOutputFormat } = require('@anthropic-ai/sdk/helpers/json-schema');
  let failure;
  for (let attempt = 0; attempt < 1; attempt++) {
    try {
      const message = await client.messages.parse(
        {
          model: config.narrative?.model || 'claude-haiku-4-5',
          max_tokens: 5000,
          system:
            'Write the headlines and fictional interviews for a six-a-side football newspaper. The factual match prose, table, scoring moments, coverage and next fixtures are written locally and must not be replaced. Use only supplied teams, people and match facts as of this matchday. First to 5; at 4-4 play to 6; league 5-5 is a draw; clock finishes have both scores below 5; playoff draws use sudden-death overtime. No invented goals, minutes, weather, injuries, tactical incidents or crowd reactions. Do not infer a comeback or late winner without a complete scoring chronology. The regular-season table determines playoff seeds, not the championship. Quotations are fictional: vary questions and answers with the supplied personas, match facts and recent quotes. Keep the exact supplied interviewees, roles and teams, even if the current roster has changed. Avoid repeating recent quotes. Return one entry per fixture and keep prose concise.',
          messages: [
            {
              role: 'user',
              content: JSON.stringify({
                context: local.context,
                facts: local.matchReports.map(({ interview, ...m }) => m),
              }),
            },
          ],
          output_config: { format: jsonSchemaOutputFormat(editorialSchema) },
        },
        { signal: require('./store').currentSignal(), maxRetries: 0 }
      );
      if (message.stop_reason === 'max_tokens') throw new Error('AI report was truncated');
      const merged = mergeEditorial(local, message.parsed_output, league);
      merged.usage = message.usage;
      return merged;
    } catch (error) {
      failure = error;
    }
  }
  throw failure;
}
function updateNarrative(narrative, report) {
  const next = structuredClone(narrative || { personas: {}, threads: {} });
  next.personas ||= {};
  next.threads ||= {};
  const { season, md } = report.context;
  for (const mr of report.matchReports) {
    const iv = mr.interview;
    if (!iv) continue;
    const id = iv.id || iv.team + '|' + iv.interviewee;
    const p = (next.personas[id] ||= persona(
      { id: iv.id, name: iv.interviewee, ...(iv.role === 'player' ? { position: 'ST' } : {}) },
      iv.team,
      next
    ));
    p.quotes = (p.quotes || []).filter((q) => q.season !== season || q.md !== md);
    p.quotes.push(...iv.questions.map((qa) => ({ season, md, team: iv.team, ...qa })));
    p.quotes.sort((a, b) => a.season - b.season || a.md - b.md);
    p.quotes = p.quotes.slice(-16);
  }
  const current = new Set(report.context.threads.map((t) => t.id));
  for (const t of Object.values(next.threads))
    if (t.state === 'open' && t.updated?.season === season && t.updated.md <= md && !current.has(t.id)) {
      t.state = 'resolved';
      t.resolvedBy = { season, md };
    }
  for (const t of report.context.threads) {
    const existing = next.threads[t.id];
    if (existing?.updated?.season === season && existing.updated.md > md) continue;
    next.threads[t.id] = { ...t, opened: existing?.opened || t.opened };
  }
  return next;
}
function retrospective(schedule, history) {
  const champion = schedule.playoffs?.champion,
    previous = titlesFor(history, champion).filter((n) => n < schedule.season);
  const race = awardsRace(schedule);
  const record =
    history.seasons
      .filter((s) => s.number < schedule.season)
      .flatMap((s) => (s.standings || []).map((r) => ({ team: r.team, goals: r.gf, season: s.number })))
      .sort((a, b) => b.goals - a.goals)[0] || null;
  return {
    season: schedule.season,
    headline: champion + ' win the ' + schedule.season + ' championship',
    champion,
    story:
      champion +
      (previous.length
        ? ' add to titles in seasons ' + previous.join(', ') + '.'
        : ' claim their first recorded championship.') +
      (record
        ? ' The prior recorded team scoring benchmark is ' +
          record.goals +
          ' goals by ' +
          record.team +
          ' in season ' +
          record.season +
          '.'
        : ''),
    previousScoringRecord: record,
    awards: schedule.awards,
    topScorer: race.scorers[0] || null,
    goals: sum(
      schedule.matchdays.flatMap((d) => d.matches).filter((m) => m.status === 'completed'),
      (m) => sum(m.score, (x) => x)
    ),
  };
}
function careerSummary(history, person) {
  const seasons = history.seasons.flatMap((s) =>
    (s.playerSeasonStats || [])
      .filter((p) => (typeof person === 'string' ? p.name === person : p.id === person.id))
      .map((p) => ({ ...p, season: s.number }))
  );
  return {
    appearances: sum(seasons, (p) => p.appearances || 0),
    goals: sum(seasons, (p) => p.goals || 0),
    assists: sum(seasons, (p) => p.assists || 0),
    bestSeason: [...seasons].sort((a, b) => (b.goals || 0) - (a.goals || 0))[0] || null,
    seasons,
  };
}
module.exports = {
  persona,
  careerSummary,
  mergeHistory,
  h2h,
  form,
  streak,
  titlesFor,
  derby,
  awardsRace,
  deriveThreads,
  buildReportContext,
  localReport,
  editorialSchema,
  mergeEditorial,
  aiReport,
  updateNarrative,
  retrospective,
};
