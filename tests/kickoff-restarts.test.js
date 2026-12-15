const test = require('node:test');
const assert = require('assert/strict');
const engine = require('../engine/engine');
const variables = require('../engine/lib/setVariables');
const positions = require('../engine/lib/setPositions');
const {mirrorMatch} = require('../engine/lib/mirror');
const {prepareTeam} = require('../simulate');
const league = require('./fixtures/runtime/league.json');
const pitch = require('./fixtures/runtime/pitch.json');

async function fixture() {
  return engine.initiateGame(prepareTeam(league.teams[0]).engineTeam, prepareTeam(league.teams[1]).engineTeam, pitch);
}
function fixedRandom(fn) {
  const previous = Math.random;
  Math.random = () => 0.5;
  try { return fn(); } finally { Math.random = previous; }
}
function dirty(match) {
  for (const team of [match.kickOffTeam, match.secondTeam]) {
    team.intent = 'attack';
    for (const player of team.players) {
      player.currentPOS = [40, 50]; player.intentPOS = [390, 590];
      player.offside = true; player.action = 'penalty'; player.hasBall = true;
    }
  }
  Object.assign(match.ball, {position:[190, -1, 8], power:180, kickType:'shot', saveAttempts:['old-keeper'], restart:'freeKick',
    ballOverIterations:[[190,-2,7]], direction:'northwest', lastTouch:{playerID:'old', playerName:'old', teamID:'old', iterations:42, bodyPart:'head', deflection:true}});
  match.ballIntended = [190, -4, 0]; match.endIteration = true;
}
function transient(match) {
  return {ball:match.ball, teams:[match.kickOffTeam,match.secondTeam].map(t => ({intent:t.intent, players:t.players.map(p => ({currentPOS:p.currentPOS, intentPOS:p.intentPOS, hasBall:p.hasBall, action:p.action, offside:p.offside}))}))};
}
function assertReady(match, team, direction = team.players[0].originPOS[1] < 300 ? 'south' : 'north') {
  assert.deepEqual(match.ball.position, [200,300,0]);
  assert.equal(match.ball.withTeam, team.teamID); assert.equal(match.ball.withPlayer, true);
  const holders = [match.kickOffTeam,match.secondTeam].flatMap(t => t.players).filter(p => p.hasBall);
  assert.equal(holders.length,1); assert.equal(match.ball.Player,holders[0].playerID);
  assert.equal(match.ball.lastTouch.playerID,holders[0].playerID); assert.equal(match.ball.lastTouch.teamID,team.teamID);
  assert.equal(match.ball.lastTouch.iterations,0); assert.equal(match.ball.lastTouch.bodyPart,''); assert.equal(match.ball.lastTouch.deflection,false);
  assert.deepEqual(match.ball.ballOverIterations,[]); assert.deepEqual(match.ball.saveAttempts,[]);
  assert.equal(match.ball.power,0); assert.equal(match.ball.kickType,null); assert.equal(match.ball.restart,undefined);
  assert.equal(match.ballIntended,undefined);
  assert.equal(match.ball.direction,direction);
  for(const t of [match.kickOffTeam,match.secondTeam]){
    assert.equal(t.intent,t===team?'attack':'defend');
    for(const p of t.players){
      assert.equal(p.action,'none'); assert.equal(p.offside,false);
      if(p.currentPOS[0]!=='NP')assert.deepEqual(p.intentPOS,p.currentPOS);
    }
  }
}

test('opening and post-goal kickoff entry points produce the same clean state',async()=>{
  const base=await fixture();
  for(const side of ['kickOffTeam','secondTeam']){
    const opening=structuredClone(base),restart=structuredClone(base);dirty(restart);
    fixedRandom(()=>variables.koDecider(opening[side],opening));
    fixedRandom(()=>positions.setBallSpecificGoalScoreValue(restart,restart[side]));
    assertReady(opening,opening[side]);assertReady(restart,restart[side]);
    assert.deepEqual(transient(opening),transient(restart));assert.equal(restart.endIteration,undefined);
  }
});

test('kickoff reset preserves fitness, identities, skills, statistics and the match clock',async()=>{
  const match=await fixture();dirty(match);match.iteration=804;match.half=2;
  match.kickOffTeamStatistics.goals=3;match.secondTeamStatistics.shots.total=12;
  for(const t of [match.kickOffTeam,match.secondTeam])for(const p of t.players){p.fitness=47;p.stats.goals=2;}
  const snapshot=()=>({iteration:match.iteration,half:match.half,stats:[match.kickOffTeamStatistics,match.secondTeamStatistics],players:[match.kickOffTeam,match.secondTeam].flatMap(t=>t.players.map(p=>({id:p.id,playerID:p.playerID,teamID:p.teamID,fitness:p.fitness,skill:p.skill,stats:p.stats,originPOS:p.originPOS,captain:p.captain})))});
  const before=structuredClone(snapshot());fixedRandom(()=>positions.setBallSpecificGoalScoreValue(match,match.secondTeam));
  assertReady(match,match.secondTeam);assert.deepEqual(snapshot(),before);
  const taker=match.secondTeam.players.find(p=>p.hasBall);
  taker.currentPOS[0]+=1;assert.deepEqual(taker.intentPOS,[200,300]);assert.deepEqual(match.ball.position,[200,300,0]);
});

