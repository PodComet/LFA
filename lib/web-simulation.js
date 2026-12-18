const { execFile } = require('child_process');
const path = require('path');
const { hashStr, mulberry32 } = require('./faces');
const { lineup } = require('./lineup');
function formMomentum(history, team) {
  const matches = history.seasons.find(s => s.number === history.currentSeason)?.matchResults || [];
  return Math.max(-0.09, Math.min(0.09, matches.filter(m => !m.playoff && (m.home === team || m.away === team)).slice(-5).reduce((n, m) => {
    const diff = m.home === team ? m.score[0] - m.score[1] : m.score[1] - m.score[0];
    return n + Math.sign(diff) * 0.03;
  }, 0)));
}
function engineChild(input, { root, timeout = 60000, signal = require('./store').currentSignal() } = {}) {
  return new Promise((resolve, reject) => {
    const child = execFile(process.execPath, [path.join(root, 'simulate.js'), '--json', '--input-stdin'],
      { cwd: root, env: process.env, signal, timeout, maxBuffer: 16 << 20, windowsHide: true }, (error, stdout, stderr) => {
        if (error) return reject(new Error(error.killed ? 'Physics match timed out' : stderr.trim() || error.message));
        try { resolve(JSON.parse(stdout.trim())); } catch { reject(new Error('Physics worker returned invalid match data')); }
      });
    child.stdin.on('error', () => {});
    child.stdin.end(JSON.stringify(input));
  });
}
function seedStats(seed, fn) {
  const random = Math.random;
  try { Math.random = mulberry32(seed); return fn(); } finally { Math.random = random; }
}
function createSimulator({ readJSON, model, genPlayerStats, root }) {
  return async function simulate(homeName, awayName, options = {}) {
    const league = readJSON('league.json'), history = readJSON('history.json'), config = readJSON('config.json');
    const home = league.teams.find(t => t.name === homeName), away = league.teams.find(t => t.name === awayName);
    if (!home || !away || !home.players.length || !away.players.length) return null;
    if(config.gameplay?.persistentFatigue)for(const team of [home,away])for(const p of team.players)for(const k of Object.keys(p.skill))p.skill[k]=String(Math.max(1,Math.round(Number(p.skill[k])*(0.8+0.2*Number(p.fitness??100)/100))));
    const seed = hashStr(options.key || `${history.currentSeason}|${homeName}|${awayName}`);
    const input = { home, away, pitch: readJSON('pitch.json'), seed, neutral: !!options.neutral, playoff: !!options.playoff,
      homeAdvantage: Number(home.homeAdvantage ?? config.gameplay?.homeAdvantage ?? 0.02),
      momentum: config.gameplay?.formMomentum===false ? [0,0] : [formMomentum(history, homeName), formMomentum(history, awayName)] };
    let result, fallbackReason;
    const method = options.method || process.env.LFA_SIMULATION_METHOD || config.simulation?.method || 'engine';
    if (method !== 'model') {
      try { result = await engineChild(input, { root }); }
      catch (error) { require('./store').currentSignal()?.throwIfAborted(); fallbackReason = error.message; }
    }
    if (!result) result = seedStats(seed, () => ({ ...model(homeName, awayName, league, input.neutral, { overtime: input.playoff, momentum: input.momentum, homeAdvantage: input.homeAdvantage }), method: 'model', goalTraces: [], timeline: [], iterations: 0, seed }));
    else {
      const statsTeam = (team, side) => {
        const active = new Set(result.participants[side].map(p => p.name));
        return { ...team, players: team.players.filter(p => active.has(p.name)), allParticipants: true };
      };
      seedStats(seed ^ 0xABCDEF, () => {
        result.homePlayerStats = genPlayerStats(statsTeam(home, 0), result.goalEvents.home, result.score[0], result.score[1]);
        result.awayPlayerStats = genPlayerStats(statsTeam(away, 1), result.goalEvents.away, result.score[1], result.score[0]);
      });
      for(const [side,key] of [[0,'homePlayerStats'],[1,'awayPlayerStats']]) for(const p of result[key]) {
        const observed=result.observedStats?.[side]?.find(x=>x.id ? x.id===p.id : x.name===p.name)?.stats;
        if(observed){for(const k of ['shots','passes','tackles','saves'])if(observed[k]!==undefined)p[k]=observed[k];
          const passing=p.passes?.total ? p.passes.on/p.passes.total : 0.6;
          p.grade=Math.round(Math.max(1,Math.min(5,2.5+p.goals*0.6+p.assists*0.3+(passing-0.6)*0.5+Math.min(0.6,(p.saves||0)*0.04)+(result.score[side]>result.score[1-side]?0.3:0)))*2)/2;
          p.statsSource='Observed engine counters';
        }
      }
      result.simulationInput = input;
    }
    result.statsSource = result.method === 'engine' ? 'Observed engine goals, assists and event counters; grades use a published simulation formula, not real-world calibration' : 'Estimated match and player statistics';
    if (fallbackReason) result.fallbackReason = fallbackReason;
    result.seed = seed;
    const ranked = [...result.homePlayerStats.map(p => ({ ...p, team: homeName })), ...result.awayPlayerStats.map(p => ({ ...p, team: awayName }))]
      .sort((a, b) => b.grade - a.grade || (b.goals + b.assists + (b.saves || 0)) - (a.goals + a.assists + (a.saves || 0)));
    result.potm = ranked[0] || null;
    result.lineups = { home: lineup(home).map(p => p.name), away: lineup(away).map(p => p.name) };
    return result;
  };
}
module.exports = { createSimulator, engineChild, formMomentum };
