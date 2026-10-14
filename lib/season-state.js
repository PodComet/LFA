function seasonState(schedule, history) {
  const remaining = schedule.matchdays
    .flatMap((d) => d.matches)
    .filter((m) => m.status !== 'completed').length;
  const developed = !!history.seasons.find((s) => s.number === schedule.season)?.developed;
  const phase = remaining
    ? 'regular'
    : !schedule.playoffs
      ? 'qualifying'
      : !schedule.playoffs.champion
        ? 'playoffs'
        : !schedule.awards
          ? 'awards'
          : !developed
            ? 'development'
            : 'ready';
  const messages = {
    regular: `${remaining} regular-season matches remaining`,
    qualifying: 'Regular season complete. Set up the playoffs.',
    playoffs: 'Play the remaining playoff fixtures.',
    awards: 'Champion decided. Calculate the season awards.',
    development: 'Awards saved. Apply player development once.',
    ready: 'Season complete. Ready to start the next season.',
  };
  return {
    phase,
    remaining,
    developed,
    message: messages[phase],
    steps: ['regular', 'qualifying', 'playoffs', 'awards', 'development', 'ready'],
  };
}
module.exports = { seasonState };
