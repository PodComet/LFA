const test=require('node:test'),assert=require('assert/strict');
const {prepareTeam}=require('../simulate'),engine=require('../engine/engine');
const ball=require('../engine/lib/ballMovement'),actions=require('../engine/lib/actions'),keeperLogic=require('../engine/lib/goalkeeper');
const {mirrorMatch}=require('../engine/lib/mirror');
const {mulberry32}=require('../lib/faces');
const league=require('./fixtures/runtime/league.json'),pitch=require('./fixtures/runtime/pitch.json');
async function fixture(){return engine.initiateGame(prepareTeam(league.teams[0]).engineTeam,prepareTeam(league.teams[1]).engineTeam,pitch);}
function withRandom(random,fn){const old=Math.random;Math.random=random;try{return fn();}finally{Math.random=old;}}
function incoming(md,saving=70){
  const keeper=md.secondTeam.players[0];keeper.skill.saving=String(saving);keeper.skill.agility='70';keeper.skill.jumping='70';keeper.height=180;keeper.currentPOS=[200,590];
  Object.assign(md.ball,{position:[200,584,0],kickType:'shot',power:180,withPlayer:false,withTeam:'',Player:'',saveAttempts:[],ballOverIterations:[[200,596,0]]});
  md.ball.lastTouch={teamID:md.kickOffTeam.teamID,playerID:md.kickOffTeam.players[5].playerID,playerName:md.kickOffTeam.players[5].name,iterations:5};
  for(const team of [md.kickOffTeam,md.secondTeam])for(const p of team.players)p.hasBall=false;
  return keeper;
}
test('reachable shot trials show a monotonic keeper skill effect and identical outcomes at mirrored ends',async()=>{
  const base=await fixture(),counts={30:0,55:0,70:0,90:0};
  for(let i=0;i<1000;i++)for(const saving of [30,55,70,90]){
    const a=structuredClone(base),keeper=incoming(a,saving),b=mirrorMatch(structuredClone(a));
    const savedA=withRandom(mulberry32(80000+i),()=>keeperLogic.trySave(a,keeper,a.secondTeam,[200,584,0],[200,596,0]));
    const savedB=withRandom(mulberry32(80000+i),()=>keeperLogic.trySave(b,b.secondTeam.players[0],b.secondTeam,[200,16,0],[200,4,0]));
    assert.equal(savedA,savedB);
    counts[saving]+=Number(savedA);
  }
  assert.ok(counts[30]<counts[55]&&counts[55]<counts[70]&&counts[70]<counts[90],JSON.stringify(counts));
  assert.ok(counts[90]-counts[55]>150,JSON.stringify(counts));
  assert.ok(counts[90]<850 && counts[30]>50,JSON.stringify(counts));
});
test('a swept shot can be saved between frames and the catch position is not overwritten',async()=>{
  const md=await fixture(),keeper=incoming(md);
  const position=withRandom(()=>0,()=>ball.resolveBallMovement(md.kickOffTeam.players[5],md));
  assert.equal(md.ball.Player,keeper.playerID);assert.equal(md.ball.withTeam,md.secondTeam.teamID);
  assert.deepEqual(position,[200,590,0]);assert.deepEqual(md.ball.position,position);
  assert.equal(keeper.stats.saves,1);assert.equal(md.ball.ballOverIterations.length,0);
});
test('a keeper cannot reroll a failed save on every frame or count a backpass as a save',async()=>{
  const md=await fixture(),keeper=incoming(md);
  assert.equal(withRandom(()=>0.999,()=>keeperLogic.trySave(md,keeper,md.secondTeam,[200,584,0],[200,596,0])),false);
  assert.equal(withRandom(()=>0,()=>keeperLogic.trySave(md,keeper,md.secondTeam,[200,588,0],[200,591,0])),false);
  assert.equal(keeper.stats.saves,0);
  md.ball.saveAttempts=[];md.ball.kickType='pass';
  assert.equal(withRandom(()=>0,()=>keeperLogic.trySave(md,keeper,md.secondTeam,[200,584,0],[200,596,0])),false);
  md.ball.kickType='shot';md.ball.lastTouch.teamID=md.secondTeam.teamID;
  assert.equal(withRandom(()=>0,()=>keeperLogic.trySave(md,keeper,md.secondTeam,[200,584,0],[200,596,0])),false);
});
test('out-of-reach shots cannot be saved and goalkeeper movement mirrors without chasing midfield',async()=>{
  const md=await fixture(),keeper=incoming(md);
  assert.equal(withRandom(()=>0,()=>keeperLogic.trySave(md,keeper,md.secondTeam,[100,584,100],[100,596,100])),false);
  md.ball.position=[300,300,0];md.ball.kickType=null;md.ball.ballOverIterations=[];
  const mirrored=mirrorMatch(structuredClone(md));
  const a=keeperLogic.movement(md,keeper),b=keeperLogic.movement(mirrored,mirrored.secondTeam.players[0]);
  assert.equal(a[0],b[0]);assert.equal(a[1],-b[1]);
  for(let i=0;i<300;i++){const move=keeperLogic.movement(md,keeper);keeper.currentPOS=keeper.currentPOS.map((n,k)=>n+move[k]);}
  assert.ok(keeper.currentPOS[1]>=565);
  assert.ok(keeper.currentPOS[0]>=155 && keeper.currentPOS[0]<=245);
});
test('mirrored on-ball and defensive situations use the same action weights across roles and zones',async()=>{
  const base=await fixture();let checks=0;
  for(const hasBall of [false,true])for(const position of ['GK','CB','CM','ST'])for(const x of [0,165,200,235,400])for(const y of [0,10,30,180,300,420,575,590,600]){
    const md=structuredClone(base),p=md.kickOffTeam.players[5];p.position=position;p.currentPOS=[x,y];p.hasBall=hasBall;
    md.ball.position=[x+6,y+8,0];md.ball.withPlayer=!hasBall;md.ball.withTeam=hasBall?md.kickOffTeam.teamID:md.secondTeam.teamID;
    const reflected=mirrorMatch(structuredClone(md)),q=reflected.kickOffTeam.players[5];
    const a=actions.findPossActions(p,md.kickOffTeam,md.secondTeam,-6,-8,md);
    const b=actions.findPossActions(q,reflected.kickOffTeam,reflected.secondTeam,-6,8,reflected);
    assert.deepEqual(a,b,JSON.stringify({hasBall,position,x,y}));checks++;
  }
  assert.equal(checks,360);
});
test('shots and penalties credit the shooting team irrespective of pitch end or half',async()=>{
  const base=await fixture();
  for(const half of [1,2])for(const side of ['kickOffTeam','secondTeam'])for(const operation of ['shotMade','penaltyTaken']){
    const md=structuredClone(base);md.half=half;
    const team=md[side],p=team.players[5];p.currentPOS=side==='kickOffTeam'?[200,570]:[200,30];
    md.ball.position=[...p.currentPOS,0];
    withRandom(()=>0.5,()=>ball[operation](md,team,p));
    assert.equal(md[side+'Statistics'].shots.total,1);
    assert.equal(md[(side==='kickOffTeam'?'secondTeam':'kickOffTeam')+'Statistics'].shots.total,0);
  }
});

