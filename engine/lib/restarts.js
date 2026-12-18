const common = require('./common');
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

// Opening, post-goal and half-time kickoffs share the same transient state.
// The caller decides whether the current iteration needs to stop.
function kickOff(match, team) {
  if (team !== match.kickOffTeam && team !== match.secondTeam) throw new Error('Kickoff team is not in this match');
  const activeOutfielder = p => p && p.currentPOS[0] !== 'NP' && p.position !== 'GK';
  const available = team.players.filter(activeOutfielder);
  const preferred = [team.players[4], team.players[5]].filter(activeOutfielder);
  const candidates = preferred.length ? preferred : available.slice(-2);
  if (!candidates.length) throw new Error('Kickoff requires an active outfield player');
  const taker = candidates[common.getRandomNumber(0, candidates.length - 1)];
  const partner = candidates.find(p => p !== taker) || available.find(p => p !== taker);
  const [width, height] = match.pitchSize;
  const centre = [width / 2, height / 2];

  common.removeBallFromAllPlayers(match);
  for (const side of [match.kickOffTeam, match.secondTeam]) {
    side.intent = side === team ? 'attack' : 'defend';
    for (const p of side.players) {
      p.action = 'none';
      p.offside = false;
      if (p.currentPOS[0] !== 'NP') p.currentPOS = p.originPOS.slice(0, 2);
      p.intentPOS = p.currentPOS.slice();
    }
  }
  taker.currentPOS = centre.slice();
  taker.intentPOS = centre.slice();
  taker.hasBall = true;
  if (partner) {
    partner.currentPOS = [Math.min(width, centre[0] + 20), centre[1]];
    partner.intentPOS = partner.currentPOS.slice();
  }
  Object.assign(match.ball, {
    position: [...centre, 0], withPlayer: true, Player: taker.playerID, withTeam: team.teamID,
    direction: team.players[0].originPOS[1] < height / 2 ? 'south' : 'north',
    ballOverIterations: [], power: 0, kickType: null, saveAttempts: [],
    lastTouch: {playerName:taker.name, playerID:taker.playerID, teamID:team.teamID, bodyPart:'', iterations:0, deflection:false}
  });
  delete match.ball.restart;
  delete match.ballIntended;
  delete match.endIteration;
  return match;
}

// All restart distances are measured toward the attacking goal, at either end.
function freeKick(match, attacksDown) {
  const [width, height] = match.pitchSize;
  const attack = [match.kickOffTeam, match.secondTeam].find(t => (t.players[0].originPOS[1] < height / 2) === attacksDown);
  const defence = attack === match.kickOffTeam ? match.secondTeam : match.kickOffTeam;
  const forward = y => attacksDown ? y : height - y;
  const x = clamp(match.ball.position[0], 0, width), y = clamp(forward(match.ball.position[1]), 0, height);
  const kicker = attack.players[y < height / 6 ? 0 : y < height / 2 ? 3 : 5];
  common.removeBallFromAllPlayers(match);
  for (const p of attack.players) {
    p.action = 'none'; p.offside = false;
    const advance = p.position === 'GK' ? 8 : clamp(forward(p.originPOS[1]) + y - height / 2, 40, height - 45);
    p.currentPOS = [p.originPOS[0], forward(advance)];
  }
  for (const [i, p] of defence.players.entries()) {
    p.action = 'none'; p.offside = false;
    const wall = p.position !== 'GK' && i < 3 && y > height / 2;
    p.currentPOS = p.position === 'GK' ? [width / 2, forward(height - 8)]
      : wall ? [clamp(x + (width / 2 - x) * 0.25 + (i - 1.5) * 8, 5, width - 5), forward(clamp(y + 20, 20, height - 12))]
        : [p.originPOS[0], forward(clamp(forward(p.originPOS[1]), y + 12, height - 15))];
  }
  kicker.currentPOS = [x, forward(y)];
  kicker.hasBall = true;
  kicker.action = y >= height * 2 / 3 ? 'shoot' : 'pass';
  Object.assign(match.ball, {
    position: [x, forward(y), 0], ballOverIterations: [], withPlayer: true,
    Player: kicker.playerID, withTeam: attack.teamID, power: 0, kickType: null,
    saveAttempts: [], restart: 'freeKick', direction: attacksDown ? 'south' : 'north',
    lastTouch: {playerID:kicker.playerID, playerName:kicker.name, teamID:attack.teamID, iterations:0, deflection:false}
  });
  attack.intent = 'attack'; defence.intent = 'defend';
  match.endIteration = true;
  return match;
}
module.exports = {freeKick, kickOff};
