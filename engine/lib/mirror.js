// Diagnostic reflection: keep teams and kickoff unchanged while exchanging ends.
function mirrorMatch(match) {
  const height=match.pitchSize[1];
  const point=p=>Array.isArray(p) && Number.isFinite(p[1]) ? [p[0],height-p[1],...p.slice(2)] : p;
  for(const team of [match.kickOffTeam,match.secondTeam])for(const p of team.players)for(const key of ['currentPOS','originPOS','intentPOS'])p[key]=point(p[key]);
  match.ball.position=point(match.ball.position);
  match.ball.ballOverIterations=match.ball.ballOverIterations.map(point);
  match.ball.direction={north:'south',south:'north',northeast:'southeast',southeast:'northeast',northwest:'southwest',southwest:'northwest'}[match.ball.direction] || match.ball.direction;
  match.half=match.half%2?match.half+1:match.half-1;
  return match;
}
module.exports={mirrorMatch};