test('deflections travel through the pitch, preserve their new flight and identify the deflector',async()=>{
  const md=await fixture(),p=md.kickOffTeam.players[1];
  p.currentPOS=[200,40];
  Object.assign(md.ball,{position:[200,39,3],direction:'south',power:180,kickType:'pass',withPlayer:false,ballOverIterations:[[200,40,3],[200,45,2]]});
  md.ball.lastTouch={playerID:md.kickOffTeam.players[0].playerID,teamID:md.kickOffTeam.teamID,iterations:8};
  for(const t of [md.kickOffTeam,md.secondTeam])for(const other of t.players){other.hasBall=false;if(other!==p)other.currentPOS=[100,300];}
  withRandom(()=>0.5,()=>ball.resolveBallMovement(ball.setBPlayer([200,40]),md));
  assert.equal(md.secondTeamStatistics.goals,0);
  assert.equal(md.ball.kickType,'deflection');assert.equal(md.ball.lastTouch.playerID,p.playerID);
  assert.deepEqual(md.ball.position,[200,40,3]);assert.ok(md.ball.ballOverIterations.length>20);
  assert.ok(md.ball.power<100);
  assert.ok(md.ball.ballOverIterations.at(-1)[1]<0);
});

test('goal-bound rebounds, including own-team deflections, allow a goalkeeper save',async()=>{
  for(const sameTeam of [false,true]){
    const md=await fixture(),keeper=incoming(md);
    md.ball.kickType='deflection';md.ball.ballOverIterations=[[200,596,0],[200,601,0]];
    if(sameTeam)md.ball.lastTouch.teamID=md.secondTeam.teamID;
    assert.equal(withRandom(()=>0,()=>keeperLogic.trySave(md,keeper,md.secondTeam,[200,584,0],[200,596,0])),true);
    assert.equal(keeper.stats.saves,1);
  }
});

