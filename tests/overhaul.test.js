const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path');
const game=require('../lib/gameplay'),reports=require('../lib/reports'),{lineup}=require('../lib/lineup');
const {startServer}=require('./helpers/server');
const league=require('./fixtures/runtime/league.json');
test('round robin supports 4–15 teams, byes, unique fixtures and balanced home advantage',()=>{
  for(let n=4;n<=15;n++){
    const names=Array.from({length:n},(_,i)=>'Team '+i),top=new Set(names.slice(0,Math.ceil(n/2))),days=game.roundRobin(names,top),games=days.flatMap(d=>d.matches);
    assert.equal(games.length,n*(n-1)/2);assert.equal(new Set(games.map(m=>[m.home,m.away].sort().join('|'))).size,games.length);
    for(const d of days){const teams=d.matches.flatMap(m=>[m.home,m.away]);assert.equal(new Set(teams).size,teams.length)}
    for(const name of names)assert.equal(games.filter(m=>m.home===name).length,n%2===0&&top.has(name)?n/2:Math.floor((n-1)/2));
    const po=game.playoffBracket(names.map(team=>({team})));assert.equal(po.qualifiers,Math.min(8,2**Math.floor(Math.log2(n))))
  }
});
test('lineup respects selection and injuries, and youth intake repairs a short roster deterministically',()=>{
  const t=structuredClone(league.teams[0]);t.players.forEach((p,i)=>{p.starter=i>=2;p.injured=false});t.players[2].injured=true;
  assert.equal(lineup(t).length,6);assert.equal(lineup(t)[0].position,'GK');assert.ok(!lineup(t).some(p=>p.injured));
  t.players=t.players.slice(1,4);const copy=structuredClone(t);assert.deepEqual(game.youthIntake(t,16),game.youthIntake(copy,16));assert.equal(t.players.length,10);assert.deepEqual(game.rosterIssues(t),[])
});
test('engine gives starters and substitutes their team identity and keeps the ball with a dribbler',async()=>{
  const engine=require('../engine/engine'),{prepareTeam,performSubstitutions}=require('../simulate'),movement=require('../engine/lib/playerMovement');
  const a=prepareTeam(league.teams[0]),b=prepareTeam(league.teams[1]);const md=await engine.initiateGame(a.engineTeam,b.engineTeam,require('./fixtures/runtime/pitch.json'));
  for(const t of [md.kickOffTeam,md.secondTeam])assert.ok(t.players.every(p=>p.teamID===t.teamID));
  const p=md.kickOffTeam.players.find(p=>p.hasBall),before=p.currentPOS.slice();movement.movePlayers([{player:p,action:'run',move:[1,1]}],md.kickOffTeam,md.secondTeam,md);assert.deepEqual(md.ball.position.slice(0,2),[before[0]+1,before[1]+1]);
  const starter=md.kickOffTeam.players.find(p=>!p.hasBall);starter.fitness=30;
  performSubstitutions(md.kickOffTeam.players,{made:0,max:1,subs:[structuredClone(starter)],log:[]},'Test','0-0',[]);assert.ok(md.kickOffTeam.players.every(p=>p.teamID===md.kickOffTeam.teamID));
});
test('kick power reaches the ball simulation, rather than making every keeper save automatic',async()=>{
  const {prepareTeam}=require('../simulate'),engine=require('../engine/engine'),ball=require('../engine/lib/ballMovement');
  const md=await engine.initiateGame(prepareTeam(league.teams[0]).engineTeam,prepareTeam(league.teams[1]).engineTeam,require('./fixtures/runtime/pitch.json'));
  ball.calcBallMovementOverTime(md,180,[200,590],md.kickOffTeam.players[5],'shot');assert.equal(md.ball.power,180);
});
test('archived seasons feed rivalries and careers without duplicates',()=>{
  const h=reports.mergeHistory({archivedSeasons:[{number:1,champion:'A',matchResults:Array(4).fill({home:'A',away:'B',score:[5,2]}),playerSeasonStats:[{name:'X',appearances:4,goals:3}]}]},{seasons:[{number:2,matchResults:[]}]});
  assert.equal(reports.h2h(h,'A','B').meetings,4);assert.equal(reports.derby(h,'A','B').derby,true);assert.deepEqual(reports.titlesFor(h,'A'),[1]);assert.equal(reports.careerSummary(h,'X').goals,3);
});
test('Claude editorial validation preserves facts and rejects invented interviewees',async()=>{
  const local={context:{},headline:'Local',matchReports:[{home:league.teams[0].name,away:league.teams[1].name,score:[5,2],body:'Fixed factual body',interview:{}}]};
  const editorial={headline:'Title',subheadline:'Subtitle',lede:'Lead',lookAhead:'Next round',matchReports:[{home:local.matchReports[0].home,away:local.matchReports[0].away,title:'Report',keyMoment:'A goal',interview:{interviewee:league.teams[0].coach.name,team:league.teams[0].name,role:'coach',questions:[{q:'How was the match?',a:'We worked together.'}]}}]};
  const client={messages:{parse:async args=>{assert.equal(args.output_config.format.type,'json_schema');return {stop_reason:'end_turn',parsed_output:editorial,usage:{input_tokens:1,output_tokens:1}}}}};
  const result=await reports.aiReport(local,league,client,{});assert.deepEqual(result.matchReports[0].score,[5,2]);assert.equal(result.matchReports[0].body,'Fixed factual body');
  editorial.matchReports[0].interview.interviewee='Not in this league';assert.throws(()=>reports.mergeEditorial(local,editorial,league),/not on the named roster/);
});
test('mutations serialize, refresh the page, and reject unsafe roster/development requests',async()=>{
  const srv=await startServer();const post=(url,body)=>fetch(srv.baseUrl+url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  try {
    const responses=await Promise.all([post('/api/simulate/1/0',{method:'model'}),post('/api/simulate/1/0',{method:'model'})]);assert.deepEqual(responses.map(r=>r.status).sort(),[200,400]);
    const match=(await (await fetch(srv.baseUrl+'/api/schedule')).json()).matchdays[0].matches[0];const page=await(await fetch(srv.baseUrl+'/')).text();assert.ok(page.includes('"matchResults":[{'));
    assert.equal((await post('/api/develop-season',{})).status,400);assert.equal((await post('/api/lineup',{team:match.home,players:[],captain:'nobody'})).status,400);
    const report=await post('/api/generate-report/1',{engine:'local'});assert.equal(report.status,200);
    const before=(await report.json()).report;
    const again=await(await post('/api/generate-report/1',{engine:'local',force:true})).json();assert.equal(again.report.headline,before.headline);assert.deepEqual(again.report.matchReports,before.matchReports);
    const edit={home:match.playerStats.home.map((p,i)=>({name:p.name,goals:i===0?5:0,assists:0})),away:match.playerStats.away.map((p,i)=>({name:p.name,goals:i===0?2:0,assists:0}))};
    assert.equal((await post('/api/edit-match-stats/1/0',edit)).status,200);assert.equal((await fetch(srv.baseUrl+'/api/report/1')).status,404);
    const history=JSON.parse(fs.readFileSync(path.join(srv.dataDir,'history.json'))).seasons.find(s=>s.number===15);assert.deepEqual(history.matchResults[0].score,[5,2]);assert.equal(history.playerSeasonStats.reduce((n,p)=>n+p.goals,0),7);assert.ok(history.coachSeasonStats.some(c=>c.team===match.home&&c.won===1));
  }finally{await srv.stop()}
});
