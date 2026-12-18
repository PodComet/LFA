const { lineup, rosterIssues } = require('./lineup');
const { ensureAppearance, hashStr, mulberry32 } = require('./faces');
function roundRobin(names, topHalf) {
  if (new Set(names).size !== names.length) throw new Error('A team can appear only once');
  const ring = [...names]; if (ring.length % 2) ring.push(null);
  const days = [];
  for (let round = 0; round < ring.length - 1; round++) {
    const matches = [];
    for (let i = 0; i < ring.length / 2; i++) {
      let home = ring[i], away = ring[ring.length - i - 1];
      if (!home || !away) continue;
      if ((round + i) % 2) [home, away] = [away, home];
      matches.push({ home, away, status: 'pending', score: null, method: null, playerStats: null, playerGrades: null, goalEvents: null });
    }
    days.push({ number: round + 1, matches }); ring.splice(1, 0, ring.pop());
  }
  // Orient fixtures so every team gets floor/ceil((n-1)/2) home games.
  const target = Math.floor((names.length - 1) / 2), counts = Object.fromEntries(names.map(n => [n, 0]));
  const extra = new Set(names.length % 2 === 0 ? [...names].sort((a,b)=>Number(topHalf?.has(b)||false)-Number(topHalf?.has(a)||false)).slice(0,names.length/2) : []);
  const desired = Object.fromEntries(names.map(n=>[n,target+Number(extra.has(n))]));
  const games = days.flatMap(d => d.matches); for (const m of games) counts[m.home]++;
  for (let pass = 0; pass < names.length * names.length; pass++) {
    const over = names.find(n => counts[n] > desired[n]);
    const under = names.find(n => counts[n] < desired[n]);
    if (!over && !under) break;
    const queue = [over], paths = new Map([[queue[0], []]]);
    let found;
    while (queue.length && !found) {
      const n = queue.shift();
      for (const game of games.filter(m => m.home === n)) if (!paths.has(game.away)) {
        const route = [...paths.get(n), game]; paths.set(game.away, route);
        if (counts[game.away] < desired[game.away]) { found = route; break; }
        queue.push(game.away);
      }
    }
    if (!found) break;
    for (const m of found) { counts[m.home]--; counts[m.away]++; [m.home,m.away] = [m.away,m.home]; }
  }
  return days;
}
function playoffBracket(standings) {
  const count = Math.min(8, 2 ** Math.floor(Math.log2(standings.length)));
  if (count < 2) throw new Error('Need at least two teams for playoffs');
  const names = standings.slice(0, count).map(r => r.team);
  const final = { team1: count === 2 ? names[0] : null, team2: count === 2 ? names[1] : null, score: null, winner: null, captain: null, venue: 'neutral' };
  return { qualifiers: count,
    quarterFinals: count === 8 ? [[0,7],[1,6],[2,5],[3,4]].map(([hi,lo]) => ({ higherSeed: names[hi], lowerSeed: names[lo], seedNums: [hi+1,lo+1], games: [], winner: null, seriesScore: null })) : [],
    semiFinals: count >= 4 ? [0,1].map(i => ({ team1: count === 4 ? names[i] : null, team2: count === 4 ? names[3-i] : null, score: null, winner: null, venue: 'neutral', qfSources: count === 8 ? (i === 0 ? [0,3] : [1,2]) : [] })) : [], final, champion: null };
}
const SKILLS = ['passing','shooting','tackling','saving','agility','strength','penalty_taking','jumping','speed','marking','head_game','set_piece_taking'];
function youthIntake(team, season, target = 10) {
  const added = [], rnd = mulberry32(hashStr(team.name + '|' + season + '|intake|' + team.players.length));
  while (team.players.length < target) {
    const keeperMissing = !team.players.some(p => p.position === 'GK');
    const position = keeperMissing ? 'GK' : ['CB','CM','ST'][added.length % 3];
    let n = team.players.length + 1, name; do { name = team.name + ' Academy ' + season + '-' + n++; } while (team.players.some(p => p.name === name));
    const skill = Object.fromEntries(SKILLS.map(k => [k, String(48 + Math.floor(rnd() * 24))]));
    const player = { name, position, rating: String(Math.round(Object.values(skill).reduce((n,x) => n+Number(x),0)/SKILLS.length)), age: 17 + Math.floor(rnd()*4), height: 165 + Math.floor(rnd()*25), fitness: 100, injured: false, captain: false, starter: false, currentPOS: [200,0], skill };
    ensureAppearance(player,'player',team.name); team.players.push(player); added.push(player);
  }
  if (!team.players.some(p => p.position === 'GK')) throw new Error('Select a goalkeeper or free a roster slot before intake');
  const chosen = lineup(team); team.players.forEach(p => { p.starter = chosen.includes(p); });
  if (team.players.filter(p => p.captain).length !== 1) { const cap = chosen[0]; team.players.forEach(p => { p.captain = p === cap; }); }
  return added;
}
function syncSeason(history, schedule, league) {
  const season = history.seasons.find(s => s.number === schedule.season); if (!season) return;
  const members = new Set(schedule.matchdays.flatMap(md => md.matches.flatMap(m => [m.home,m.away])));
  const standings = Object.fromEntries([...members].map(team => [team,{ team, played:0,won:0,drawn:0,lost:0,gf:0,ga:0,points:0 }]));
  const playerRows = new Map(), coachRows = new Map();
  const matchResults = [];
  for (const md of schedule.matchdays) for (const [idx,m] of md.matches.entries()) {
    if (m.status !== 'completed') continue;
    matchResults.push({ home:m.home,away:m.away,score:m.score,clockEnded:m.clockEnded,extended:m.extended,method:m.method,matchday:md.number,matchIndex:idx,goalEvents:m.goalEvents,potm:m.potm });
    for (const [side,i] of [['home',0],['away',1]]) {
      const team=m[side],st=standings[team],gf=m.score[i],ga=m.score[1-i];st.played++;st.gf+=gf;st.ga+=ga;
      if(gf>ga){st.won++;st.points+=3}else if(gf===ga){st.drawn++;st.points++}else st.lost++;
      const coach=m.coaches?.[side] || league.teams.find(t=>t.name===team)?.coach || {};
      const key=team+'|'+(coach.id||coach.name||'');
      const c=coachRows.get(key)||{team,coachId:coach.id,coach:coach.name||'',style:coach.style||'',rating:coach.rating||'',played:0,won:0,drawn:0,lost:0,points:0};
      c.played++;if(gf>ga){c.won++;c.points+=3}else if(gf===ga){c.drawn++;c.points++}else c.lost++;coachRows.set(key,c);
      for(const p of m.playerStats?.[side]||[]){
        const pk=team+'|'+(p.id||p.name),r=playerRows.get(pk)||{id:p.id,name:p.name,team,position:p.position,rating:p.rating,appearances:0,goals:0,assists:0,shots:{total:0,on:0,off:0},passes:{total:0,on:0,off:0},tackles:{total:0,on:0,off:0,fouls:0},...(p.position==='GK'?{saves:0}:{})};
        r.appearances++;r.goals+=p.goals||0;r.assists+=p.assists||0;if(r.saves!==undefined)r.saves+=p.saves||0;
        for(const k of ['shots','passes','tackles'])for(const f of Object.keys(r[k]))r[k][f]+=p[k]?.[f]||0;playerRows.set(pk,r);
      }
    }
  }
  season.standings=Object.values(standings).sort((a,b)=>b.points-a.points||(b.gf-b.ga)-(a.gf-a.ga)||b.gf-a.gf);
  season.matchResults=matchResults;season.playerSeasonStats=[...playerRows.values()];season.coachSeasonStats=[...coachRows.values()];
  const po=schedule.playoffs;
  if(po){ season.playoffMatchResults=[...po.quarterFinals.flatMap(q=>q.games),...po.semiFinals.filter(g=>g.score),...(po.final.score?[po.final]:[])].map(g=>({...g,playoff:true})); }
}
module.exports={ roundRobin, playoffBracket, youthIntake, syncSeason, rosterIssues };
