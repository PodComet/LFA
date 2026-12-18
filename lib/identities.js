const { randomUUID, createHash } = require('crypto');
const id = (prefix) => prefix + '_' + randomUUID();
function ensureLeague(league) {
  for (const team of [...league.teams, ...(league.nonLfaTeams || [])]) {
    team.id ||= id('club');
    for (const person of [...(team.players || []), ...(team.coach ? [team.coach] : [])])
      person.id ||= id(person.position ? 'player' : 'coach');
  }
  for (const person of [...(league.hallOfFame?.players || []), ...(league.hallOfFame?.coaches || [])])
    person.id ||= id(person.position ? 'player' : 'coach');
  league.transfers ||= [];
  return league;
}
function linkRecords(value, league) {
  const clubs = [...league.teams, ...(league.nonLfaTeams || [])];
  const club = (name) => clubs.find((t) => t.name === name);
  const person = (team, name) => {
    const matches = [
      ...(club(team)?.players || []),
      ...(club(team)?.coach ? [club(team).coach] : []),
      ...(league.hallOfFame?.players || []).filter((p) => (p.fromTeam || p.lastTeam) === team),
      ...(league.hallOfFame?.coaches || []).filter((p) => (p.fromTeam || p.lastTeam) === team),
    ].filter((p) => p.name === name);
    return matches.length === 1 ? matches[0] : null;
  };
  function walk(o, team) {
    if (!o || typeof o !== 'object') return;
    if (Array.isArray(o)) {
      o.forEach((x) => walk(x, team));
      return;
    }
    const ownTeam = typeof o.team === 'string' ? o.team : team;
    for (const key of [
      'team',
      'home',
      'away',
      'team1',
      'team2',
      'higherSeed',
      'lowerSeed',
      'champion',
      'winner',
    ])
      if (typeof o[key] === 'string' && club(o[key])) o[key + 'Id'] ||= club(o[key]).id;
    if (o.name && ownTeam) {
      o.id ||= person(ownTeam, o.name)?.id;
      if (!o.id) {
        o.id =
          'legacy_' +
          createHash('sha256')
            .update(ownTeam + '|' + o.name)
            .digest('hex')
            .slice(0, 24);
        o.identitySource = 'Unmatched legacy record';
      }
    }
    if (o.coach && typeof o.coach === 'string') o.coachId ||= person(ownTeam, o.coach)?.id;
    for (const key of ['scorer', 'assister', 'player', 'off', 'captain'])
      if (typeof o[key] === 'string') o[key + 'Id'] ||= person(ownTeam, o[key])?.id;
    for (const [key, child] of Object.entries(o))
      if (child && typeof child === 'object') {
        if (['playerStats', 'playerGrades', 'goalEvents', 'coaches'].includes(key)) {
          walk(child.home, o.home);
          walk(child.away, o.away);
        } else walk(child, ownTeam);
      }
  }
  walk(value);
  return value;
}
function refreshNames(value, league) {
  const names = new Map();
  for (const t of [...league.teams, ...(league.nonLfaTeams || [])]) {
    names.set(t.id, t.name);
    for (const p of [...t.players, ...(t.coach ? [t.coach] : [])]) names.set(p.id, p.name);
  }
  function walk(o) {
    if (!o || typeof o !== 'object') return;
    if (o.id && o.name && names.has(o.id)) o.name = names.get(o.id);
    for (const key of [
      'team',
      'home',
      'away',
      'team1',
      'team2',
      'higherSeed',
      'lowerSeed',
      'champion',
      'winner',
      'scorer',
      'assister',
      'player',
      'off',
      'captain',
      'coach',
    ])
      if (o[key + 'Id'] && names.has(o[key + 'Id'])) o[key] = names.get(o[key + 'Id']);
    Object.values(o).forEach(walk);
  }
  walk(value);
  return value;
}
function recordTransfer(league, player, src, dst, season) {
  league.transfers.push({
    id: id('transfer'),
    personId: player.id,
    ...(player.position ? { playerId: player.id } : { coachId: player.id }),
    player: player.name,
    fromId: src.id,
    from: src.name,
    toId: dst.id,
    to: dst.name,
    season,
    at: new Date().toISOString(),
  });
}
module.exports = { ensureLeague, linkRecords, refreshNames, recordTransfer };
