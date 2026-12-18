// Pure match runner. Math.random is seeded by the isolated worker, never in the server.
const engine = require('../engine/engine');
const { prepareTeam, performSubstitutions } = require('../simulate');
const { clockStop, isLegalFinal } = require('../rules');
const { lineup } = require('./lineup');
const { roundY } = require('../engine/lib/common');
const ENGINE_VERSION = '2.3.2';
// Calibration only: hand the opening kickoff to the second slot. Absent or 'first' changes nothing and draws nothing.
function applyOpeningKickoff(md, openingKickoff) {
  if (openingKickoff === undefined || openingKickoff === 'first') return md;
  if (openingKickoff !== 'second') throw new Error("openingKickoff must be 'first' or 'second'");
  require('../engine/lib/restarts').kickOff(md, md.secondTeam);
  return md;
}
const point = xy => Array.isArray(xy) && xy.slice(0, 2).every(Number.isFinite) ? xy.slice(0, 2).map((v, i) => (i ? roundY(v * 10) : Math.round(v * 10)) / 10) : null;

async function runEngineMatch(input) {
  const { home, away, pitch, neutral = false, playoff = false } = structuredClone(input);
  for (const team of [home, away]) {
    const chosen = lineup(team);
    if (chosen.length !== 6 || chosen[0].position !== 'GK') throw new Error(team.name + ' cannot field six players including a goalkeeper');
  }
  const preps = [prepareTeam(home), prepareTeam(away)];
  preps.forEach((prep, side) => {
    const advantage = neutral ? 0 : (side === 0 ? Number(input.homeAdvantage ?? 0.02) : -0.01);
    const momentum = Number(input.momentum?.[side] || 0);
    for (const p of [...prep.engineTeam.players, ...prep.substitutes]) {
      for (const k of Object.keys(p.skill)) p.skill[k] = String(Math.max(1, Math.min(99, Math.round(Number(p.skill[k]) * (1 + advantage + momentum)))));
    }
  });
  const homeFirst = input.homeFirst ?? (Math.random() < 0.5);
  let md = await engine.initiateGame(preps[homeFirst?0:1].engineTeam, preps[homeFirst?1:0].engineTeam, pitch);
  applyOpeningKickoff(md, input.openingKickoff);
  if(input.mirrorPitch) require("../engine/lib/mirror").mirrorMatch(md);
  const telemetry=require('./telemetry').createTelemetry(pitch,homeFirst,homeFirst !== !!input.mirrorPitch);
  const teams = () => homeFirst ? [md.kickOffTeam,md.secondTeam] : [md.secondTeam,md.kickOffTeam];
  const score = () => homeFirst ? [md.kickOffTeamStatistics.goals,md.secondTeamStatistics.goals] : [md.secondTeamStatistics.goals,md.kickOffTeamStatistics.goals];
  const subs = preps.map(p => ({ made: 0, max: 2, subs: p.substitutes, log: [] }));
  const participants = preps.map(p => p.engineTeam.players.map(p => ({ ...p })));
  const goalEvents = { home: [], away: [] }, timeline = [], goalTraces = [];
  const ring = [], allTouches = [];
  const stopAt = clockStop(), zeroCap = stopAt === 0 ? 3000 + Math.floor(Math.random() * 12000) : Infinity;
  let lastSubCheck = 0;
  let iteration = 0, extended = false, clockEnded = false, overtime = false, currentTouch = null;
  const snapshot = () => ({ it: iteration, ball: point(md.ball.position), ko: teams()[0].players.map(p => point(p.currentPOS)), st: teams()[1].players.map(p => point(p.currentPOS)) });
  const labels = () => teams().map(t => t.players.map(p => ({ name: p.name, number: p.appearance?.number || 1 })));
  let stopped = false;
  while (iteration < (input.maxIterations || 300000)) {
    const before = score();
    if(iteration%50===0)telemetry.sample(md,iteration);
    if (!overtime && (iteration >= zeroCap || (stopAt > 0 && before[0] + before[1] >= stopAt))) {
      clockEnded = true;
      if (playoff && before[0] === before[1]) overtime = true;
      else { stopped = true; break; }
    }
    const touch = md.ball.lastTouch;
    if (touch.playerID && touch.playerID !== currentTouch?.playerID) {
      currentTouch = { ...touch, i: iteration }; allTouches.push(currentTouch);
      if (allTouches.length > 4) allTouches.shift();
    }
    const frame = snapshot();
    ring.push(frame); if (ring.length > 150) ring.shift();
    for (const trace of goalTraces) if (trace.postRemaining > 0) { trace.frames.push(frame); trace.postRemaining--; }
    md = await engine.playIteration(md); iteration++;
    const after = score();
    const logs = md.iterationLog || [];
    const goalLog = logs.find(s => s.startsWith('Goal Scored by'));
    for (const line of logs) {
      let type = /^Shot On Target/.test(line) ? 'shot_on' : /^Shot Off Target/.test(line) ? 'shot_off' : /ball saved by/i.test(line) ? 'save' : /^penalty to:/.test(line) ? 'penalty' : null;
      if (type && timeline.length < 6000) timeline.push({ i: iteration, type, player: type==='save' ? line.match(/ball saved by (.+?) posses/i)?.[1] || null : currentTouch?.playerName || null, team: type==='save' ? line.match(/posses(?:s)?ion to (.+)$/i)?.[1] || null : teams().find(t => String(t.teamID) === String(currentTouch?.teamID))?.name || null, x: frame.ball?.[0], y: frame.ball?.[1] });
    }
    for (let side = 0; side < 2; side++) if (after[side] > before[side]) {
      const team = teams()[side], opponent = teams()[1 - side];
      const match = goalLog?.match(/^Goal Scored by - (.+?) - \((.+)\)$/);
      const scorer = match?.[1] || currentTouch?.playerName;
      const ownGoal = !team.players.some(p => p.name === scorer) && opponent.players.some(p => p.name === scorer);
      if (!scorer) throw new Error('Engine goal has no recorded scorer');
      const prior = [...allTouches].reverse().find(t => t.playerName !== scorer);
      const assister = !ownGoal && prior && String(prior.teamID) === String(team.teamID) && iteration - prior.i < 100 ? prior.playerName : null;
      const event = { scorer, scorerId:(ownGoal?opponent:team).players.find(p=>p.name===scorer)?.id, assister, assisterId:team.players.find(p=>p.name===assister)?.id, team: team.name, teamId:team.id, og: ownGoal, penalty: logs.some(s => /penalty.*(scored|taken)/i.test(s)), missed: false, iteration, overtime, score: after.slice() };
      goalEvents[side === 0 ? 'home' : 'away'].push(event);
      timeline.push({ i: iteration, type: 'goal', player: scorer, team: team.name, og: ownGoal, score: after.slice(), x: frame.ball?.[0], y: frame.ball?.[1] });
      goalTraces.push({ event, frames: ring.slice(), players: labels(), postRemaining: 30 });
      allTouches.length = 0; currentTouch = null;
    }
    if (after[0] >= 4 && after[1] >= 4) extended = true;
    if (overtime && after[0] !== after[1]) { stopped = true; break; }
    if (!overtime && (after[0] === 5 && after[1] === 5)) {
      if (playoff) overtime = true;
      else { stopped = true; break; }
    }
    if (!overtime && ((!extended && Math.max(...after) >= 5) || (extended && Math.max(...after) >= 6))) { stopped = true; break; }
    const deadBall=logs.some(s=>/^(Goal Scored|Corner to|Throw in to|Goal Kick to|freekick to|penalty to)/i.test(s));
    if (deadBall && iteration-lastSubCheck>=800) { lastSubCheck=iteration; teams().forEach((t, side) => {
      const prior = t.players.map(p => p.name);
      performSubstitutions(t.players, subs[side], t.name, after.join('-'), participants[side]);
      t.players.forEach((p, i) => { if (p.name !== prior[i]) timeline.push({ i: iteration, type: 'sub', team: t.name, player: p.name, off: prior[i], reason:'Low fitness; role-compatible replacement at a dead ball', captain:!!p.captain, role:p.position }); });
    }); }
  }
  if (!stopped) {
    if (process.env.LFA_ENGINE_DEBUG) console.error(JSON.stringify({score:score(),iteration,ball:md.ball,teams:teams().map(t=>({name:t.name,players:t.players.map(p=>({name:p.name,teamID:p.teamID,fitness:p.fitness,pos:p.currentPOS,ball:p.hasBall}))}))}));
    throw new Error('Physics engine reached its iteration limit');
  }
  if (!isLegalFinal(...score(), { overtime })) throw new Error('Physics engine produced an illegal final');
  for (const trace of goalTraces) { delete trace.postRemaining; }
  const observedStats = teams().map((t,side)=>participants[side].map(p=>{const live=t.players.find(x=>x.id ? x.id===p.id : x.name===p.name);return {id:p.id,name:p.name,position:p.position,stats:p.finalStats || live?.stats || {}}}));
  return { observedStats, tactics:[home.coach?.style || 'balanced',away.coach?.style || 'balanced'], score: score(), clockEnded, extended, overtime, iterations: iteration, goalEvents, goalTraces, timeline,
    participants: participants.map(ps => ps.map(p => ({ id:p.id, name: p.name, position: p.position }))),
    finalFitness: teams().map(t => t.players.map(p => ({ name: p.name, fitness: p.fitness }))),
    pitch, homeAttacksDown:homeFirst !== !!input.mirrorPitch, ...telemetry.result(), seed: input.seed, method: 'engine', engineVersion: ENGINE_VERSION, statsSource: 'Observed engine goals, assists and event counters; not real-world calibrated' };
}
module.exports = { runEngineMatch, applyOpeningKickoff, ENGINE_VERSION, point };