test('free kicks set possession at the foul and mirror the wall and attackers at either end',async()=>{
  const restarts=require('../engine/lib/setFreekicks');
  for(const y of [0,50,100,299,300,450,500,590,600]){
    const a=await fixture();a.ball.position=[190,y,0];
    const b=mirrorMatch(structuredClone(a));
    restarts.setTopFreekick(a);restarts.setBottomFreekick(b);
    assert.equal(a.ball.withPlayer,true);assert.deepEqual(a.ball.position,[190,y,0]);
    assert.equal(a.ball.ballOverIterations.length,0);assert.equal(a.kickOffTeamStatistics.goals,0);
    mirrorMatch(b);
    assert.deepEqual(a.ball,b.ball);
    assert.deepEqual(a.kickOffTeam.players,b.kickOffTeam.players);
    assert.deepEqual(a.secondTeam.players,b.secondTeam.players);
  }
});

test('a successful tackle changes possession without awarding a free kick',async()=>{
  const movement=require('../engine/lib/playerMovement'),md=await fixture();
  const attacker=md.kickOffTeam.players[4],defender=md.secondTeam.players[1];
  for(const t of [md.kickOffTeam,md.secondTeam])for(const p of t.players)p.hasBall=false;
  attacker.currentPOS=[200,300];defender.currentPOS=[200,300];attacker.hasBall=true;
  Object.assign(md.ball,{Player:attacker.playerID,withTeam:md.kickOffTeam.teamID,withPlayer:true,position:[200,300,0]});
  Object.assign(defender.skill,{tackling:'99',strength:'99'});Object.assign(attacker.skill,{agility:'1',strength:'1'});
  withRandom(()=>0.5,()=>movement.movePlayers([{player:defender,action:'tackle',move:[0,0]}],md.secondTeam,md.kickOffTeam,md));
  assert.equal(md.ball.Player,defender.playerID);assert.equal(defender.stats.tackles.on,1);
  assert.equal([...md.kickOffTeam.players,...md.secondTeam.players].filter(p=>p.hasBall).length,1);
  assert.equal(md.kickOffTeamStatistics.freekicks,0);assert.ok(!md.endIteration);
});

test('taking a loose ball clears every stale possession flag; offside awards the opponent',async()=>{
  const movement=require('../engine/lib/playerMovement'),md=await fixture();
  const player=md.secondTeam.players[4];player.currentPOS=[200,300];
  Object.assign(md.ball,{Player:'',withTeam:'',withPlayer:false,position:[200,300,0]});
  movement.movePlayers([{player,action:'run',move:[0,0]}],md.secondTeam,md.kickOffTeam,md);
  assert.equal([...md.kickOffTeam.players,...md.secondTeam.players].filter(p=>p.hasBall).length,1);
  assert.equal(md.ball.Player,player.playerID);
  Object.assign(md.ball,{Player:'',withTeam:'',withPlayer:false,position:[200,300,0]});player.hasBall=false;player.offside=true;
  withRandom(()=>0.5,()=>movement.movePlayers([{player,action:'run',move:[0,0]}],md.secondTeam,md.kickOffTeam,md));
  assert.equal(md.ball.withTeam,md.kickOffTeam.teamID);assert.equal(md.kickOffTeamStatistics.freekicks,1);
});

test('a kicker cannot instantly pick up the ball while waiting for their own kick to depart',async()=>{
  const movement=require('../engine/lib/playerMovement'),md=await fixture(),p=md.kickOffTeam.players[4];
  for(const t of [md.kickOffTeam,md.secondTeam])for(const player of t.players)player.hasBall=false;
  p.currentPOS=[200,300];
  Object.assign(md.ball,{position:[200,302,0],withPlayer:false,withTeam:'',Player:'',ballOverIterations:[[200,304,0]]});
  md.ball.lastTouch={playerID:p.playerID,teamID:md.kickOffTeam.teamID,iterations:2};
  movement.movePlayers([{player:p,action:'wait',move:[0,0]}],md.kickOffTeam,md.secondTeam,md);
  assert.equal(md.ball.withPlayer,false);assert.equal(p.hasBall,false);assert.equal(md.ball.ballOverIterations.length,1);
});

test('penalty takers, teammates and opponents mirror between ends',async()=>{
  const positions=require('../engine/lib/setPositions'),a=await fixture();
  const b=mirrorMatch(structuredClone(a));positions.setBottomPenalty(a);positions.setTopPenalty(b);mirrorMatch(b);
  assert.deepEqual(a.ball,b.ball);assert.deepEqual(a.kickOffTeam.players,b.kickOffTeam.players);
  assert.deepEqual(a.secondTeam.players,b.secondTeam.players);
  assert.notEqual(a.kickOffTeam.players.find(p=>p.hasBall).position,'GK');
});
