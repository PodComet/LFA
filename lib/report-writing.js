const { hashStr } = require('./faces');
const VOICES = {
  measured: ['We need to keep this in perspective.', 'There is something to learn from every result.'],
  ambitious: ['We want to set a higher standard.', 'There is more we want to achieve.'],
  analytical: ['The review starts with the details.', 'We will look carefully at what the game tells us.'],
  'team-first': ['The group comes before any individual.', 'The next step has to be a collective one.'],
  candid: ['We should be honest about where we stand.', 'There is no point dressing it up.'],
  resilient: ['We keep working, whatever the result.', 'One match will not change our commitment.'],
  wry: ['Football rarely gives you a quiet week.', 'The score is the one part nobody can argue with.'],
  competitive: ['Every point matters to us.', 'We want to compete every time we play.'],
  reserved: ['We will take it one match at a time.', 'The work carries on.'],
  optimistic: ['There is something here to build on.', 'I believe we can keep improving.'],
  pragmatic: ['The useful question is what we do next.', 'We have to focus on what we can control.'],
  expressive: [
    'This game always gives you something to talk about.',
    'There is plenty for us to reflect on.',
  ],
};
const REACTIONS = {
  win: [
    'It is a result we can build on.',
    'We want to turn this result into a consistent standard.',
    'We can be pleased without getting ahead of ourselves.',
    'The challenge is to earn another result like it.',
    'We will take the confidence into our preparation.',
    'There is satisfaction in winning, and still work to do.',
    'A win gives us a useful starting point for the next review.',
    'We have something positive to take away.',
  ],
  loss: [
    'We owe ourselves a clear response in the next game.',
    'We will review the result without looking for excuses.',
    'We have to use the disappointment constructively.',
    'The next step is to identify what we can improve.',
    'The result is difficult, but the work does not stop.',
    'We need to be clear about the standard we want to reach.',
    'We will take responsibility and prepare again.',
    'There is no shortcut from a defeat to a better performance.',
  ],
  draw: [
    'There is a point to take away and room to improve.',
    'We will look at what might help us turn the next draw into a win.',
    'The result leaves something for both sides to reflect on.',
    'We can build on the point without being satisfied with it.',
    'We will keep the useful lessons and prepare again.',
    'Neither side has the whole reward; that gives us plenty to review.',
    'We take the point and look for the next improvement.',
    'There is a result to build on, even if we wanted more.',
  ],
};
function chooser(seed, used = new Set()) {
  return (key, choices, avoid = []) => {
    const start = hashStr(seed + '|' + key) % choices.length;
    const available = choices.filter((s) => !used.has(s) && !avoid.includes(s));
    const selected = available.length
      ? available[hashStr(seed + '|' + key) % available.length]
      : choices[start];
    used.add(selected);
    return selected;
  };
}
function scoreLine(m) {
  return `${m.home} ${m.score[0]}–${m.score[1]} ${m.away}`;
}
function finishText(m, f, pick) {
  if (f.overtime)
    return pick('finish', [
      'Sudden-death overtime provided the winner.',
      'The contest needed a deciding goal in sudden-death overtime.',
      'An overtime goal finally separated the teams.',
    ]);
  if (f.clockEnded)
    return pick('finish', [
      `The clock closed the contest at ${m.score.join('–')}.`,
      `Neither team reached the scoring target before time expired.`,
      `The final score stood when the match clock ran out.`,
    ]);
  if (!f.winner)
    return pick('finish', [
      'At 5–5, the league rules left both sides with a point.',
      'The race to six ended at 5–5, with the points shared.',
      'Neither side claimed the sixth goal; 5–5 meant a draw.',
    ]);
  if (f.extended)
    return pick('finish', [
      'Four-all moved the target to six, and the extra goal settled it.',
      'The teams reached 4–4 before the race to six produced a winner.',
      'The extended race to six gave this contest its finish.',
    ]);
  return pick('finish', [
    'The race to five ended with the points secured.',
    'Reaching five brought the contest to an end.',
    'The first-to-five target decided the result.',
  ]);
}
function keyMoment(m, f) {
  const g = f.lastGoal;
  if (g) {
    const scorer = g.scorer
      ? g.og
        ? `An own goal by ${g.scorer}`
        : `${g.scorer}'s goal`
      : `A goal for ${g.team}`;
    const assist = g.assister && !g.og ? `, assisted by ${g.assister},` : '';
    return `${scorer}${assist} made it ${g.score.join('–')}${g.overtime || f.overtime ? ' in sudden-death overtime' : ''}.`;
  }
  return null;
}
function matchStory(m, c, pick) {
  const f = c.facts,
    score = (f.winnerSide === 1 ? [m.score[1], m.score[0]] : m.score).join('–');
  let angle = 'result',
    title,
    opening;
  if (f.comebackDeficit >= 2) {
    angle = 'comeback';
    title = pick('title', [
      `${f.winner} turn a ${f.comebackDeficit}-goal deficit into victory`,
      `${f.winner} recover to win ${score}`,
      `The comeback belongs to ${f.winner}`,
    ]);
    opening = pick('opening', [
      `${f.winner} won ${score} after trailing by ${f.comebackDeficit} goals.`,
      `A ${f.comebackDeficit}-goal deficit did not stop ${f.winner}, who finished with a ${score} win.`,
      `${f.loser} held a ${f.comebackDeficit}-goal lead, but ${f.winner} reversed the result to win ${score}.`,
    ]);
  } else if (f.hatTricks.length) {
    angle = 'scorer';
    const p = f.hatTricks[0];
    title = pick('title', [
      `${p.name} scores ${p.goals} in ${m.home}–${m.away}`,
      `${p.goals} goals put ${p.name} in the spotlight`,
      `${p.name} leads the scoring story`,
      `${p.name}'s ${p.goals}-goal contribution stands out`,
      `${p.team} find a scorer in ${p.name}`,
      `The goals add up for ${p.name}`,
      `${p.name} supplies ${p.goals} for ${p.team}`,
      `A prolific match for ${p.name}`,
    ]);
    const result = f.winner ? `${f.winner} won ${score}` : `the teams drew ${score}`;
    opening = pick('opening', [
      `${p.name} scored ${p.goals} times for ${p.team} as ${result}.`,
      `${p.team} had a ${p.goals}-goal contribution from ${p.name}; ${result}.`,
      `${p.name}'s ${p.goals} goals were a central part of the scoring as ${result}.`,
      `The match finished with ${p.goals} goals to ${p.name}'s name as ${result}.`,
    ]);
  } else if (!f.winner) {
    angle = 'draw';
    title = pick('title', [
      `${m.home} and ${m.away} finish level`,
      `A point apiece for ${m.home} and ${m.away}`,
      `No winner in ${m.home}–${m.away}`,
      `The points are shared at ${m.home}`,
      `${m.home}–${m.away}: honours even`,
      `${m.home} and ${m.away} split the reward`,
    ]);
    opening = pick('opening', [
      `${m.home} and ${m.away} shared the points after a ${score} draw.`,
      `A ${score} draw left ${m.home} and ${m.away} with one point each.`,
      `Neither ${m.home} nor ${m.away} could claim the full three points: the result was ${score}.`,
    ]);
  } else if (f.cleanSheet) {
    angle = 'clean-sheet';
    title = pick('title', [
      `${f.winner} win without conceding`,
      `${f.winner} shut out ${f.loser}`,
      `A clean sheet and three points for ${f.winner}`,
    ]);
    opening = pick('opening', [
      `${f.winner} kept ${f.loser} off the scoresheet in a ${score} victory.`,
      `A ${score} win gave ${f.winner} three points and a clean sheet.`,
      `${f.loser} could not find a goal as ${f.winner} took the match ${score}.`,
    ]);
  } else if (f.extended || f.overtime) {
    angle = 'extended';
    title = pick('title', [
      `${f.winner} settle the extended contest`,
      `${f.winner} find the extra goal`,
      `${f.winner} emerge from a close contest`,
    ]);
    opening = `${f.winner} beat ${f.loser} ${score} in a contest that went beyond the standard race to five.`;
  } else {
    title = pick('title', [
      `${f.winner} collect three points`,
      `${f.winner} come out on top`,
      `${f.winner} take the ${score} result`,
      `${f.loser} beaten by ${f.winner}`,
    ]);
    opening = pick('opening', [
      `${f.winner} beat ${f.loser} ${score} to add three points to their total.`,
      `The result went to ${f.winner}, ${score} winners over ${f.loser}.`,
      `${f.loser} finished on the losing side of a ${score} contest against ${f.winner}.`,
      `A ${score} victory over ${f.loser} gave ${f.winner} the points.`,
    ]);
  }
  const paragraphs = [opening + ' ' + finishText(m, f, pick)];
  if (f.leadChanges > 0)
    paragraphs.push(
      `The recorded scoring sequence changed the leading side ${f.leadChanges} ${f.leadChanges === 1 ? 'time' : 'times'}.`
    );
  const star = [...f.players].sort(
    (a, b) => b.goals - a.goals || b.assists - a.assists || a.name.localeCompare(b.name)
  )[0];
  if (star && star.goals + star.assists > 0 && !(angle === 'scorer' && star.name === f.hatTricks[0].name))
    paragraphs.push(
      pick('contribution', [
        `${star.name} contributed ${star.goals} ${star.goals === 1 ? 'goal' : 'goals'} and ${star.assists} ${star.assists === 1 ? 'assist' : 'assists'} for ${star.team}.`,
        `${star.team}'s recorded contributions included ${star.goals} goals and ${star.assists} assists from ${star.name}.`,
      ])
    );
  const keeper = f.players
    .filter((p) => p.position === 'GK' && p.observed && p.saves >= 3)
    .sort((a, b) => b.saves - a.saves)[0];
  if (keeper) paragraphs.push(`${keeper.name} recorded ${keeper.saves} saves for ${keeper.team}.`);
  if (c.derby.derby)
    paragraphs.push(
      c.h2h.meetings
        ? `This ${c.derby.reason} had ${c.h2h.meetings} previous recorded meetings: ${c.h2h.homeWins} wins for ${m.home}, ${c.h2h.awayWins} for ${m.away} and ${c.h2h.draws} draws.`
        : `The ${c.derby.reason} had no earlier head-to-head result in the archive.`
    );
  else if (c.h2h.meetings)
    paragraphs.push(
      pick('history', [
        `Before this match, the recorded head-to-head stood at ${c.h2h.homeWins} wins for ${m.home}, ${c.h2h.awayWins} for ${m.away} and ${c.h2h.draws} draws.`,
        `The teams came into the game with ${c.h2h.meetings} recorded meetings behind them.`,
      ])
    );
  for (const side of ['home', 'away']) {
    const before = c.form[side];
    let run = 0;
    for (let i = before.length - 1; i >= 0 && before[i] === before.at(-1); i--) run++;
    if (run >= 3 && before.at(-1) === 'W')
      paragraphs.push(
        f.winner === m[side]
          ? `${m[side]} extended their league winning run to ${run + 1} matches.`
          : `${m[side]}'s run of ${run} consecutive league wins ended.`
      );
    else if (run >= 3 && before.at(-1) === 'L' && f.winner === m[side])
      paragraphs.push(`${m[side]} ended a run of ${run} consecutive league defeats.`);
  }
  return { angle, title, body: paragraphs.join('\n'), keyMoment: keyMoment(m, f) };
}
function interview(c, context, pick) {
  if (!c.interviewee) return null;
  const iv = c.interviewee,
    f = c.facts,
    result = !f.winner ? 'draw' : f.winner === iv.team ? 'win' : 'loss';
  const previous = (c.recentQuotes || []).map((q) => q.a),
    openings = VOICES[c.persona[0]] || VOICES.measured;
  const fact =
    iv.role === 'player'
      ? f.players.find((p) => (p.id && iv.id ? p.id === iv.id : p.team === iv.team && p.name === iv.name))
      : null;
  const statement =
    fact?.goals >= 3
      ? `Scoring ${fact.goals} is something I can take from this game.`
      : f.comebackDeficit >= 2 && result === 'win'
        ? `We came back from ${f.comebackDeficit} goals down.`
        : f.cleanSheet && result === 'win'
          ? 'Keeping a clean sheet is a positive we can take away.'
          : '';
  const answers = openings.flatMap((intro) =>
    REACTIONS[result]
      .filter((reaction) => !(intro.includes('build on') && reaction.includes('build on')))
      .map((reaction) => [intro, statement, reaction].filter(Boolean).join(' '))
  );
  const first = pick('answer', answers, previous);
  let question, responses;
  if (f.comebackDeficit >= 2 && result === 'win') {
    question = `What do you take from recovering a ${f.comebackDeficit}-goal deficit?`;
    responses = [
      'That is a result to remember, but we would rather avoid leaving ourselves that much to do.',
      'It gives us a reference point when a game is going against us. We still need to review how we fell behind.',
      'The final score gives us confidence. We should study the whole match, including the deficit.',
    ];
  } else if (fact?.goals >= 2) {
    question = `How do you assess your ${fact.goals}-goal contribution?`;
    responses = [
      'I am pleased to contribute. My next job is to prepare to do it again.',
      'The number is there in the record; I want to keep being useful to the team.',
      'I will take the confidence, but the team result is the part we all share.',
    ];
  } else if (c.derby.derby) {
    question = 'Does facing a familiar rival change your preparation?';
    responses = [
      'Familiarity does not remove the need to prepare carefully.',
      'We respect the occasion, but we still have to focus on our own work.',
      'The rivalry gives the game context. Our preparation still has to be disciplined.',
    ];
  } else {
    const next = context.nextRound?.matches.find((m) => m.home === iv.team || m.away === iv.team);
    const opponent = next && (next.home === iv.team ? next.away : next.home);
    question = opponent
      ? `What is the focus before facing ${opponent}?`
      : 'What will you focus on in the next review?';
    responses = [
      'We will use the review to choose a clear priority, then work on it together.',
      'Preparation has to be specific. We will start by reviewing our own game.',
      'We want a clear plan and a group that understands what is being asked of it.',
      'We need to separate the result from the lessons and act on those lessons.',
    ];
  }
  return {
    ...iv,
    interviewee: iv.name,
    questions: [
      {
        q: pick('question', [
          'How do you assess the result?',
          'What is your reaction to this match?',
          'What will you take away from this game?',
        ]),
        a: first,
      },
      { q: question, a: pick('follow-up', responses, previous) },
    ],
  };
}
function writeReport(context, matches, league) {
  const seed = `${context.season}|${context.md}`,
    used = new Set(),
    pick = chooser(seed, used);
  const matchReports = matches.map((m, i) => {
    const c = context.matches[i],
      choose = chooser(seed + '|' + m.home + '|' + m.away, used);
    const team = league.teams.find((t) => t.name === m.home);
    return {
      home: m.home,
      away: m.away,
      score: m.score,
      venue: team?.stadium?.name || (typeof team?.stadium === 'string' ? team.stadium : ''),
      ...matchStory(m, c, choose),
      statisticsNote: c.facts.statistics,
      interview: interview(c, context, choose),
      source: { label: 'Match record', href: '#season/' + context.md },
    };
  });
  const tableWatch = context.standings.map((row, i) => {
    const before = context.beforeStandings.findIndex((r) => r.team === row.team),
      previous = context.beforeStandings[before];
    return {
      team: row.team,
      position: i + 1,
      previousPosition: before + 1,
      movement: context.beforeStandings.some((r) => r.p > 0) ? before - i : 0,
      points: row.pts,
      pointsGained: row.pts - (previous?.pts || 0),
      played: row.p,
      goalDifference: row.gf - row.ga,
    };
  });
  const stories = [];
  for (const [i, c] of context.matches.entries()) {
    const f = c.facts,
      ref = { home: c.home, away: c.away, href: '#season/' + context.md };
    if (f.comebackDeficit >= 2)
      stories.push({
        type: 'comeback',
        title: `${f.winner} recover from ${f.comebackDeficit} down`,
        text: scoreLine(matches[i]),
        ...ref,
      });
    for (const p of f.hatTricks)
      stories.push({
        type: 'scoring',
        title: `${p.name}: ${p.goals} goals`,
        text: `${p.team} · ${scoreLine(matches[i])}`,
        ...ref,
      });
    if (f.cleanSheet)
      stories.push({
        type: 'clean-sheet',
        title: `${f.winner} keep a clean sheet`,
        text: scoreLine(matches[i]),
        ...ref,
      });
  }
  const leader = context.standings[0],
    runner = context.standings[1];
  const leadChanged =
    context.beforeStandings.some((r) => r.p > 0) && leader?.team !== context.beforeStandings[0]?.team;
  if (leadChanged)
    stories.unshift({
      type: 'table',
      title: `${leader.team} move to the top`,
      text: `${leader.pts} points after ${leader.p} matches.`,
      href: '#season/' + context.md,
    });
  const comeback = stories.find((s) => s.type === 'comeback'),
    scorer = stories.find((s) => s.type === 'scoring');
  const feature = leadChanged
    ? `${leader.team} take over at the top`
    : comeback?.title ||
      (scorer ? scorer.title.replace(/: (\d+) goals$/, "'s $1-goal performance leads the stories") : null) ||
      pick('round-headline', [
        'The points, the players and the next challenge',
        'The matchday in focus',
        'Results and reactions from around the league',
        'The race to five, match by match',
        'The round in review',
        'The latest chapter in the league campaign',
        'How the points were won and shared',
        'The league picture after the latest round',
      ]);
  const headline = `Matchday ${context.md}: ${feature}`;
  const goals = matches.reduce((n, m) => n + m.score[0] + m.score[1], 0),
    draws = matches.filter((m) => m.score[0] === m.score[1]).length;
  const total = context.fixtureCount,
    partial = matches.length < total;
  let tableSentence = leader
    ? `${leader.team} ${leadChanged ? 'move to the top of' : 'head'} the regular-season table with ${leader.pts} points.`
    : '';
  if (leader && runner && leader.pts === runner.pts)
    tableSentence += ` They are level on points with ${runner.team}.`;
  else if (leader && runner)
    tableSentence += ` The gap to ${runner.team} is ${leader.pts - runner.pts} ${leader.pts - runner.pts === 1 ? 'point' : 'points'}.`;
  const lede = `${matches.length} ${matches.length === 1 ? 'match produced' : 'matches produced'} ${goals} goals${draws ? ` and ${draws} ${draws === 1 ? 'draw' : 'draws'}` : ''}. ${tableSentence}${partial ? ` This is a partial round-up: ${total - matches.length} ${total - matches.length === 1 ? 'fixture remains' : 'fixtures remain'} on this matchday.` : ''}`;
  const players = context.matches
    .flatMap((c) => c.facts.players)
    .filter((p) => p.grade !== null)
    .sort(
      (a, b) =>
        b.grade - a.grade ||
        b.goals + b.assists - a.goals - a.assists ||
        (a.id || a.name).localeCompare(b.id || b.name)
    );
  const motm = players[0];
  const lookAhead = partial
    ? `Complete the remaining ${total - matches.length} matchday ${context.md} ${total - matches.length === 1 ? 'fixture' : 'fixtures'} for a full round-up.`
    : context.nextRound
      ? `Matchday ${context.nextRound.matchday} brings ${context.nextRound.matches.length} scheduled fixtures. ${context.remaining} regular-season ${context.remaining === 1 ? 'matchday remains' : 'matchdays remain'} after this round.`
      : context.outstandingEarlier
        ? `${context.outstandingEarlier} earlier regular-season ${context.outstandingEarlier === 1 ? 'fixture still needs' : 'fixtures still need'} to be completed before playoff qualification.`
        : 'The regular-season schedule is complete. Playoff qualification is the next stage.';
  return {
    editionVersion: 3,
    headline,
    subheadline: `Season ${context.season} · ${partial ? 'Partial round-up' : 'Matchday edition'} · ${matches.length}/${total} fixtures covered`,
    lede,
    matchReports,
    stories: stories.slice(0, 5),
    tableWatch,
    nextRound: context.nextRound,
    coverage: { completed: matches.length, total, partial },
    manOfMatchday: motm
      ? {
          id: motm.id,
          name: motm.name,
          team: motm.team,
          reason: `${motm.goals} goals, ${motm.assists} assists and a ${motm.grade}/5 match grade.`,
          provisional: partial,
        }
      : null,
    byTheNumbers: [
      [goals, 'goal', 'goals'],
      [draws, 'draw', 'draws'],
      [context.matches.filter((c) => c.facts.cleanSheet).length, 'clean sheet', 'clean sheets'],
      [context.matches.filter((c) => c.facts.extended).length, 'extended match', 'extended matches'],
      [context.matches.filter((c) => c.facts.clockEnded).length, 'clock finish', 'clock finishes'],
    ].map(([n, singular, plural]) => `${n} ${n === 1 ? singular : plural}`),
    lookAhead,
    lore: context.lore || '',
    sources: [
      { label: `Results and player statistics · matchday ${context.md}`, href: '#season/' + context.md },
      { label: 'Historical context · archive', href: '#archive' },
      { label: 'Grade formula and award eligibility', href: '#controls' },
    ],
    editorialNote:
      'Match facts and table positions come from saved results. Interviews are fictional. Goal-by-goal claims appear only when a complete scoring order is recorded.',
    context,
  };
}
module.exports = { writeReport };
