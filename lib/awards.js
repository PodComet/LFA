// Regular-season awards use explicit, season-length-aware eligibility and stable ties.
function calculateAwards(schedule, league) {
  const totals = new Map(),
    teamGames = new Map(),
    coaches = new Map();
  for (const md of schedule.matchdays)
    for (const m of md.matches) {
      for (const side of ['home', 'away']) teamGames.set(m[side], (teamGames.get(m[side]) || 0) + 1);
      if (m.status !== 'completed') continue;
      for (const [side, index] of [
        ['home', 0],
        ['away', 1],
      ]) {
        for (const p of m.playerStats?.[side] || []) {
          const key = p.id || m[side] + '|' + p.name;
          const row = totals.get(key) || {
            id: p.id,
            name: p.name,
            team: m[side],
            teamId: m[side + 'Id'],
            position: p.position,
            matches: 0,
            goals: 0,
            assists: 0,
            saves: 0,
            gradeSum: 0,
            age: p.age,
          };
          row.matches++;
          row.goals += p.goals || 0;
          row.assists += p.assists || 0;
          row.saves += p.saves || 0;
          row.gradeSum += p.grade || 0;
          totals.set(key, row);
        }
        const coach = m.coaches?.[side] || league.teams.find((t) => t.name === m[side])?.coach;
        if (coach) {
          const key = coach.id || m[side] + '|' + coach.name;
          const row = coaches.get(key) || {
            ...coach,
            team: m[side],
            games: 0,
            points: 0,
            wins: 0,
            goalDifference: 0,
          };
          row.games++;
          row.points +=
            m.score[index] > m.score[1 - index] ? 3 : m.score[index] === m.score[1 - index] ? 1 : 0;
          row.wins += Number(m.score[index] > m.score[1 - index]);
          row.goalDifference += m.score[index] - m.score[1 - index];
          coaches.set(key, row);
        }
      }
    }
  const rows = [...totals.values()].map((p) => ({
    ...p,
    averageGrade: p.gradeSum / p.matches,
    minimum: Math.max(1, Math.ceil((teamGames.get(p.team) || 1) / 2)),
  }));
  const stable = (a, b) => (a.id || a.team + '|' + a.name).localeCompare(b.id || b.team + '|' + b.name);
  const grade = (a, b) =>
    b.averageGrade - a.averageGrade ||
    b.goals - a.goals ||
    b.assists - a.assists ||
    b.matches - a.matches ||
    stable(a, b);
  const eligible = rows.filter((p) => p.matches >= p.minimum);
  const best = (items, sort) => [...items].sort(sort)[0] || null;
  const serialize = (p) =>
    p ? { ...p, grade: +p.averageGrade.toFixed(1), perMatch: (p.goals / p.matches).toFixed(1) } : null;
  const awards = {
    mvp: serialize(best(eligible, grade)),
    fichichi: serialize(
      best(
        rows,
        (a, b) => b.goals - a.goals || b.assists - a.assists || a.matches - b.matches || stable(a, b)
      )
    ),
    assistKing: serialize(
      best(
        rows,
        (a, b) => b.assists - a.assists || b.goals - a.goals || a.matches - b.matches || stable(a, b)
      )
    ),
    goalkeeperOfSeason: serialize(
      best(
        eligible.filter((p) => p.position === 'GK'),
        grade
      )
    ),
    fieldPlayerOfYear: serialize(
      best(
        eligible.filter((p) => p.position !== 'GK'),
        grade
      )
    ),
    lfaPromise: serialize(
      best(
        eligible.filter((p) => p.age != null && Number.isFinite(Number(p.age)) && Number(p.age) <= 21),
        grade
      )
    ),
    coachOfYear: best(
      [...coaches.values()].filter(
        (c) => c.games >= Math.max(1, Math.ceil((teamGames.get(c.team) || 1) / 2))
      ),
      (a, b) =>
        b.points / b.games - a.points / a.games ||
        b.wins - a.wins ||
        b.goalDifference - a.goalDifference ||
        stable(a, b)
    ),
  };
  if (awards.assistKing)
    awards.assistKing.perMatch = (awards.assistKing.assists / awards.assistKing.matches).toFixed(1);
  return {
    awards,
    policy: {
      eligibility:
        'At least half the scheduled regular-season fixtures, rounded up, for grade and coach awards. All appearances count for scoring and assists. Youth age is recorded at the match.',
      gradeTieBreaks: ['Average grade', 'Goals', 'Assists', 'Appearances', 'Stable identity'],
      scoringTieBreaks: [
        'Goals (assists for Assist King)',
        'Assists (goals for Assist King)',
        'Fewer appearances',
        'Stable identity',
      ],
      gradeFormula:
        'Engine grade: 2.5 + 0.6 per goal + 0.3 per assist + 0.5 × (completed-pass ratio − 0.6) + up to 0.6 for saves (0.04 each) + 0.3 for a win; clamp to 1–5 and round to half stars.',
      statistics:
        'Engine counters are observed simulation events, not real-world calibrated statistics. Model and manual supporting statistics are labelled estimates.',
      candidates: rows.map((p) => ({
        id: p.id,
        name: p.name,
        team: p.team,
        appearances: p.matches,
        minimum: p.minimum,
        eligible: p.matches >= p.minimum,
      })),
    },
  };
}
module.exports = { calculateAwards };