test('kickoffs mirror between ends for either team without stale shot or offside state',async()=>{
  const base=await fixture();
  for(const side of ['kickOffTeam','secondTeam']){
    const a=structuredClone(base);dirty(a);const b=mirrorMatch(structuredClone(a));
    fixedRandom(()=>positions.setBallSpecificGoalScoreValue(a,a[side]));
    fixedRandom(()=>positions.setBallSpecificGoalScoreValue(b,b[side]));
    assertReady(a,a[side]);assertReady(b,b[side]);mirrorMatch(b);
    assert.deepEqual(transient(a),transient(b));
  }
});

test('both goal handlers credit the scorer and give the conceding team one clean kickoff',async()=>{
  for(const side of ['kickOffTeam','secondTeam']){
    const match=await fixture();dirty(match);
    const scorer=match[side].players[4],conceding=side==='kickOffTeam'?'secondTeam':'kickOffTeam';
    match.ball.lastTouch={playerName:scorer.name,playerID:scorer.playerID,teamID:match[side].teamID,deflection:false};
    fixedRandom(()=>positions[side==='kickOffTeam'?'setKickOffTeamGoalScored':'setSecondTeamGoalScored'](match));
    assertReady(match,match[conceding]);assert.equal(match[side+'Statistics'].goals,1);
    assert.equal(scorer.stats.goals,1);assert.equal(match[conceding+'Statistics'].goals,0);
    assert.ok(match.iterationLog.includes(`Goal Scored by - ${scorer.name} - (${match[side].name})`));
    assert.equal(match.endIteration,true);
    await engine.playIteration(match);
    assertReady(match,match[conceding],'wait');assert.equal(match[side+'Statistics'].goals,1);
    assert.equal(match.endIteration,undefined);
  }
});

test('own goals retain their event attribution and restart for the conceding side',async()=>{
  const match=await fixture(),scorer=match.kickOffTeam.players[1];dirty(match);
  match.ball.lastTouch.playerName=scorer.name;
  fixedRandom(()=>positions.setSecondTeamGoalScored(match));
  assertReady(match,match.kickOffTeam);assert.equal(match.secondTeamStatistics.goals,1);
  assert.equal(scorer.stats.goals,0);assert.ok(match.iterationLog.some(line=>line.startsWith('Goal Scored by - '+scorer.name)));
});

test('second-half kickoff also clears prior flight and forced actions after changing ends',async()=>{
  const match=await fixture();dirty(match);await engine.startSecondHalf(match);
  assert.equal(match.half,2);assert.equal(match.endIteration,undefined);assertReady(match,match.secondTeam);
});

test('kickoffs do not return an inactive player to play or give them the ball',async()=>{
  const match=await fixture();match.kickOffTeam.players[5].currentPOS=['NP','NP'];
  match.kickOffTeam.players[5].intentPOS=['NP','NP'];match.kickOffTeam.players[5].hasBall=true;
  fixedRandom(()=>positions.setBallSpecificGoalScoreValue(match,match.kickOffTeam));
  assertReady(match,match.kickOffTeam);assert.deepEqual(match.kickOffTeam.players[5].currentPOS,['NP','NP']);
  assert.equal(match.ball.Player,match.kickOffTeam.players[4].playerID);
});

const { applyOpeningKickoff } = require('../lib/engine-match');

test('the opening kickoff can be handed to the second slot', async () => {
  const match = await fixture();
  assert.equal(applyOpeningKickoff(match, 'second'), match);
  assertReady(match, match.secondTeam);
  const holder = [match.kickOffTeam, match.secondTeam].flatMap((t) => t.players).find((p) => p.hasBall);
  assert.ok(match.secondTeam.players.includes(holder), 'the holder belongs to the second slot');
});

test('the default opening kickoff is untouched and draws nothing; an unknown value throws', async () => {
  const match = await fixture();
  const before = JSON.stringify(transient(match));
  const random = Math.random;
  let draws = 0;
  Math.random = () => { draws++; return 0.5; };
  try {
    applyOpeningKickoff(match, undefined);
    applyOpeningKickoff(match, 'first');
  } finally { Math.random = random; }
  assert.equal(draws, 0);
  assert.equal(JSON.stringify(transient(match)), before);
  assertReady(match, match.kickOffTeam);
  for (const bad of ['Second', null, '']) assert.throws(() => applyOpeningKickoff(match, bad), /openingKickoff must be 'first' or 'second'/);
});
