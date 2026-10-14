// Shared selection for the model, engine, ratings and lineup editor.
function lineup(team) {
  const available = (team.players || []).filter(p => !p.injured);
  const ordered = [...available.filter(p => p.starter), ...available.filter(p => !p.starter)];
  const keeper = ordered.find(p => p.position === 'GK');
  return [...(keeper ? [keeper] : []), ...ordered.filter(p => p !== keeper && p.position !== 'GK'), ...ordered.filter(p => p !== keeper && p.position === 'GK')].slice(0, 6);
}
function captain(team) {
  const selected = lineup(team);
  return selected.find(p => p.name === team.captain) || selected.find(p => p.captain) || selected[0];
}
function rosterIssues(team) {
  const selected = lineup(team), issues = [];
  if (selected.length < 6) issues.push('needs at least six available players');
  if (!selected.some(p => p.position === 'GK')) issues.push('needs an available goalkeeper');
  if ((team.players || []).filter(p => p.captain).length !== 1) issues.push('needs exactly one captain');
  return issues;
}
module.exports = { lineup, captain, rosterIssues };
