//------------------------
//    NPM Modules
//------------------------
const common = require('./lib/common')
const setPositions = require('./lib/setPositions')
const setVariables = require('./lib/setVariables')
const playerMovement = require('./lib/playerMovement')
const ballMovement = require('./lib/ballMovement')
const validate = require('./lib/validate')
const actions = require('./lib/actions')

//------------------------
//    Functions
//------------------------
async function initiateGame(team1, team2, pitchDetails) {
  validate.validateArguments(team1, team2, pitchDetails)
  validate.validateTeam(team1)
  validate.validateTeam(team2)
  validate.validatePitch(pitchDetails)
  let matchDetails = setVariables.populateMatchDetails(team1, team2, pitchDetails)
  let kickOffTeam = setVariables.setGameVariables(matchDetails.kickOffTeam)
  let secondTeam = setVariables.setGameVariables(matchDetails.secondTeam)
  setPositions.switchSide(matchDetails, secondTeam)
  kickOffTeam = setVariables.koDecider(kickOffTeam, matchDetails)
  matchDetails.iterationLog.push(`Team to kick off - ${kickOffTeam.name}`)
  matchDetails.iterationLog.push(`Second team - ${secondTeam.name}`)
  matchDetails.kickOffTeam = kickOffTeam
  matchDetails.secondTeam = secondTeam
  return matchDetails
}

async function playIteration(matchDetails) {
  matchDetails.iteration = (matchDetails.iteration || 0) + 1
  let closestPlayerA = {
    'name': '',
    'position': 100000
  }
  let closestPlayerB = {
    'name': '',
    'position': 100000
  }
  validate.validateMatchDetails(matchDetails)
  validate.validateTeamSecondHalf(matchDetails.kickOffTeam)
  validate.validateTeamSecondHalf(matchDetails.secondTeam)
  validate.validatePlayerPositions(matchDetails)
  matchDetails.iterationLog = []
  matchDetails.iterationLog.push(`Ball start position: ${matchDetails.ball.position}`)
  let { kickOffTeam, secondTeam } = matchDetails
  common.matchInjury(matchDetails, kickOffTeam)
  common.matchInjury(matchDetails, secondTeam)
  matchDetails = ballMovement.moveBall(matchDetails)
  if (matchDetails.endIteration == true) {
    delete matchDetails.endIteration
    return matchDetails
  }
  playerMovement.closestPlayerToBall(closestPlayerA, kickOffTeam, matchDetails)
  playerMovement.closestPlayerToBall(closestPlayerB, secondTeam, matchDetails)
  setPositions.setIntentPosition(matchDetails)
  let koTeamMoves = playerMovement.decideMovement(closestPlayerA, kickOffTeam, secondTeam, matchDetails)
  let stMoves = playerMovement.decideMovement(closestPlayerB, secondTeam, kickOffTeam, matchDetails)
  let koTeamMovesBallMoves = actions.extractBallActions(koTeamMoves, 'ball')
  let koTeamAllOtherMoves = actions.extractBallActions(koTeamMoves, 'movement')
  let stMovesBallMoves = actions.extractBallActions(stMoves, 'ball')
  let stAllOtherMoves = actions.extractBallActions(stMoves, 'movement')
  // Alternate contact priority instead of always resolving kickoff-team players first.
  const movements = [[koTeamAllOtherMoves, kickOffTeam, secondTeam], [stAllOtherMoves, secondTeam, kickOffTeam]]
  if (matchDetails.iteration % 2 === 0) movements.reverse()
  for (const [moves, team, opp] of movements) playerMovement.movePlayers(moves, team, opp, matchDetails)
  if (matchDetails.endIteration) return matchDetails

  let allBallMoves = [...koTeamMovesBallMoves, ...stMovesBallMoves]
  let validBallMoves = allBallMoves.filter(m => m.player.hasBall === true && m.player.playerID === matchDetails.ball.Player)
  if (validBallMoves.length > 0) {
    const chosenMove = validBallMoves[common.getRandomNumber(0, validBallMoves.length - 1)]
    const { player } = chosenMove
    let team, opp
    if (player.teamID === kickOffTeam.teamID) {
      team = kickOffTeam
      opp = secondTeam
    } else {
      team = secondTeam
      opp = kickOffTeam
    }
    if (team.teamID === kickOffTeam.teamID) {
      matchDetails.kickOffTeam = playerMovement.executeBallAction(chosenMove, team, opp, matchDetails)
    } else {
      matchDetails.secondTeam = playerMovement.executeBallAction(chosenMove, team, opp, matchDetails)
    }
  }
  if (matchDetails.ball.ballOverIterations.length == 0 || matchDetails.ball.withTeam != '') {
    playerMovement.checkOffside(kickOffTeam, secondTeam, matchDetails)
  }
  matchDetails.iterationLog.push(`Ball end position: ${matchDetails.ball.position}`)
  return matchDetails
}

async function startSecondHalf(matchDetails) {
  validate.validateMatchDetails(matchDetails)
  validate.validateTeamSecondHalf(matchDetails.kickOffTeam)
  validate.validateTeamSecondHalf(matchDetails.secondTeam)
  validate.validatePlayerPositions(matchDetails)
  let { kickOffTeam, secondTeam } = matchDetails
  setPositions.switchSide(matchDetails, kickOffTeam)
  setPositions.switchSide(matchDetails, secondTeam)
  setPositions.setBallSpecificGoalScoreValue(matchDetails, matchDetails.secondTeam)
  matchDetails.iterationLog = [`Second Half Started: ${matchDetails.secondTeam.name} to kick offs`]
  matchDetails.half++
  return matchDetails
}

module.exports = {
  initiateGame,
  playIteration,
  startSecondHalf
}
