// Derive newsroom facts only from records available at the report's matchday.
const SIDES = ['home', 'away'];
const number = (value) => (Number.isFinite(Number(value)) ? Number(value) : 0);
function tableAt(schedule, through) {
  const teams = [...new Set(schedule.matchdays.flatMap((d) => d.matches.flatMap((m) => [m.home, m.away])))];
  const rows = new Map(teams.map((team) => [team, { team, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 }]));
  for (const day of schedule.matchdays.filter((d) => d.number <= through))
    for (const m of day.matches) {
      if (m.status !== 'completed' || !Array.isArray(m.score)) continue;
      SIDES.forEach((side, i) => {
        const row = rows.get(m[side]),
          diff = m.score[i] - m.score[1 - i];
        row.p++;
        row.gf += m.score[i];
        row.ga += m.score[1 - i];
        if (diff > 0) {
          row.w++;
          row.pts += 3;
        } else if (diff < 0) row.l++;
        else {
          row.d++;
          row.pts++;
        }
      });
    }
  return [...rows.values()].sort((a, b) => b.pts - a.pts || b.gf - b.ga - (a.gf - a.ga) || b.gf - a.gf);
}
function goalOrder(match) {
  if (!Array.isArray(match.score)) return null;
  const goals = SIDES.flatMap((side, sideIndex) =>
    (match.goalEvents?.[side] || [])
      .filter((g) => !g.missed)
      .map((g) => ({ ...g, side: sideIndex, team: match[side] }))
  );
  if (
    goals.length !== match.score[0] + match.score[1] ||
    goals.some((g) => !Number.isFinite(g.iteration)) ||
    new Set(goals.map((g) => g.iteration)).size !== goals.length
  )
    return null;
  const running = [0, 0];
  goals
    .sort((a, b) => a.iteration - b.iteration)
    .forEach((g) => {
      running[g.side]++;
      g.score = [...running];
    });
  if (
    goals.slice(0, -1).some((g) => {
      const hi = Math.max(...g.score),
        lo = Math.min(...g.score);
      return (hi >= 5 && lo <= 3) || hi >= 6 || (hi === 5 && lo === 5 && !match.overtime);
    })
  )
    return null;
  return running.every((n, i) => n === match.score[i]) ? goals : null;
}
function matchFacts(match) {
  if (match.status !== 'completed' || !Array.isArray(match.score)) return null;
  const winnerSide = match.score[0] === match.score[1] ? null : match.score[0] > match.score[1] ? 0 : 1;
  const goals = goalOrder(match);
  const players = SIDES.flatMap((side, i) =>
    (match.playerStats?.[side] || []).map((p) => ({
      id: p.id || null,
      name: p.name,
      team: match[side],
      side: i,
      position: p.position,
      goals: number(p.goals),
      assists: number(p.assists),
      saves: number(p.saves),
      grade: Number.isFinite(p.grade) ? p.grade : null,
      observed: /Observed engine/i.test(p.statsSource || match.statsSource || ''),
    }))
  );
  let lastLeader = null,
    leadChanges = 0;
  for (const g of goals || []) {
    const leader = g.score[0] === g.score[1] ? null : g.score[0] > g.score[1] ? 0 : 1;
    if (leader !== null) {
      if (lastLeader !== null && lastLeader !== leader) leadChanges++;
      lastLeader = leader;
    }
  }
  return {
    winner: winnerSide === null ? null : match[SIDES[winnerSide]],
    winnerSide,
    loser: winnerSide === null ? null : match[SIDES[1 - winnerSide]],
    margin: Math.abs(match.score[0] - match.score[1]),
    totalGoals: match.score[0] + match.score[1],
    cleanSheet: winnerSide !== null && match.score[1 - winnerSide] === 0,
    chronologyAvailable: goals !== null,
    goals,
    leadChanges,
    comebackDeficit:
      winnerSide === null || !goals
        ? 0
        : Math.max(0, ...goals.map((g) => g.score[1 - winnerSide] - g.score[winnerSide])),
    lastGoal: goals?.at(-1) || null,
    players,
    hatTricks: players
      .filter((p) => p.goals >= 3)
      .sort((a, b) => b.goals - a.goals || a.name.localeCompare(b.name)),
    clockEnded: !!match.clockEnded,
    extended: !!match.extended,
    overtime: !!match.overtime,
    statistics:
      match.statsSource ||
      'Supporting statistics are estimates unless explicitly recorded as engine counters.',
  };
}
function nextFixtures(schedule, md) {
  const day = [...schedule.matchdays].filter((d) => d.number > md).sort((a, b) => a.number - b.number)[0];
  // Scores/status from subsequently played matches must not leak into an earlier report.
  return day
    ? { matchday: day.number, matches: day.matches.map((m) => ({ home: m.home, away: m.away })) }
    : null;
}
function remainingFor(schedule, md, team) {
  return schedule.matchdays
    .flatMap((d) => d.matches.map((m) => ({ day: d.number, ...m })))
    .filter((m) => (m.home === team || m.away === team) && (m.day > md || m.status !== 'completed')).length;
}
module.exports = { tableAt, goalOrder, matchFacts, nextFixtures, remainingFor };
