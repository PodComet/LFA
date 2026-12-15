// Synthetic equal squad for read-only experiments; same build as scripts/calibrate-physics.js squad().
function equalSquad(league, label, { saving = 70, fitness = 100 } = {}) {
  const team = structuredClone(league.teams.find((t) => t.players.length >= 8));
  team.name = label;
  team.id = 'calibration-' + label;
  team.coach = null;
  team.rating = '70';
  team.players.forEach((p, i) => {
    p.id = label + '-' + i;
    p.name = label + ' Player ' + i;
    p.fitness = fitness;
    p.rating = '70';
    p.injured = false;
    for (const key of Object.keys(p.skill)) p.skill[key] = '70';
    if (p.position === 'GK') p.skill.saving = String(saving);
  });
  return team;
}

module.exports = { equalSquad };
