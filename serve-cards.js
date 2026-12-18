const dns = require('dns')
dns.setDefaultResultOrder('ipv4first')  // Force IPv4 — IPv6 connections to Anthropic API fail on this network

const http = require('http')
const fs = require('fs')
const path = require('path')
const zlib = require('zlib')
const GAMEPLAY = require('./lib/gameplay')
const { lineup, captain } = require('./lib/lineup')
const persistence = require('./lib/persistence')
const IDS = require('./lib/identities')
const { seasonState } = require('./lib/season-state')
const { calculateAwards } = require('./lib/awards')
const { Readable } = require('stream')
const { createSimulator } = require('./lib/web-simulation')
const { developPlayer, playerPotential } = require('./player-development')
const { isLegalFinal, raceScore, overtime, LEGAL_SCORE_TEXT } = require('./rules')
const CONFIG = JSON.parse(fs.readFileSync(path.join(process.env.LFA_DATA_DIR || path.join(__dirname, 'data'), 'config.json'), 'utf8'))

// Load .env file for API keys
try {
  const envFile = fs.readFileSync(path.join(__dirname, '.env'), 'utf8')
  envFile.split('\n').forEach(line => {
    const m = line.match(/^\s*([^#=]+?)\s*=\s*(.+?)\s*$/)
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2]
  })
} catch (e) { /* no .env file */ }

// Anthropic AI for match reports
let Anthropic = null
try {
  Anthropic = require('@anthropic-ai/sdk').default || require('@anthropic-ai/sdk')
} catch (e) { /* SDK not installed — AI reports unavailable */ }

const PORT = parseInt(process.env.LFA_PORT || '3456', 10)
const siteDir = process.env.LFA_SITE_DIR || path.join(__dirname, 'site')
const dataDir = process.env.LFA_DATA_DIR || path.join(__dirname, 'data')

const store = require('./lib/store').createStore(dataDir,{exclusive:true})
function readJSON(file) { return store.read(file) }
function writeJSON(file, data) {
  if (file === 'league.json') {
    IDS.ensureLeague(data)
    for (const team of [...(data.teams || []), ...(data.nonLfaTeams || [])]) {
      for (const person of team.players || []) PHOTOS.ensureLook(person, team);
      if (team.coach) PHOTOS.ensureLook(team.coach, team);
    }
    for (const person of [...(data.hallOfFame?.players || []), ...(data.hallOfFame?.coaches || [])]) PHOTOS.ensureLook(person, { name: person.fromTeam || 'hof' });
  }
  if (file === 'schedule.json' || file === 'history.json') IDS.linkRecords(data, readJSON('league.json'))
  store.write(file, data)
}

// Reusable helper: recalculate a team's overall rating from its first 6 players (starters)
function recalcTeamRating(team) {
  const sr = lineup(team).map(p => parseInt(p.rating, 10))
  if (sr.length > 0) team.rating = String(Math.round(sr.reduce((a, b) => a + b, 0) / sr.length))
}

// Reusable helper: build standings table from schedule matchdays
function buildStandingsFromSchedule(schedule) {
  const schedTeams = new Set()
  for (const md of schedule.matchdays) { for (const m of md.matches) { schedTeams.add(m.home); schedTeams.add(m.away) } }
  const tbl = {}
  for (const name of schedTeams) tbl[name] = { team: name, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 }
  for (const md of schedule.matchdays) {
    for (const m of md.matches) {
      if (m.status !== 'completed') continue
      const hh = tbl[m.home], aa = tbl[m.away]
      if (!hh || !aa) continue
      hh.p++; aa.p++
      hh.gf += m.score[0]; hh.ga += m.score[1]
      aa.gf += m.score[1]; aa.ga += m.score[0]
      if (m.score[0] > m.score[1]) { hh.w++; hh.pts += 3; aa.l++ }
      else if (m.score[1] > m.score[0]) { aa.w++; aa.pts += 3; hh.l++ }
      else { hh.d++; aa.d++; hh.pts++; aa.pts++ }
    }
  }
  return Object.values(tbl).sort((a, b) => b.pts - a.pts || (b.gf - b.ga) - (a.gf - a.ga) || b.gf - a.gf)
}

// Reusable helper: generate round-robin schedule with balanced home/away
const generateRoundRobin = GAMEPLAY.roundRobin

// Reusable helper: find Man of the Matchday across completed matches
// Cache Anthropic client at module level (API key doesn't change at runtime)
let _anthropicClient = null
function getAnthropicClient() {
  if (!Anthropic) throw new Error('Anthropic SDK not available')
  const apiKey = process.env.ANTHROPIC_API_KEY
  if (!apiKey) throw new Error('ANTHROPIC_API_KEY not set')
  if (!_anthropicClient) _anthropicClient = new Anthropic({ apiKey })
  return _anthropicClient
}

const { generateMatchSVG, matchStills } = require('./lib/illustrations')

// ---------------------------------------------------------------------------
// Report context and writers live in lib/reports.js.
const REPORTS = require('./lib/reports')
const PHOTOS = require('./lib/press-photos')
function allHistory() { return IDS.linkRecords(REPORTS.mergeHistory(fs.existsSync(path.join(dataDir, 'history-archive-s1-s13.json')) ? readJSON('history-archive-s1-s13.json') : {}, readJSON('history.json')), readJSON('league.json')) }
function narrativeData() { return fs.existsSync(path.join(dataDir, 'narrative.json')) ? readJSON('narrative.json') : { personas: {}, threads: {} } }

const STYLE_MODIFIERS = {
  attacking: { off: 0.35, def: -0.1 }, defensive: { off: -0.1, def: 0.3 },
  balanced: { off: 0.1, def: 0.1 }, possession: { off: 0.15, def: 0.15 },
  'counter-attack': { off: 0.25, def: 0.05 }
}
function coachBoosts(coach) {
  if (!coach || !coach.rating) return { off: 0, def: 0 }
  const cr = parseInt(coach.rating, 10)
  const base = (cr - 55) / 400
  const mods = STYLE_MODIFIERS[coach.style] || { off: 0, def: 0 }
  return { off: mods.off * (0.5 + base * 5), def: mods.def * (0.5 + base * 5) }
}

function rand(min, max) { return Math.floor(Math.random() * (max - min + 1)) + min }

// Generate goal events for a team (shared by simulate and manual entry)
function generateGoalEvents(team, goalsFor) {
  const players = lineup(team)
  const outfield = players.filter(p => p.position !== 'GK')
  const events = []

  const penaltyTakers = players.filter(p => parseInt(p.skill.penalty_taking || '50', 10) >= 40)
  const bestPenTaker = penaltyTakers.length > 0
    ? penaltyTakers.sort((a, b) => parseInt(b.skill.penalty_taking || '50', 10) - parseInt(a.skill.penalty_taking || '50', 10))[0]
    : outfield[0]

  // Generate missed penalties (0-1 per match, ~12% chance)
  const missedPenalties = Math.random() < 0.12 ? 1 : 0
  for (let i = 0; i < missedPenalties; i++) {
    events.push({ scorer: bestPenTaker.name, assister: null, penalty: true, missed: true })
  }

  for (let i = 0; i < goalsFor; i++) {
    const isPenalty = Math.random() < 0.15

    if (isPenalty) {
      events.push({ scorer: bestPenTaker.name, assister: null, penalty: true, missed: false })
    } else {
      const weights = outfield.map(p => {
        const r = parseInt(p.rating, 10)
        if (p.position === 'ST') return r * 3
        if (p.position === 'CM') return r * 1.5
        return r * 0.4
      })
      const totalW = weights.reduce((a, b) => a + b, 0)
      let roll = Math.random() * totalW
      let scorer = outfield[0]
      for (let j = 0; j < outfield.length; j++) {
        roll -= weights[j]
        if (roll <= 0) { scorer = outfield[j]; break }
      }

      let assister = null
      if (Math.random() < 0.70) {
        const eligible = players.filter(p => p.name !== scorer.name)
        const aWeights = eligible.map(p => {
          const r = parseInt(p.rating, 10)
          if (p.position === 'CM') return r * 2.5
          if (p.position === 'ST') return r * 1.5
          if (p.position === 'GK') return r * 0.1
          return r * 0.8
        })
        const aTotal = aWeights.reduce((a, b) => a + b, 0)
        let aRoll = Math.random() * aTotal
        for (let j = 0; j < eligible.length; j++) {
          aRoll -= aWeights[j]
          if (aRoll <= 0) { assister = eligible[j]; break }
        }
      }

      events.push({ scorer: scorer.name, assister: assister ? assister.name : null, penalty: false, missed: false })
    }
  }
  return events
}

// Generate player stats for a team (shared by simulate and manual entry)
function genPlayerStats(team, goalEvents, goalsFor, goalsAgainst) {
  const stats = []
  const players = team.allParticipants ? team.players : lineup(team)

  const goalCounts = {}, assistCounts = {}
  for (const ev of goalEvents) {
    if (!ev.missed && !ev.og) {
      goalCounts[ev.scorer] = (goalCounts[ev.scorer] || 0) + 1
      if (ev.assister) assistCounts[ev.assister] = (assistCounts[ev.assister] || 0) + 1
    }
  }

  for (const p of players) {
    const pos = p.position
    const goals = goalCounts[p.name] || 0
    const assists = assistCounts[p.name] || 0
    let saves = undefined

    if (pos === 'GK') {
      saves = Math.round(rand(2, 8) * (goalsAgainst > 3 ? 1.3 : 1))
    }

    const passTotal = rand(15, 45)
    const passOn = Math.round(passTotal * (rand(50, 85) / 100))
    const tackleTotal = pos === 'GK' ? rand(0, 2) : rand(3, 12)
    const tackleOn = Math.round(tackleTotal * (rand(40, 75) / 100))
    const estimatedShots = pos === 'GK' ? rand(0, 1) : pos === 'ST' ? rand(3, 10) : rand(1, 6)
    const shotTotal = Math.max(goals, estimatedShots)
    const shotOn = Math.max(goals, Math.round(shotTotal * (rand(35, 75) / 100)))

    let grade = 2.5
    grade += (goals * 0.8)
    grade += (assists * 0.4)
    if (saves !== undefined) grade += saves * 0.12
    grade += (parseInt(p.rating, 10) - 80) * 0.03
    const passAcc = passTotal > 0 ? passOn / passTotal : 0.5
    grade += (passAcc - 0.6) * 2
    if (goalsFor > goalsAgainst) grade += 0.3
    grade = Math.max(1, Math.min(5, Math.round(grade * 2) / 2))

    const stat = {
      id: p.id, name: p.name, position: pos, rating: p.rating, age: p.age,
      goals, assists,
      shots: { total: shotTotal, on: shotOn, off: shotTotal - shotOn },
      passes: { total: passTotal, on: passOn, off: passTotal - passOn },
      tackles: { total: tackleTotal, on: tackleOn, off: tackleTotal - tackleOn, fouls: rand(0, 2) },
      grade
    }
    if (saves !== undefined) stat.saves = saves
    stats.push(stat)
  }

  return stats
}

function simulateMatchWithEngine(homeTeam, awayTeam, leagueData, neutral = false, opts = {}) {
  const league = leagueData || readJSON('league.json')
  const home = league.teams.find(t => t.name === homeTeam)
  const away = league.teams.find(t => t.name === awayTeam)
  if (!home || !away) return null
  if (!home.players.length || !away.players.length) return null

  const r1 = parseInt(home.rating, 10), r2 = parseInt(away.rating, 10)
  const cb1 = coachBoosts(home.coach), cb2 = coachBoosts(away.coach)

  // Scoring probability per "round" based on rating advantage + coach boosts
  function scoreProb(teamRating, oppRating, homeBonus, offBoost, defPenalty) {
    const base = 0.42 + (teamRating - oppRating) / 250 + homeBonus / 10 + (offBoost || 0) / 5 - (defPenalty || 0) / 5
    return Math.max(0.15, Math.min(0.70, base))
  }

  // neutral venue (playoff SF/Final): no home bonus either way
  const p1 = scoreProb(r1, r2, neutral ? 0 : (opts.homeAdvantage ?? 0.02) * 15, cb1.off, cb2.def)
  const p2 = scoreProb(r2, r1, neutral ? 0 : -0.15, cb2.off, cb1.def)

  // Goal-by-goal race under the shared rule set (rules.js): first to 5, 6-4 after 4-4,
  // 5-5 draw, or clock-ended with both <= 4. Legal by construction — no clamp needed.
  const pHome = Math.max(0.1, Math.min(0.9, p1 / (p1 + p2) + (opts.momentum?.[0] || 0) - (opts.momentum?.[1] || 0)))
  const r = raceScore(pHome)
  // Playoff sudden-death overtime (D3): a level game plays on, the next goal wins.
  // Applied BEFORE the stats/goal events below so they are generated from the final score.
  let ot = false
  if (opts.overtime && r.score[0] === r.score[1]) { r.score[overtime(pHome)] += 1; ot = true }
  const [g1, g2] = r.score

  const homeGoalEvents = generateGoalEvents(home, g1)
  const awayGoalEvents = generateGoalEvents(away, g2)
  if (ot) {
    // The last scored goal of the side that won is the overtime winner — tag it.
    const evs = g1 > g2 ? homeGoalEvents : awayGoalEvents
    for (let i = evs.length - 1; i >= 0; i--) if (!evs[i].missed) { evs[i].overtime = true; break }
  }
  const homeStats = genPlayerStats(home, homeGoalEvents, g1, g2)
  const awayStats = genPlayerStats(away, awayGoalEvents, g2, g1)

  return {
    score: r.score,
    clockEnded: r.clockEnded,
    extended: r.extended,
    overtime: ot,
    homePlayerStats: homeStats,
    awayPlayerStats: awayStats,
    goalEvents: { home: homeGoalEvents, away: awayGoalEvents }
  }
}

// ---------------------------------------------------------------------------
// Update history.json after a match
// ---------------------------------------------------------------------------
function updateHistory() {
  const history=readJSON('history.json');
  GAMEPLAY.syncSeason(history,readJSON('schedule.json'),readJSON('league.json'));
  writeJSON('history.json',history);
}
function invalidateReports(season, md) {
  const dir=path.join(dataDir,'reports',String(season));
  if (fs.existsSync(dir)) for(const name of fs.readdirSync(dir)) if ((/^(?:md)?\d+\.json$/.test(name) && Number(name.replace(/\D/g,''))>=md) || name==='season.json') store.remove(path.join('reports',String(season),name));
  const narrative=narrativeData();
  for(const p of Object.values(narrative.personas || {})) p.quotes=(p.quotes||[]).filter(q=>q.season!==season || q.md<md);
  for(const [key,t] of Object.entries(narrative.threads || {})) if(t.updated?.season===season && t.updated.md>=md) delete narrative.threads[key];
  writeJSON('narrative.json',narrative);
}
function snapshotCoaches(match) {
  const league=readJSON('league.json');
  match.coaches=Object.fromEntries(['home','away'].map(side=>[side,league.teams.find(t=>t.name===match[side])?.coach || {}]));
}

// ---------------------------------------------------------------------------
// HTTP Server
// ---------------------------------------------------------------------------
const simulateWebMatch = createSimulator({ readJSON, model: simulateMatchWithEngine, genPlayerStats, root: __dirname })
function simulationMeta(result) {
  return Object.fromEntries(['method','engineVersion','seed','goalTraces','timeline','iterations','potm','simulationInput','fallbackReason','statsSource','lineups','pitch','homeAttacksDown','tactics','observedStats','heatmaps','territory','clockEnded','extended','overtime'].filter(k => result[k] !== undefined).map(k => [k, result[k]]))
}
function parseBody(req) {
  return new Promise((resolve, reject) => {
    let body = '', size = 0;
    req.on('data', chunk => { size += chunk.length; if (size <= 2 * 1024 * 1024) body += chunk; });
    req.on('error', reject);
    req.on('end', () => {
      if (size > 2 * 1024 * 1024) return reject(Object.assign(new Error('Request too large'), { status: 413 }));
      if (!body.trim()) return resolve({});
      try { const value = JSON.parse(body); if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(); resolve(value); }
      catch { reject(Object.assign(new Error('Invalid JSON request'), { status: 400 })); }
    });
  });
}

function jsonRes(res, data, status) {
  if (res._capture) { res.result = { data, status: status || 200 }; return; }
  const body = JSON.stringify(data)
  const headers = { 'Content-Type': 'application/json', 'Vary': 'Accept-Encoding' }
  if (res._acceptGzip && body.length > 1024) {
    res.writeHead(status || 200, { ...headers, 'Content-Encoding': 'gzip' })
    res.end(zlib.gzipSync(body))
    return
  }
  res.writeHead(status || 200, headers)
  res.end(body)
}

async function handle(req, res) {
  const url = new URL(req.url, 'http://localhost')
  const pathname = url.pathname
  res._acceptGzip = /(?:^|,)\s*gzip(?:\s*;\s*q=(?!0(?:\.0*)?(?:\s|,|$))[0-9.]+)?\s*(?:,|$)/i.test(req.headers['accept-encoding'] || '')

  // CORS preflight
  if (req.method === 'OPTIONS') {
    res.writeHead(200, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' })
    res.end(); return
  }

  if (pathname === '/api/health') return jsonRes(res,{dataDir,pid:process.pid});
  if (await upgrades(req,res,url)) return;

  // --- API Routes ---
  if (pathname === '/api/schedule') {
    const schedPath = path.join(dataDir, 'schedule.json')
    if (!fs.existsSync(schedPath)) return jsonRes(res, { error: 'No schedule. Run: node schedule.js' }, 404)
    const schedule = readJSON('schedule.json');
    return jsonRes(res, { ...schedule, lifecycle: seasonState(schedule, readJSON('history.json')) })
  }

  if (pathname === '/api/league') {
    return jsonRes(res, readJSON('league.json'))
  }

  if (pathname === '/api/history') {
    return jsonRes(res, readJSON('history.json'))
  }

  if (pathname.startsWith('/api/simulate/') && req.method === 'POST') {
    const parts = pathname.split('/')
    const mdNum = parseInt(parts[3], 10)
    const matchIdx = parseInt(parts[4], 10)

    const schedule = readJSON('schedule.json')
    const md = schedule.matchdays.find(m => m.number === mdNum)
    if (!md || !Number.isInteger(matchIdx) || matchIdx < 0 || matchIdx >= md.matches.length) return jsonRes(res, { error: 'Invalid matchday/match' }, 400)

    const match = md.matches[matchIdx]
    if (match.status === 'completed') return jsonRes(res, { error: 'Match already played' }, 400)

    const body = await parseBody(req)
    const result = await simulateWebMatch(match.home, match.away, { method: body.method, key: schedule.season + '|' + mdNum + '|' + matchIdx + '|' + match.home + '|' + match.away })
    if (!result) return jsonRes(res, { error: 'Simulation failed' }, 500)
    if (!isLegalFinal(result.score[0], result.score[1])) throw new Error(LEGAL_SCORE_TEXT + ' (got ' + result.score.join('-') + ')')

    match.status = 'completed'
    match.score = result.score
    match.clockEnded = result.clockEnded
    match.extended = result.extended
    Object.assign(match, simulationMeta(result))
    if(readJSON('config.json').gameplay?.persistentFatigue){
      const league=readJSON('league.json');
      for(const side of ['home','away']){const team=league.teams.find(t=>t.name===match[side]),played=new Set((side==='home'?result.homePlayerStats:result.awayPlayerStats).map(p=>p.name));for(const p of team.players)p.fitness=Math.max(50,Math.min(100,Number(p.fitness||100)+(played.has(p.name)?-12:4)));}
      if(md.matches.every(m=>m.status==='completed')&&!md.recovered){for(const t of league.teams)for(const p of t.players)p.fitness=Math.min(100,Number(p.fitness||100)+8);md.recovered=true;}
      writeJSON('league.json',league);
    }
    match.playerStats = { home: result.homePlayerStats, away: result.awayPlayerStats }
    match.playerGrades = {
      home: result.homePlayerStats.map(p => ({ name: p.name, grade: p.grade })),
      away: result.awayPlayerStats.map(p => ({ name: p.name, grade: p.grade }))
    }
    match.goalEvents = result.goalEvents
    snapshotCoaches(match)
    invalidateReports(schedule.season,mdNum)
    writeJSON('schedule.json', schedule)
    updateHistory(match.home, match.away, result.score[0], result.score[1], result.homePlayerStats, result.awayPlayerStats)

    return jsonRes(res, { success: true, match })
  }

  if (pathname.startsWith('/api/enter-score/') && req.method === 'POST') {
    const parts = pathname.split('/')
    const mdNum = parseInt(parts[3], 10)
    const matchIdx = parseInt(parts[4], 10)
    const body = await parseBody(req)

    if (!body.score || !Array.isArray(body.score)) return jsonRes(res, { error: 'Missing score array' }, 400)
    const g1 = Number(body.score[0]), g2 = Number(body.score[1])
    if (!isLegalFinal(g1, g2)) return jsonRes(res, { error: LEGAL_SCORE_TEXT }, 400)

    const schedule = readJSON('schedule.json')
    const md = schedule.matchdays.find(m => m.number === mdNum)
    if (!md || !Number.isInteger(matchIdx) || matchIdx < 0 || matchIdx >= md.matches.length) return jsonRes(res, { error: 'Invalid matchday/match' }, 400)

    const match = md.matches[matchIdx]
    if (match.status === 'completed') return jsonRes(res, { error: 'Match already played' }, 400)

    const league = readJSON('league.json')
    const home = league.teams.find(t => t.name === match.home)
    const away = league.teams.find(t => t.name === match.away)

    // Generate goal events and player stats even for manual scores
    const homeGoalEvents = home ? generateGoalEvents(home, g1) : []
    const awayGoalEvents = away ? generateGoalEvents(away, g2) : []
    const homeStats = home ? genPlayerStats(home, homeGoalEvents, g1, g2) : null
    const awayStats = away ? genPlayerStats(away, awayGoalEvents, g2, g1) : null

    match.status = 'completed'
    match.score = [g1, g2]
    match.method = 'manual'
    match.clockEnded = Math.max(g1, g2) < 5
    match.extended = g1 >= 4 && g2 >= 4
    match.playerStats = homeStats && awayStats ? { home: homeStats, away: awayStats } : null
    match.playerGrades = homeStats && awayStats ? {
      home: homeStats.map(p => ({ name: p.name, grade: p.grade })),
      away: awayStats.map(p => ({ name: p.name, grade: p.grade }))
    } : null
    match.goalEvents = { home: homeGoalEvents, away: awayGoalEvents }
    match.statsSource = 'Manual score; estimated player statistics'
    snapshotCoaches(match)
    writeJSON('schedule.json', schedule)
    updateHistory(match.home, match.away, g1, g2, homeStats, awayStats)

    return jsonRes(res, { success: true, match })
  }

  // --- Change coach style ---
  if (pathname.startsWith('/api/coach-style/') && req.method === 'POST') {
    const teamName = decodeURIComponent(pathname.split('/')[3])
    const body = await parseBody(req)
    const validStyles = ['attacking', 'defensive', 'balanced', 'possession', 'counter-attack']
    if (!body.style || !validStyles.includes(body.style)) return jsonRes(res, { error: 'Invalid style. Must be one of: ' + validStyles.join(', ') }, 400)

    const league = readJSON('league.json')
    const team = league.teams.find(t => t.name === teamName)
    if (!team) return jsonRes(res, { error: 'Team not found' }, 404)

    if (!team.coach) return jsonRes(res, { error: 'Assign a coach first' }, 400)
    team.coach.style = body.style
    writeJSON('league.json', league)
    return jsonRes(res, { success: true, team: team.name, coach: team.coach.name, style: body.style })
  }

  // --- Playoffs ---
  if (pathname === '/api/init-playoffs' && req.method === 'POST') {
    const schedule = readJSON('schedule.json')
    if (schedule.playoffs) return jsonRes(res, { error: 'Playoffs already initialized' }, 400)
    // Check all regular season matches are completed
    const allPlayed = schedule.matchdays.every(md => md.matches.every(m => m.status === 'completed'))
    if (!allPlayed) return jsonRes(res, { error: 'Regular season not complete' }, 400)
    // Build standings using shared helper
    const sorted = buildStandingsFromSchedule(schedule)
    schedule.playoffs = GAMEPLAY.playoffBracket(sorted)
    writeJSON('schedule.json', schedule)
    return jsonRes(res, { success: true, playoffs: schedule.playoffs })
  }

  if (pathname.startsWith('/api/simulate-playoff/') && req.method === 'POST') {
    const parts = pathname.split('/')
    const round = parts[3]  // 'qf', 'sf', 'final'
    const matchIdx = parseInt(parts[4], 10)
    const schedule = readJSON('schedule.json')
    if (!schedule.playoffs) return jsonRes(res, { error: 'Playoffs not initialized' }, 400)
    const po = schedule.playoffs
    const body = await parseBody(req)

    // Helper: simulate a playoff match. A level game (5-5 or clock draw) goes to sudden-death
    // overtime inside simulateMatchWithEngine (D3): the next goal wins, result.overtime === true.
    async function simPlayoffMatch(homeTeam, awayTeam, neutral) {
      const result = await simulateWebMatch(homeTeam, awayTeam, { neutral, playoff: true, method: body.method, key: schedule.season + '|' + round + '|' + matchIdx + '|' + (po.quarterFinals[matchIdx]?.games.length || 0) + '|' + homeTeam + '|' + awayTeam })
      if (!result) return null
      if (result.score[0] === result.score[1]) throw new Error('playoff game ended level')
      if (!isLegalFinal(result.score[0], result.score[1], { overtime: result.overtime })) {
        throw new Error('playoff simulation produced an illegal score ' + result.score.join('-') + (result.overtime ? ' (overtime)' : ''))
      }
      result.winner = result.score[0] > result.score[1] ? homeTeam : awayTeam
      return result
    }

    if (round === 'qf') {
      const series = po.quarterFinals[matchIdx]
      if (!series) return jsonRes(res, { error: 'Invalid QF index' }, 400)
      if (series.winner) return jsonRes(res, { error: 'Series already decided' }, 400)
      // Determine who is home: game 1 = higher seed home, game 2 = lower seed home, game 3 = higher seed home
      const gameNum = series.games.length
      if (gameNum >= 3) return jsonRes(res, { error: 'Series already has 3 games' }, 400)
      const home = (gameNum === 1) ? series.lowerSeed : series.higherSeed
      const away = (gameNum === 1) ? series.higherSeed : series.lowerSeed
      const result = await simPlayoffMatch(home, away, false)
      if (!result) return jsonRes(res, { error: 'Simulation failed' }, 500)
      series.games.push({ ...simulationMeta(result), home, away, score: result.score, overtime: result.overtime, winner: result.winner, playerStats: { home: result.homePlayerStats, away: result.awayPlayerStats }, goalEvents: result.goalEvents })
      // Check series result — every game has a winner (a level game went to overtime)
      let hWins = 0, lWins = 0
      for (const g of series.games) {
        if (g.winner === series.higherSeed) hWins++
        else if (g.winner === series.lowerSeed) lWins++
      }
      if (hWins >= 2) { series.winner = series.higherSeed; series.seriesScore = hWins + '-' + lWins }
      else if (lWins >= 2) { series.winner = series.lowerSeed; series.seriesScore = lWins + '-' + hWins }
      // If series decided, populate SF
      if (series.winner) {
        for (const sf of po.semiFinals) {
          if (sf.qfSources.includes(matchIdx)) {
            sf[sf.qfSources.indexOf(matchIdx) === 0 ? 'team1' : 'team2'] = series.winner
          }
        }
      }
      writeJSON('schedule.json', schedule)
      updateHistory()
      return jsonRes(res, { success: true, playoffs: po })
    }

    if (round === 'sf') {
      const sf = po.semiFinals[matchIdx]
      if (!sf) return jsonRes(res, { error: 'Invalid SF index' }, 400)
      if (sf.winner) return jsonRes(res, { error: 'SF already played' }, 400)
      if (!sf.team1 || !sf.team2) return jsonRes(res, { error: 'SF teams not yet determined' }, 400)
      const result = await simPlayoffMatch(sf.team1, sf.team2, true)
      if (!result) return jsonRes(res, { error: 'Simulation failed' }, 500)
      Object.assign(sf, simulationMeta(result))
      sf.score = result.score
      sf.overtime = result.overtime
      sf.playerStats = { home: result.homePlayerStats, away: result.awayPlayerStats }
      sf.goalEvents = result.goalEvents
      sf.winner = result.winner
      // Populate final
      po.final[matchIdx === 0 ? 'team1' : 'team2'] = sf.winner
      writeJSON('schedule.json', schedule)
      updateHistory()
      return jsonRes(res, { success: true, playoffs: po })
    }

    if (round === 'final') {
      const f = po.final
      if (f.winner) return jsonRes(res, { error: 'Final already played' }, 400)
      if (!f.team1 || !f.team2) return jsonRes(res, { error: 'Finalists not yet determined' }, 400)
      const result = await simPlayoffMatch(f.team1, f.team2, true)
      if (!result) return jsonRes(res, { error: 'Simulation failed' }, 500)
      Object.assign(f, simulationMeta(result))
      f.score = result.score
      f.overtime = result.overtime
      f.playerStats = { home: result.homePlayerStats, away: result.awayPlayerStats }
      f.goalEvents = result.goalEvents
      f.winner = result.winner
      // Find captain of winning team
      const league = readJSON('league.json')
      const champTeam = league.teams.find(t => t.name === f.winner)
      if (champTeam) {
        const cap = captain(champTeam)
        if (cap) f.captain = cap.name
      }
      po.championRoster=(champTeam?.players || []).map(p=>({id:p.id,name:p.name}));
      po.championCoach=champTeam?.coach ? {id:champTeam.coach.id,name:champTeam.coach.name} : null;
      po.champion = f.winner
      writeJSON('schedule.json', schedule)
      updateHistory()
      return jsonRes(res, { success: true, playoffs: po })
    }

    return jsonRes(res, { error: 'Invalid round' }, 400)
  }

  if (pathname === '/api/calculate-awards' && req.method === 'POST') {
    const schedule = readJSON('schedule.json')
    if (!schedule.playoffs || !schedule.playoffs.champion) return jsonRes(res, { error: 'Season not complete' }, 400)
    const league = readJSON('league.json')
    const { awards, policy } = calculateAwards(schedule, league)
    schedule.awardPolicy = policy
    // Save to history
    const history = readJSON('history.json')
    const currentSeason = history.seasons.find(s => s.number === schedule.season)
    if (currentSeason) {
      currentSeason.awards = awards
      currentSeason.awardPolicy = policy
      const championTeam=league.teams.find(t=>t.name===schedule.playoffs.champion)
      currentSeason.championId=championTeam?.id
      currentSeason.championRoster=schedule.playoffs.championRoster || (championTeam?.players || []).map(p=>({id:p.id,name:p.name}))
      currentSeason.championCoach=schedule.playoffs.championCoach || (championTeam?.coach ? {id:championTeam.coach.id,name:championTeam.coach.name} : null)
      currentSeason.champion = schedule.playoffs.champion
      currentSeason.playoffs = {
        quarterFinals: schedule.playoffs.quarterFinals.map(qf => ({ higherSeed: qf.higherSeed, lowerSeed: qf.lowerSeed, seedNums: qf.seedNums, games: qf.games.map(g => ({ home: g.home, away: g.away, score: g.score, overtime: g.overtime || false, winner: g.winner })), winner: qf.winner, seriesScore: qf.seriesScore })),
        semiFinals: schedule.playoffs.semiFinals.map(sf => ({ team1: sf.team1, team2: sf.team2, score: sf.score, overtime: sf.overtime || false, winner: sf.winner, venue: sf.venue })),
        final: { team1: schedule.playoffs.final.team1, team2: schedule.playoffs.final.team2, score: schedule.playoffs.final.score, overtime: schedule.playoffs.final.overtime || false, winner: schedule.playoffs.final.winner, captain: schedule.playoffs.final.captain, venue: 'neutral' }
      }
      writeJSON('history.json', history)
    }
    schedule.awards = awards
    writeJSON('schedule.json', schedule)
    writeJSON(path.join('reports', String(schedule.season), 'season.json'), REPORTS.retrospective(schedule, allHistory()))
    return jsonRes(res, { success: true, awards })
  }

  // --- End of season: apply player development ---
  if (pathname === '/api/develop-season' && req.method === 'POST') {
    const history = readJSON('history.json')
    const season = history.seasons.find(s => s.number === history.currentSeason)
    if (season && season.developed) return jsonRes(res, { error: 'Development already applied for season ' + history.currentSeason }, 400)
    if (!readJSON('schedule.json').awards) return jsonRes(res, { error: 'Complete the season and calculate awards before development' }, 400)
    const league = readJSON('league.json')
    const results = []

    // This route owns ALL aging: rostered players here, players/coaches abroad below.
    // /api/start-new-season no longer touches age (it used to, which double-aged everyone at each boundary).
    for (const team of league.teams) {
      for (const player of team.players) {
        const result = developPlayer(player, player.age)
        result.team = team.name
        result.potential = playerPotential(player)
        results.push(result)
        player.age += 1
      }
      recalcTeamRating(team)
    }
    if (league.hallOfFame) {
      for (const p of league.hallOfFame.players || []) {
        if (p.status === 'abroad' && p.age) { developPlayer(p, p.age); p.age++ }
      }
      for (const c of league.hallOfFame.coaches || []) {
        if (c.status === 'abroad' && c.age) c.age++
      }
    }

    writeJSON('league.json', league)
    if (season) { season.developed = true; writeJSON('history.json', history) }

    // Sort by rating delta for the summary
    const improvers = [...results].sort((a, b) => b.ratingDelta - a.ratingDelta).slice(0, 10)
    const decliners = [...results].sort((a, b) => a.ratingDelta - b.ratingDelta).slice(0, 10)

    return jsonRes(res, { success: true, results, improvers, decliners })
  }

  // --- Edit match statistics ---
  if (pathname.startsWith('/api/edit-match-stats/') && req.method === 'POST') {
    const parts = pathname.split('/')
    const mdNum = parseInt(parts[3], 10)
    const matchIdx = parseInt(parts[4], 10)
    const body = await parseBody(req)

    if (!body.home || !body.away) return jsonRes(res, { error: 'Missing home/away player data' }, 400)

    const schedule = readJSON('schedule.json')
    const md = schedule.matchdays.find(m => m.number === mdNum)
    if (!md || !Number.isInteger(matchIdx) || matchIdx < 0 || matchIdx >= md.matches.length) return jsonRes(res, { error: 'Invalid matchday/match' }, 400)

    const match = md.matches[matchIdx]
    if (match.status !== 'completed') return jsonRes(res, { error: 'Match not yet played' }, 400)

    if (readJSON('history.json').seasons.find(s=>s.number===schedule.season)?.developed) return jsonRes(res,{error:'Restore the checkpoint before development to correct this season'},400);
    if ((schedule.playoffs || schedule.awards) && body.reopen !== true) return jsonRes(res,{error:'This correction reopens the season and clears its playoffs and awards. Submit reopen to proceed; a checkpoint preserves the previous state.'},409);
    for (const side of ['home','away']) {
      const expected=match.playerStats?.[side] || [];
      if (!Array.isArray(body[side]) || body[side].length!==expected.length || new Set(body[side].map(p=>p.name)).size!==expected.length || body[side].some(p=>!expected.some(e=>e.name===p.name))) return jsonRes(res,{error:'Submit each original participant exactly once'},400);
      for (const p of body[side]) {
        for (const key of ['goals','penaltiesMade','penaltiesMissed','assists','saves']) {
          const value=Number(p[key] ?? 0);
          if (!Number.isInteger(value)||value<0||value>1000) return jsonRes(res,{error:'Statistics must be non-negative whole numbers'},400);
          p[key]=value;
        }
        if(p.grade!==undefined) {p.grade=Number(p.grade);if(!Number.isFinite(p.grade)||p.grade<0||p.grade>5)return jsonRes(res,{error:'Grade must be between 0 and 5'},400);}
      }
    }
    const oldHomeStats = match.playerStats ? match.playerStats.home : null
    const oldAwayStats = match.playerStats ? match.playerStats.away : null

    // Build new goal events from submitted data
    function buildGoalEvents(players) {
      const events = []
      for (const p of players) {
        for (let i = 0; i < (p.goals || 0); i++) {
          events.push({ scorer: p.name, assister: null, penalty: false, missed: false })
        }
        for (let i = 0; i < (p.penaltiesMade || 0); i++) {
          events.push({ scorer: p.name, assister: null, penalty: true, missed: false })
        }
        for (let i = 0; i < (p.penaltiesMissed || 0); i++) {
          events.push({ scorer: p.name, assister: null, penalty: true, missed: true })
        }
      }
      return events
    }

    // Merge submitted edits into existing player stats
    function mergeStats(oldStats, submitted) {
      if (!oldStats) return submitted.map(s => ({
        name: s.name, position: s.position || 'CM', rating: s.rating || '70',
        goals: (s.goals || 0) + (s.penaltiesMade || 0), assists: s.assists || 0,
        shots: { total: 0, on: 0, off: 0 }, passes: { total: 0, on: 0, off: 0 },
        tackles: { total: 0, on: 0, off: 0, fouls: 0 },
        grade: s.grade || 2.5,
        ...(s.saves !== undefined ? { saves: s.saves } : {})
      }))

      return oldStats.map(old => {
        const edit = submitted.find(s => s.name === old.name)
        if (!edit) return old
        return {
          ...old,
          goals: (edit.goals !== undefined ? edit.goals : old.goals) + (edit.penaltiesMade || 0),
          assists: edit.assists !== undefined ? edit.assists : old.assists,
          grade: edit.grade !== undefined ? edit.grade : old.grade,
          ...(edit.saves !== undefined ? { saves: edit.saves } : (old.saves !== undefined ? { saves: old.saves } : {}))
        }
      })
    }

    const newHomeStats = mergeStats(oldHomeStats, body.home)
    const newAwayStats = mergeStats(oldAwayStats, body.away)

    // Rebuild goal events
    const newHomeGoalEvents = buildGoalEvents(body.home)
    const newAwayGoalEvents = buildGoalEvents(body.away)

    // Recalculate score from goals + penalties made
    const newHomeGoals = body.home.reduce((s, p) => s + (p.goals || 0) + (p.penaltiesMade || 0), 0)
    const newAwayGoals = body.away.reduce((s, p) => s + (p.goals || 0) + (p.penaltiesMade || 0), 0)
    if (!isLegalFinal(newHomeGoals, newAwayGoals)) return jsonRes(res, { error: LEGAL_SCORE_TEXT }, 400)

    if (body.reopen) {
      delete schedule.playoffs; delete schedule.awards; delete schedule.awardPolicy;
      const history=readJSON('history.json'), season=history.seasons.find(s=>s.number===schedule.season);
      for(const key of ['playoffs','playoffMatchResults','awards','awardPolicy','champion','championId','championRoster','championCoach']) delete season[key];
      writeJSON('history.json',history);
    }
    match.method='manual'; match.statsSource='Edited player statistics';
    for(const key of ['engineVersion','goalTraces','timeline','simulationInput','seed','potm','iterations','fallbackReason','heatmaps','territory','lineups','observedStats']) delete match[key];

    match.playerStats = { home: newHomeStats, away: newAwayStats }
    match.playerGrades = {
      home: newHomeStats.map(p => ({ name: p.name, grade: p.grade })),
      away: newAwayStats.map(p => ({ name: p.name, grade: p.grade }))
    }
    match.goalEvents = { home: newHomeGoalEvents, away: newAwayGoalEvents }
    match.score = [newHomeGoals, newAwayGoals]
    match.clockEnded = Math.max(newHomeGoals, newAwayGoals) < 5
    match.extended = newHomeGoals >= 4 && newAwayGoals >= 4

    writeJSON('schedule.json', schedule)

    updateHistory();
    invalidateReports(schedule.season, mdNum);

    return jsonRes(res, { success: true, match })
  }

  // --- Season Editor: get season data ---
  if (pathname.startsWith('/api/season-editor/') && req.method === 'GET') {
    const seasonNum = parseInt(pathname.split('/')[3], 10)
    const league = readJSON('league.json')
    const history = readJSON('history.json')
    const season = history.seasons.find(s => s.number === seasonNum)
    if (!season) return jsonRes(res, { error: 'Season not found' }, 404)
    // Return league teams data for the requested season
    return jsonRes(res, {
      season: seasonNum,
      teams: league.teams,
      nonLfaTeams: Array.isArray(league.nonLfaTeams) ? league.nonLfaTeams : [],
      currentSeason: history.currentSeason
    })
  }

  // --- Season Editor: save changes ---
  if (pathname === '/api/season-editor/save' && req.method === 'POST') {
    const body = await parseBody(req)
    if (!body.teams || !Array.isArray(body.teams)) return jsonRes(res, { error: 'Missing teams array' }, 400)

    const league = readJSON('league.json')
    const currentSchedule=readJSON('schedule.json');
    const recordedHistory=readJSON('history.json'),recordedArchive=readJSON('history-archive-s1-s13.json');
    IDS.linkRecords(recordedHistory,league);IDS.linkRecords(recordedArchive,league);
    IDS.linkRecords(currentSchedule,league);
    const submittedNames=league.teams.map(t=>{const submitted=body.teams.find(s=>s.id===t.id || s.originalName===t.name || s.name===t.name);return (submitted?.name || t.name).trim().toLowerCase()});
    if(new Set(submittedNames).size!==submittedNames.length)return jsonRes(res,{error:'Team names must be unique'},400);
    for(const t of body.teams||[]){const existing=league.teams.find(e=>e.name===(t.originalName||t.name));if(!existing)continue;
      if(!t.name?.trim() || (t.players||[]).some(p=>!p.name?.trim()) || new Set((t.players||[]).map(p=>p.name)).size!==(t.players||[]).length)return jsonRes(res,{error:'Provide unique, non-empty names within each club'},400);

    }
    // Update each team from submitted data
    for (const submitted of body.teams) {
      const existing = league.teams.find(t => submitted.id ? t.id === submitted.id : t.name === submitted.originalName || t.name === submitted.name)
      if (!existing) continue

      existing.name = submitted.name
      existing.abbreviation = submitted.abbreviation || undefined
      existing.colors.primary = submitted.colors.primary
      existing.colors.secondary = submitted.colors.secondary
      existing.rating = submitted.rating

      if (submitted.coach) {
        existing.coach ||= {}
        existing.coach.name = submitted.coach.name
        existing.coach.rating = submitted.coach.rating
        existing.coach.style = submitted.coach.style
      }

      if (submitted.players && Array.isArray(submitted.players)) {
        for (let i = 0; i < submitted.players.length && i < existing.players.length; i++) {
          const sp = submitted.players[i]
          const ep = existing.players.find(p=>sp.id && p.id===sp.id) || existing.players[i]
          if(ep.captain && sp.name) existing.captain=sp.name
          if (sp.name) ep.name = sp.name
          if (sp.position) ep.position = sp.position
          if (sp.rating) ep.rating = sp.rating
          if (sp.age !== undefined) ep.age = parseInt(sp.age, 10)
        }
        // If new players were added beyond current roster
        for (let i = existing.players.length; i < submitted.players.length; i++) {
          existing.players.push(submitted.players[i])
        }
        // If players were removed (shorter array)
        if (submitted.players.length < existing.players.length) {
          existing.players.length = submitted.players.length
        }
      }

      recalcTeamRating(existing)
    }

    IDS.ensureLeague(league);
    IDS.refreshNames(currentSchedule,league);
    IDS.refreshNames(recordedHistory,league);
    IDS.refreshNames(recordedArchive,league);
    const history=readJSON('history.json');
    history.seasons=recordedHistory.seasons;
    writeJSON('league.json',league);
    writeJSON('schedule.json',currentSchedule);
    writeJSON('history.json',history);
    if(fs.existsSync(path.join(dataDir,'history-archive-s1-s13.json'))) writeJSON('history-archive-s1-s13.json',recordedArchive);
    invalidateReports(currentSchedule.season,1);
    writeJSON('league.json', league)

    return jsonRes(res, { success: true, teams: league.teams })
  }

  // --- Start New Season ---
  // --- Create a brand new league (reset history) ---
  if (pathname === '/api/new-league' && req.method === 'POST') {
    const body = await parseBody(req)
    const startingSeason = parseInt(body.startingSeason, 10) || 1
    const league = readJSON('league.json')

    // Reset history to a single empty season
    const newHistory = {
      currentSeason: startingSeason,
      seasons: [{
        number: startingSeason,
        champion: null,
        guyKilneTrophy: null,
        standings: league.teams.map(t => ({
          team: t.name, played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, points: 0
        })),
        matchResults: [],
        playerSeasonStats: [],
        coachSeasonStats: league.teams.map(t => ({
          team: t.name, coach: t.coach?.name || '', style: t.coach?.style || '', rating: t.coach?.rating || '',
          played: 0, won: 0, drawn: 0, lost: 0, points: 0
        })),
        awards: null
      }]
    }
    writeJSON('history.json', newHistory)

    // Generate fresh schedule with all teams using shared helper
    const teams = league.teams.map(t => t.name)
    const matchdays = generateRoundRobin(teams, null)

    writeJSON('schedule.json', { season: startingSeason, matchdays })

    // Rebuild site (immediate — page reload expected)

    return jsonRes(res, { success: true, season: startingSeason })
  }

  if (pathname === '/api/start-new-season' && req.method === 'POST') {
    const body = await parseBody(req)
    const selectedTeams = body.teams || null // array of team names, or null for all
    const incomingNewTeams = body.newTeams || [] // array of { name, primary, secondary }
    const history = readJSON('history.json')
    const league = readJSON('league.json')
    const newSeasonNum = history.currentSeason + 1
    const schedule = readJSON('schedule.json')
    if (history.seasons.some(s => s.number === newSeasonNum)) return jsonRes(res, { error: 'Season ' + newSeasonNum + ' already exists' }, 400)
    if (seasonState(schedule,history).phase!=='ready') return jsonRes(res,{error:'Finish the season first: playoffs, awards and player development must be complete'},400)

    // Create new team objects for any manually added teams
    const positions = ['GK','CB','CB','LB','RB','CM','CM','AM','LW','ST']
    const firstNames = ['Alex','Ben','Carlos','Dan','Erik','Finn','Gabe','Hugo','Ivan','Jay','Kai','Leo','Max','Nico','Omar','Pablo','Rafi','Sam','Teo','Uri']
    const lastNames = ['Stone','Cruz','Park','Vale','Frost','Hart','Cole','Nash','Vega','Lake','Storm','Reed','Wolf','Bell','Fox','Grant','Hale','Moss','Kent','Shaw']
    const coachNames = ['Silva','Bruno','Kova','Dietrich','Alonso','Takeda','Murray','Petrov','Lindgren','Moreno']
    const styles = ['balanced','attacking','defensive','possession','counter-attack']
    for (const nt of incomingNewTeams) {
      if (!nt.name || league.teams.some(t => t.name.toLowerCase() === nt.name.toLowerCase())) continue
      const abbr = nt.name.split(/\s+/).map(w => w[0]).join('').toUpperCase().slice(0, 3) || 'NEW'
      const players = positions.map((pos, i) => {
        const fn = firstNames[Math.floor(Math.random() * firstNames.length)]
        const ln = lastNames[Math.floor(Math.random() * lastNames.length)]
        const baseRating = 55 + Math.floor(Math.random() * 20) // 55-74
        const skill = {}
        const skillKeys = ['passing','shooting','tackling','saving','agility','strength','penalty_taking','jumping','speed','marking','head_game','set_piece_taking']
        for (const sk of skillKeys) {
          let val = baseRating + Math.floor(Math.random() * 15) - 7
          if (pos === 'GK' && sk === 'saving') val = Math.max(val, 70 + Math.floor(Math.random() * 15))
          if (pos === 'ST' && sk === 'shooting') val = Math.max(val, 65 + Math.floor(Math.random() * 15))
          if (pos === 'CB' && sk === 'tackling') val = Math.max(val, 65 + Math.floor(Math.random() * 15))
          skill[sk] = String(Math.max(30, Math.min(85, val)))
        }
        const vals = Object.values(skill).map(Number)
        const rating = String(Math.round(vals.reduce((a, b) => a + b, 0) / vals.length))
        return {
          name: fn + ' ' + ln + ' ' + (i + 1), position: pos, rating, starter: i < 6,
          skill, currentPOS: [0, 0], fitness: 100,
          height: 170 + Math.floor(Math.random() * 25),
          injured: false, age: 19 + Math.floor(Math.random() * 14), captain: i === 0
        }
      })
      const coachName = coachNames[Math.floor(Math.random() * coachNames.length)]
      const coachRating = String(55 + Math.floor(Math.random() * 25))
      const starters = players.filter(p => p.starter)
      const teamRating = String(Math.round(starters.reduce((a, p) => a + parseInt(p.rating, 10), 0) / starters.length))
      league.teams.push({
        name: nt.name, abbreviation: abbr,
        colors: { primary: nt.primary || '#3b82f6', secondary: nt.secondary || '#ffffff' },
        jersey: { home: 'Custom home kit', away: 'Custom away kit' },
        rating: teamRating,
        coach: { name: coachName, rating: coachRating, style: styles[Math.floor(Math.random() * styles.length)] },
        captain: players[0].name,
        players
      })
    }

    // Apply International boosts to player skills before the new season
    for (const t of league.teams) {
      for (const p of t.players) {
        if (!p.international) continue
        // Age-based skill change: young players improve, old decline
        const age = p.age || 25
        for (const k of Object.keys(p.skill)) {
          const cur = parseInt(p.skill[k], 10)
          let change
          if (age <= 24) change = Math.floor(Math.random() * 3) + 1  // +1 to +3
          else if (age <= 28) change = Math.floor(Math.random() * 3) - 1 // -1 to +1
          else change = -(Math.floor(Math.random() * 3) + 1) // -1 to -3

          if (change < 0) {
            // Boost negates decline
            change = 0
          } else if (change > 0) {
            // Boost adds 50% extra improvement
            change = Math.round(change * 1.5)
          }
          p.skill[k] = String(Math.max(1, Math.min(99, cur + change)))
        }
        // Recalculate player rating
        const vals = Object.values(p.skill).map(Number)
        p.rating = String(Math.round(vals.reduce((a, b) => a + b, 0) / vals.length))
        // Clear the international boost (one-time use)
        p.international = false
      }
      recalcTeamRating(t)
    }
    // Aging (rostered and abroad) lives ONLY in /api/develop-season — never here.

    // Build list of participating team names (existing selected + newly created)
    const newTeamNames = incomingNewTeams.map(nt => nt.name).filter(n => league.teams.some(t => t.name === n))
    let teams = selectedTeams && selectedTeams.length >= 1
      ? selectedTeams.filter(name => league.teams.some(t => t.name === name))
      : league.teams.map(t => t.name)
    // Add new teams that aren't already in the selected list
    for (const ntn of newTeamNames) { if (!teams.includes(ntn)) teams.push(ntn) }
    if (teams.length < 4) return jsonRes(res, { error: 'Need at least 4 teams' }, 400)
    if (new Set(teams).size !== teams.length) return jsonRes(res, { error: 'Duplicate team selection' }, 400)
    const issues = teams.flatMap(name => GAMEPLAY.rosterIssues(league.teams.find(t=>t.name===name)).map(issue=>name + ': ' + issue))
    if (issues.length) return jsonRes(res, { error: issues.join('; ') }, 400)

    // All validation passed — persist from here on. Archive the outgoing schedule before it is overwritten.
    fs.mkdirSync(path.join(dataDir, 'seasons'), { recursive: true })
    writeJSON(path.join('seasons', schedule.season + '.schedule.json'), schedule)
    writeJSON('league.json', league)

    // Create new season entry in history
    const newSeason = {
      number: newSeasonNum,
      champion: null,
      guyKilneTrophy: null,
      standings: league.teams.filter(t => teams.includes(t.name)).map(t => ({
        team: t.name, played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, points: 0
      })),
      matchResults: [],
      playerSeasonStats: [],
      coachSeasonStats: league.teams.filter(t => teams.includes(t.name)).map(t => ({
        team: t.name, coach: (t.coach && t.coach.name) || '', style: (t.coach && t.coach.style) || '', rating: (t.coach && t.coach.rating) || '',
        played: 0, won: 0, drawn: 0, lost: 0, points: 0
      })),
      awards: null
    }
    history.seasons.push(newSeason)
    history.currentSeason = newSeasonNum
    writeJSON('history.json', history)

    // Generate schedule using shared helper, with top-half home advantage
    const prevSeason = history.seasons.find(s => s.number === newSeasonNum - 1)
    const topHalf = new Set()
    if (prevSeason && prevSeason.standings && prevSeason.standings.length) {
      const sorted = [...prevSeason.standings].sort((a, b) => b.points - a.points || (b.gf - b.ga) - (a.gf - a.ga))
      const topCount = Math.ceil(sorted.length / 2)
      sorted.slice(0, topCount).forEach(s => topHalf.add(s.team))
    }
    const matchdays = generateRoundRobin(teams, topHalf)

    writeJSON('schedule.json', { season: newSeasonNum, matchdays })

    // Rebuild site (immediate — page reload expected)

    return jsonRes(res, { success: true, season: newSeasonNum })
  }

  // --- Transfer player between teams ---
  // --- Update stadium name ---
  if (pathname === '/api/lineup' && req.method === 'POST') {
    const body=await parseBody(req),league=readJSON('league.json'),team=league.teams.find(t=>t.name===body.team);
    if(!team)return jsonRes(res,{error:'Team not found'},404);
    if(!Array.isArray(body.players)||body.players.length!==6||new Set(body.players).size!==6||!body.players.includes(body.captain)||body.players.some(name=>!team.players.some(p=>p.name===name&&!p.injured))||!team.players.some(p=>body.players.includes(p.name)&&p.position==='GK'))return jsonRes(res,{error:'Choose six available players, including a goalkeeper and captain'},400);
    for(const p of team.players){p.starter=body.players.includes(p.name);p.captain=p.name===body.captain;}
    team.captain=body.captain;recalcTeamRating(team);writeJSON('league.json',league);return jsonRes(res,{success:true});
  }
  if (pathname === '/api/youth-intake' && req.method === 'POST') {
    const body=await parseBody(req),league=readJSON('league.json'),team=league.teams.find(t=>t.name===body.team);
    if(!team)return jsonRes(res,{error:'Team not found'},404);
    try {const added=GAMEPLAY.youthIntake(team,readJSON('history.json').currentSeason);recalcTeamRating(team);writeJSON('league.json',league);return jsonRes(res,{success:true,added});}
    catch(e){return jsonRes(res,{error:e.message},400);}
  }

  if (pathname === '/api/update-stadium' && req.method === 'POST') {
    const body = await parseBody(req)
    const { teamName, stadium } = body
    if (!teamName || !stadium) return jsonRes(res, { error: 'Missing teamName or stadium' }, 400)
    const league = readJSON('league.json')
    const team = league.teams.find(t => t.name === teamName)
    if (!team) return jsonRes(res, { error: 'Team not found' }, 404)
    team.stadium = stadium
    writeJSON('league.json', league)

    return jsonRes(res, { success: true, team: teamName, stadium })
  }

  if (pathname === '/api/transfer-player' && req.method === 'POST') {
    const body = await parseBody(req)
    const { playerName, fromTeam, toTeam } = body
    if (!playerName || !fromTeam || !toTeam) return jsonRes(res, { error: 'Missing playerName, fromTeam, or toTeam' }, 400)

    const league = readJSON('league.json')
    const src = league.teams.find(t => t.name === fromTeam)
    const dst = league.teams.find(t => t.name === toTeam)
    if (!src || !dst) return jsonRes(res, { error: 'Team not found' }, 404)

    const pIdx = src.players.findIndex(p => p.name === playerName)
    if (pIdx === -1) return jsonRes(res, { error: 'Player not found on source team' }, 404)

    if(src===dst)return jsonRes(res,{error:'Choose a different destination'},400)
    if(dst.players.some(p=>p.name===playerName))return jsonRes(res,{error:'Destination already has a player with that name'},400)
    const player = src.players.splice(pIdx, 1)[0]
    IDS.recordTransfer(league,player,src,dst,readJSON('history.json').currentSeason)
    if(player.captain){ const replacement=lineup(src)[0]; if(replacement){replacement.captain=true;src.captain=replacement.name;} }
    player.captain=false
    player.starter=false
    dst.players.push(player)

    // Recalculate ratings
    for (const t of [src, dst]) recalcTeamRating(t)

    writeJSON('league.json', league)

    return jsonRes(res, { success: true, player: playerName, from: fromTeam, to: toTeam })
  }

  // --- Preferences: GET ---
  if (pathname === '/api/preferences' && req.method === 'GET') {
    const prefs = readJSON('preferences.json')
    return jsonRes(res, prefs)
  }

  // --- Preferences: SAVE ---
  if (pathname === '/api/preferences' && req.method === 'POST') {
    const body = await parseBody(req)
    const prefs = readJSON('preferences.json')
    if (body.startingSeason !== undefined) prefs.startingSeason = parseInt(body.startingSeason, 10)
    if (body.defaultTeamCount !== undefined) prefs.defaultTeamCount = parseInt(body.defaultTeamCount, 10)
    if (body.expansions !== undefined) prefs.expansions = body.expansions
    if (body.contractions !== undefined) prefs.contractions = body.contractions
    writeJSON('preferences.json', prefs)
    // Update config teamCount to match current
    const config = readJSON('config.json')
    config.league.teamCount = prefs.defaultTeamCount
    writeJSON('config.json', config)

    return jsonRes(res, { success: true, prefs })
  }

  // --- Skill Shop: GET players for a season ---
  if (pathname.startsWith('/api/skill-shop/') && req.method === 'GET') {
    const seasonNum = parseInt(pathname.split('/')[3], 10)
    const league = readJSON('league.json')
    const players = []
    for (const t of league.teams) {
      for (const p of t.players) {
        players.push({ name: p.name, team: t.name, position: p.position, rating: p.rating, skill: p.skill, international: !!p.international })
      }
    }
    return jsonRes(res, { season: seasonNum, players })
  }

  // --- Skill Shop: UPDATE player skills ---
  if (pathname === '/api/skill-shop/update' && req.method === 'POST') {
    const body = await parseBody(req)
    const { playerName, teamName, skills, international } = body
    if (!playerName || !teamName) return jsonRes(res, { error: 'Missing playerName or teamName' }, 400)
    const league = readJSON('league.json')
    const team = league.teams.find(t => t.name === teamName)
    if (!team) return jsonRes(res, { error: 'Team not found' }, 404)
    const player = team.players.find(p => p.name === playerName)
    if (!player) return jsonRes(res, { error: 'Player not found' }, 404)
    if (skills) {
      if(typeof skills!=='object'||Array.isArray(skills)||Object.values(skills).some(v=>!Number.isInteger(Number(v))||Number(v)<1||Number(v)>99))return jsonRes(res,{error:'Skills must be whole numbers from 1 to 99'},400)
      for (const [k, v] of Object.entries(skills)) {
        if (player.skill[k] !== undefined) player.skill[k] = String(parseInt(v, 10))
      }
      // Recalculate player rating as average of all skills
      const vals = Object.values(player.skill).map(Number)
      player.rating = String(Math.round(vals.reduce((a, b) => a + b, 0) / vals.length))
      recalcTeamRating(team)
    }
    if (international !== undefined) player.international = !!international
    writeJSON('league.json', league)

    return jsonRes(res, { success: true, player: playerName, rating: player.rating, international: !!player.international })
  }

  // --- Skill Shop: BATCH toggle international ---
  if (pathname === '/api/skill-shop/batch-international' && req.method === 'POST') {
    const body = await parseBody(req)
    const { updates } = body // [{ playerName, teamName, international }]
    if (!updates || !Array.isArray(updates)) return jsonRes(res, { error: 'Missing updates array' }, 400)
    const league = readJSON('league.json')
    for (const u of updates) {
      const team = league.teams.find(t => t.name === u.teamName)
      if (!team) continue
      const player = team.players.find(p => p.name === u.playerName)
      if (!player) continue
      player.international = !!u.international
    }
    writeJSON('league.json', league)

    return jsonRes(res, { success: true })
  }

  // --- Generate Matchday Report (local engine) ---
  const reportMatch = pathname.match(/^\/api\/generate-report\/(\d+)$/)
  if (reportMatch && req.method === 'POST') {
    const mdNum = parseInt(reportMatch[1], 10)
    const body = await parseBody(req)
    const engine = body.engine || 'local'  // 'local' or 'ai'
    const schedule = readJSON('schedule.json')
    const league = readJSON('league.json')
    const matchday = schedule.matchdays.find(md => md.number === mdNum)
    if (!matchday) return jsonRes(res, { error: 'Matchday not found' }, 404)

    // Persisted report: serve the stored one unless the caller forces a regenerate
    const reportsDir = path.join(dataDir, 'reports', String(schedule.season))
    const reportFile = path.join(reportsDir, 'md' + String(mdNum).padStart(2, '0') + '.json')
    if (!body.force && fs.existsSync(reportFile)) return jsonRes(res, JSON.parse(fs.readFileSync(reportFile, 'utf8')))

    const completedMatches = matchday.matches.filter(m => m.status === 'completed')
    if (!completedMatches.length) return jsonRes(res, { error: 'No completed matches on this matchday' }, 400)

    const historyAll = allHistory(), config = readJSON('config.json'), narrative = narrativeData();
    const through = { ...schedule, matchdays: schedule.matchdays.filter(md => md.number <= mdNum) };
    const standings = buildStandingsFromSchedule(through);
    const context = REPORTS.buildReportContext(completedMatches, standings, league, historyAll, schedule, mdNum, narrative, config);
    let report = REPORTS.localReport(context, completedMatches, league), reportEngine = 'local';
    if (engine === 'ai') {
      try { report = await REPORTS.aiReport(report, league, getAnthropicClient(), config); reportEngine = 'ai'; }
      catch (e) { console.error('AI report fallback:', e.message); reportEngine = 'local (AI fallback: ' + e.message + ')'; }
    }

    // Pictures are seeded by (season, matchday, fixture, index, attempt): same data, same picture
    const seedKeyFor = m => schedule.season + '-' + mdNum + '-' + m.home + '-' + m.away + '-' + matchday.matches.indexOf(m) + '-' + (m.attempt || 0)
    report.illustrations = completedMatches.map(m => {
      const homeTeam = league.teams.find(t => t.name === m.home)
      const awayTeam = league.teams.find(t => t.name === m.away)
      return generateMatchSVG(m, homeTeam, awayTeam, seedKeyFor(m))
    })

    // 2 still "photographs" per match: the fact-driven moment, then a different one
    report.stills = completedMatches.map(m => {
      const homeTeam = league.teams.find(t => t.name === m.home)
      const awayTeam = league.teams.find(t => t.name === m.away)
      return matchStills(m, homeTeam, awayTeam, seedKeyFor(m))
    })

    report.highlights = [];
    report.press = [];
    for (const match of completedMatches) {
      const index = matchday.matches.indexOf(match);
      if (match.goalTraces?.length && config.video?.autoHighlights) {
        const relative = 'media/s' + schedule.season + '/md' + mdNum + '/' + index + '-' + match.seed + '-highlights.mp4';
        try { await require('./lib/highlights').renderHighlights(match, path.join(siteDir, relative), { ffmpeg: config.video.ffmpeg }); report.highlights.push({ home: match.home, away: match.away, url: '/' + relative }); }
        catch (e) { report.mediaWarning = e.message; }
      }
      if (config.aiPhotos === true) {
        try { const photo = await PHOTOS.pressPhoto(match, league, context, { root: __dirname, siteDir, settings: config.imagegen || {} }); if (photo) report.press.push(photo); }
        catch (e) { report.photoWarning = e.message; }
      }
    }
    if (report.press.length) writeJSON('league.json', league);
    writeJSON('narrative.json', REPORTS.updateNarrative(narrative, report));
    const payload = { success: true, report, engine: reportEngine, season: schedule.season, matchday: mdNum, generatedAt: new Date().toISOString() }
    fs.mkdirSync(reportsDir, { recursive: true })
    writeJSON(path.relative(dataDir,reportFile), payload)
    return jsonRes(res, payload)
  }

  // --- Read a persisted matchday report ---
  const reportGet = pathname.match(/^\/api\/report\/(\d+)$/)
  if (reportGet && req.method === 'GET') {
    const schedule = readJSON('schedule.json')
    const requestedSeason = url.searchParams.has('season') ? Number(url.searchParams.get('season')) : schedule.season;
    if (!Number.isSafeInteger(requestedSeason) || requestedSeason < 1) return jsonRes(res, { error: 'Invalid season' }, 400);
    const reportFile = path.join(dataDir, 'reports', String(requestedSeason), 'md' + String(parseInt(reportGet[1], 10)).padStart(2, '0') + '.json')
    if (!fs.existsSync(reportFile)) return jsonRes(res, { error: 'No report' }, 404)
    return jsonRes(res, JSON.parse(fs.readFileSync(reportFile, 'utf8')))
  }

  const previewRoute = pathname.match(/^\/api\/preview\/(\d+)$/);
  if (previewRoute && req.method === 'GET') {
    const schedule = readJSON('schedule.json'), md = Number(previewRoute[1]);
    const matchday = schedule.matchdays.find(d => d.number === md);
    if (!matchday) return jsonRes(res, { error: 'Matchday not found' }, 404);
    const before = { ...schedule, matchdays: schedule.matchdays.filter(d => d.number < md) };
    const league = readJSON('league.json');
    const context = REPORTS.buildReportContext(matchday.matches, buildStandingsFromSchedule(before), league, allHistory(), schedule, md, narrativeData(), readJSON('config.json'), {preview:true});
    return jsonRes(res, { ...context, matches: context.matches.map(m => ({ ...m, keyPlayers: [m.home,m.away].map(name => { const t = league.teams.find(t => t.name === name); return { team: name, player: lineup(t || {}).slice().sort((a,b) => Number(b.rating)-Number(a.rating))[0]?.name, coach: t?.coach?.name, style: t?.coach?.style }; }), question: m.derby.derby ? 'How are you preparing for this rivalry?' : 'What will decide the race to five?' })) });
  }
  if (pathname === '/api/awards-race' && req.method === 'GET') return jsonRes(res, REPORTS.awardsRace(readJSON('schedule.json')));
  const seasonReportRoute = pathname.match(/^\/api\/season-report\/(\d+)$/);
  if (seasonReportRoute && req.method === 'GET') {
    const file = path.join(dataDir, 'reports', seasonReportRoute[1], 'season.json');
    if (!fs.existsSync(file)) return jsonRes(res, { error: 'Season report not yet available' }, 404);
    return jsonRes(res, JSON.parse(fs.readFileSync(file, 'utf8')));
  }
  if (pathname === '/api/portrait' && req.method === 'POST') {
    const body = await parseBody(req), league = readJSON('league.json'), config = readJSON('config.json');
    const team = league.teams.find(t => t.name === body.team), person = team?.players.find(p => p.name === body.player);
    if (!person) return jsonRes(res, { error: 'Player not found' }, 404);
    const portrait = await PHOTOS.portrait(person, team, { root: __dirname, siteDir, settings: config.imagegen || {} });
    writeJSON('league.json', league); return jsonRes(res, { portrait });
  }
  // --- Trade player away (retire / abroad / non-LFA) ---
  if (pathname === '/api/trade-player-away' && req.method === 'POST') {
    const body = await parseBody(req)
    const { playerName, fromTeam, status } = body  // status: 'retired', 'abroad', 'non-lfa'
    if (!playerName || !fromTeam || !status) return jsonRes(res, { error: 'Missing playerName, fromTeam, or status' }, 400)
    if (!['retired', 'abroad', 'non-lfa'].includes(status)) return jsonRes(res, { error: 'Invalid status' }, 400)

    const league = readJSON('league.json')
    const history = allHistory()
    const src = league.teams.find(t => t.name === fromTeam)
    if (!src) return jsonRes(res, { error: 'Team not found' }, 404)
    const pIdx = src.players.findIndex(p => p.name === playerName)
    if (pIdx === -1) return jsonRes(res, { error: 'Player not found on team' }, 404)

    // --- Non-LFA: move to a non-LFA team roster, NOT to Hall of Fame ---
    if (status === 'non-lfa') {
      const rawName = typeof body.toNonLfaTeam === 'string' ? body.toNonLfaTeam.trim() : ''
      if (!rawName) return jsonRes(res, { error: 'Missing toNonLfaTeam: provide an existing non-LFA team name or a new one' }, 400)
      // Reject collision with LFA team names
      if (league.teams.find(t => t.name.toLowerCase() === rawName.toLowerCase())) {
        return jsonRes(res, { error: 'A team in the LFA already has that name' }, 400)
      }
      const player = src.players.splice(pIdx, 1)[0]

      if (!Array.isArray(league.nonLfaTeams)) league.nonLfaTeams = []
      let nlt = league.nonLfaTeams.find(t => t.name.toLowerCase() === rawName.toLowerCase())
      let created = false
      if (!nlt) {
        nlt = { name: rawName, createdSeason: history.currentSeason, players: [] }
        league.nonLfaTeams.push(nlt)
        created = true
      }
      if (!Array.isArray(nlt.players)) nlt.players = []

      // Stamp move metadata onto the player (non-destructive to player fields)
      const moved = Object.assign({}, player, {
        previousLfaTeam: fromTeam,
        leftLfaSeason: history.currentSeason
      })
      IDS.ensureLeague(league);
      IDS.recordTransfer(league,player,src,nlt,history.currentSeason);
      moved.captain=false;moved.starter=false;
      nlt.players.push(moved)

      if(!src.players.some(p=>p.captain)){const replacement=lineup(src)[0];if(replacement){replacement.captain=true;src.captain=replacement.name;}}
    recalcTeamRating(src)
      writeJSON('league.json', league)

      return jsonRes(res, { success: true, player: moved, nonLfaTeam: { name: nlt.name, created, roster: nlt.players.length } })
    }

    // --- Retired / abroad: Hall of Fame path ---
    const player = src.players.splice(pIdx, 1)[0]

    // Gather achievements from history
    const achievements = []
    for (const s of history.seasons) {
      if (s.champion) {
        const teamSnap = (s.teams || []).find(t => t.name === fromTeam)
        const inRoster = (s.playerSeasonStats || []).some(p => (p.id ? p.id===player.id : p.name===playerName && p.team===fromTeam)) || (teamSnap?.players || []).some(p => p.name === playerName)
        if (s.championRoster ? s.championRoster.some(p=>p.id===player.id) : inRoster && s.champion === fromTeam) achievements.push({ type: 'champion', season: s.number })
      }
      if (s.awards) {
        for (const [key, award] of Object.entries(s.awards)) {
          if (award && (award.id ? award.id===player.id : award.name===playerName && award.team===fromTeam)) achievements.push({ type: key, season: s.number })
        }
      }
    }

    // Build hall of fame entry
    const entry = {
      id: player.id, appearance: player.appearance,
      name: player.name,
      position: player.position,
      lastTeam: fromTeam,
      rating: player.rating,
      age: player.age || null,
      skill: player.skill || {},
      height: player.height || null,
      international: player.international || false,
      status,
      seasonLeft: history.currentSeason,
      achievements
    }

    if (!league.hallOfFame) league.hallOfFame = { players: [], coaches: [] }
    entry.career=REPORTS.careerSummary(history,player);
    entry.ceremony=playerName+' leaves '+fromTeam+' with '+entry.career.appearances+' recorded appearances and '+entry.career.goals+' goals.';
    league.hallOfFame.players.push(entry);
    const narrative=narrativeData();narrative.departures ||= [];narrative.departures.push({season:history.currentSeason,name:playerName,team:fromTeam,status});writeJSON('narrative.json',narrative);

    if(!src.players.some(p=>p.captain)){const replacement=lineup(src)[0];if(replacement){replacement.captain=true;src.captain=replacement.name;}}
    recalcTeamRating(src)

    writeJSON('league.json', league)

    return jsonRes(res, { success: true, player: entry })
  }

  // --- Add new player to team ---
  if (pathname === '/api/add-player' && req.method === 'POST') {
    const body = await parseBody(req)
    const { teamName, name, position, age, rating } = body
    if (!teamName || !name || !position) return jsonRes(res, { error: 'Missing teamName, name, or position' }, 400)

    const league = readJSON('league.json')
    const team = league.teams.find(t => t.name === teamName)
    if (!team) return jsonRes(res, { error: 'Team not found' }, 404)

    // Check for duplicate name on the team
    if (team.players.find(p => p.name === name)) return jsonRes(res, { error: 'Player with that name already on team' }, 400)

    const r = parseInt(rating, 10) || 60
    const a = parseInt(age, 10) || 22
    const newPlayer = {
      name,
      position,
      rating: String(Math.min(99, Math.max(40, r))),
      starter: team.players.length < 6,
      skill: {
        passing: String(50 + Math.floor(Math.random() * 20)),
        shooting: String(50 + Math.floor(Math.random() * 20)),
        tackling: String(50 + Math.floor(Math.random() * 20)),
        saving: position === 'GK' ? String(60 + Math.floor(Math.random() * 20)) : String(30 + Math.floor(Math.random() * 20)),
        agility: String(50 + Math.floor(Math.random() * 20)),
        strength: String(50 + Math.floor(Math.random() * 20)),
        penalty_taking: String(40 + Math.floor(Math.random() * 20)),
        jumping: String(50 + Math.floor(Math.random() * 20)),
        speed: String(50 + Math.floor(Math.random() * 20)),
        marking: String(50 + Math.floor(Math.random() * 20)),
        head_game: String(50 + Math.floor(Math.random() * 20)),
        set_piece_taking: String(40 + Math.floor(Math.random() * 20))
      },
      currentPOS: [200, 0],
      fitness: 100,
      height: 170 + Math.floor(Math.random() * 25),
      injured: false,
      age: a,
      captain: false,
      international: false
    }

    team.players.push(newPlayer)

    recalcTeamRating(team)

    writeJSON('league.json', league)

    return jsonRes(res, { success: true, player: newPlayer })
  }

  // --- Transfer coach between LFA teams ---
  if (pathname === '/api/transfer-coach' && req.method === 'POST') {
    const body = await parseBody(req)
    const { fromTeam, toTeam } = body
    if (!fromTeam || !toTeam) return jsonRes(res, { error: 'Missing fromTeam or toTeam' }, 400)
    if (fromTeam === toTeam) return jsonRes(res, { error: 'Source and destination teams are the same' }, 400)

    const league = readJSON('league.json')
    const src = league.teams.find(t => t.name === fromTeam)
    const dst = league.teams.find(t => t.name === toTeam)
    if (!src) return jsonRes(res, { error: 'Source team not found' }, 404)
    if (!dst) return jsonRes(res, { error: 'Destination team not found' }, 404)
    if (!src.coach) return jsonRes(res, { error: 'Source team has no coach' }, 400)
    if (dst.coach) return jsonRes(res, { error: 'Destination team already has a coach. Trade them away first.' }, 400)

    IDS.recordTransfer(league,src.coach,src,dst,readJSON('history.json').currentSeason);
    dst.coach = src.coach
    src.coach = null

    writeJSON('league.json', league)

    return jsonRes(res, { success: true, coach: dst.coach.name, from: fromTeam, to: toTeam })
  }

  // --- Trade coach away (retire / abroad / non-LFA) ---
  if (pathname === '/api/trade-coach-away' && req.method === 'POST') {
    const body = await parseBody(req)
    const { teamName, status } = body  // status: 'retired', 'abroad', 'non-lfa'
    if (!teamName || !status) return jsonRes(res, { error: 'Missing teamName or status' }, 400)
    if (!['retired', 'abroad', 'non-lfa'].includes(status)) return jsonRes(res, { error: 'Invalid status' }, 400)

    const league = readJSON('league.json')
    const history = readJSON('history.json')
    const team = league.teams.find(t => t.name === teamName)
    if (!team) return jsonRes(res, { error: 'Team not found' }, 404)
    if (!team.coach) return jsonRes(res, { error: 'Team has no coach' }, 400)

    const coach = team.coach

    // Gather coach achievements
    const achievements = []
    for (const s of history.seasons) {
      if (s.championCoach ? s.championCoach.id===coach.id : s.champion === teamName && s.coachSeasonStats?.some(c=>c.coachId===coach.id)) achievements.push({ type: 'champion', season: s.number })
      if (s.awards && s.awards.coachOfYear && s.awards.coachOfYear.id === coach.id) {
        achievements.push({ type: 'coachOfYear', season: s.number })
      }
    }

    const entry = {
      id: coach.id, appearance:coach.appearance, name: coach.name,
      lastTeam: teamName,
      rating: coach.rating,
      style: coach.style,
      age: coach.age || null,
      status,
      seasonLeft: history.currentSeason,
      achievements
    }

    if (!league.hallOfFame) league.hallOfFame = { players: [], coaches: [] }
    league.hallOfFame.coaches.push(entry)

    // Remove coach from team
    team.coach = null

    writeJSON('league.json', league)

    return jsonRes(res, { success: true, coach: entry })
  }

  // --- Replace coach (set new coach for a team) ---
  if (pathname === '/api/replace-coach' && req.method === 'POST') {
    const body = await parseBody(req)
    const { teamName, name, rating, style } = body
    if (!teamName || !name) return jsonRes(res, { error: 'Missing teamName or name' }, 400)

    const league = readJSON('league.json')
    const team = league.teams.find(t => t.name === teamName)
    if (!team) return jsonRes(res, { error: 'Team not found' }, 404)

    const r = parseInt(rating, 10) || 60
    const s = ['attacking', 'defensive', 'balanced', 'possession', 'counter-attack'].includes(style) ? style : 'balanced'
    team.coach = { name, rating: String(Math.min(99, Math.max(40, r))), style: s, age: 45 + Math.floor(Math.random() * 15) }

    writeJSON('league.json', league)

    return jsonRes(res, { success: true, coach: team.coach })
  }

  // --- Recall player from abroad ---
  if (pathname === '/api/recall-player' && req.method === 'POST') {
    const body = await parseBody(req)
    const { playerName, toTeam } = body
    if (!playerName || !toTeam) return jsonRes(res, { error: 'Missing playerName or toTeam' }, 400)

    const league = readJSON('league.json')
    if (!league.hallOfFame) return jsonRes(res, { error: 'No hall of fame data' }, 404)
    const pIdx = league.hallOfFame.players.findIndex(p => p.name === playerName && p.status === 'abroad')
    if (pIdx === -1) return jsonRes(res, { error: 'Player not found abroad' }, 404)

    const team = league.teams.find(t => t.name === toTeam)
    if (!team) return jsonRes(res, { error: 'Team not found' }, 404)

    const entry = league.hallOfFame.players.splice(pIdx, 1)[0]
    const player = {
      id:entry.id, appearance:entry.appearance, name: entry.name,
      position: entry.position,
      rating: entry.rating,
      starter: team.players.length < 6,
      skill: entry.skill || {},
      currentPOS: [200, 0],
      fitness: 100,
      height: entry.height || 180,
      injured: false,
      age: entry.age || 25,
      captain: false,
      international: entry.international || false
    }
    team.players.push(player)

    recalcTeamRating(team)

    writeJSON('league.json', league)

    return jsonRes(res, { success: true, player })
  }

  // --- Recall coach from abroad ---
  if (pathname === '/api/recall-coach' && req.method === 'POST') {
    const body = await parseBody(req)
    const { coachName, toTeam } = body
    if (!coachName || !toTeam) return jsonRes(res, { error: 'Missing coachName or toTeam' }, 400)

    const league = readJSON('league.json')
    if (!league.hallOfFame) return jsonRes(res, { error: 'No hall of fame data' }, 404)
    const cIdx = league.hallOfFame.coaches.findIndex(c => c.name === coachName && c.status === 'abroad')
    if (cIdx === -1) return jsonRes(res, { error: 'Coach not found abroad' }, 404)

    const team = league.teams.find(t => t.name === toTeam)
    if (!team) return jsonRes(res, { error: 'Team not found' }, 404)

    const entry = league.hallOfFame.coaches.splice(cIdx, 1)[0]
    team.coach = { id: entry.id, appearance: entry.appearance, name: entry.name, rating: entry.rating, style: entry.style, age: entry.age || 50 }

    writeJSON('league.json', league)

    return jsonRes(res, { success: true, coach: team.coach })
  }

  // --- Hall of Fame data ---
  if (pathname === '/api/hall-of-fame' && req.method === 'GET') {
    const league = readJSON('league.json')
    const history = allHistory()
    const hof = league.hallOfFame || { players: [], coaches: [] }
    for(const p of hof.players || [])p.career=REPORTS.careerSummary(history,p)
    return jsonRes(res, { success: true, ...hof })
  }

  const highlightRoute = pathname.match(/^\/api\/highlights\/(\d+)\/(\d+)$/);
  if (highlightRoute && req.method === 'POST') {
    const schedule = readJSON('schedule.json');
    const md = schedule.matchdays.find(m => m.number === Number(highlightRoute[1]));
    const match = md?.matches[Number(highlightRoute[2])];
    if (!match?.goalTraces?.length) return jsonRes(res, { error: 'This match has no physics replay traces' }, 400);
    const relative = 'media/s' + schedule.season + '/md' + md.number + '/' + highlightRoute[2] + '-' + match.seed + '-highlights.mp4';
    await require('./lib/highlights').renderHighlights(match, path.join(siteDir, relative), { ffmpeg: readJSON('config.json').video?.ffmpeg });
    return jsonRes(res, { url: '/' + relative });
  }
  if (pathname.startsWith('/api/')) return jsonRes(res,{error:'Unknown API route'},404);
  // --- Static files ---
  let filePath = pathname === '/' ? '/index.html' : pathname
  let decoded
  try { decoded = decodeURIComponent(filePath) } catch (_) { res.writeHead(400); res.end('Bad request'); return }
  filePath = path.join(siteDir, decoded)
  if (path.relative(path.resolve(siteDir), filePath).startsWith('..') || path.isAbsolute(path.relative(path.resolve(siteDir), filePath))) { res.writeHead(403); res.end(); return }

  fs.readFile(filePath, (err, data) => {
    if (err) { res.writeHead(404); res.end('Not found'); return }
    if (path.resolve(filePath) === path.resolve(siteDir, 'index.html')) data = Buffer.from(data.toString().replace(/\/\*__DATA_START__\*\/[\s\S]*?\/\*__DATA_END__\*\//, () => persistence.dataScript(dataDir)))
    const ext = path.extname(filePath)
    const types = {
      '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json',
      '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg',
      '.webm': 'video/webm', '.mp4': 'video/mp4'
    }
    const headers = { 'Content-Type': (types[ext] || 'text/html') + '; charset=utf-8' }
    if (pathname.startsWith('/media/')) headers['Cache-Control'] = 'public, max-age=31536000'
    res.writeHead(200, headers)
    res.end(data)
  })
}

// Error boundary: any throw inside handle() becomes a JSON 500 instead of an
// unhandled rejection (which exits Node 24 and takes the whole server down).
const checkpointFor = endpoint => /\/(?:edit-match-stats|season-editor\/save|start-new-season|develop-season|new-league|checkpoints\/restore|transfer-player|trade-player-away|trade-coach-away)/.test(endpoint) ? endpoint.replace('/api/','Before ') : undefined;
async function runMutation(req, signal, receiptId) {
  let response;
  await store.transaction(async () => {
    const capture={_capture:true};
    await handle(req,capture);
    response=capture.result || {status:404,data:{error:'Unknown operation'}};
    if(response.status>=400) { const error=new Error(response.data.error || 'Operation failed');error.status=response.status;throw error; }
    signal?.throwIfAborted();
    if(receiptId) store.write('receipts/'+receiptId+'.json',response.data);
  },{signal,checkpoint:checkpointFor(req.url)});
  return response;
}
const jobs=require('./lib/jobs').createJobs({dataDir,execute:async(job,signal)=>{
  if(readJSON('schedule.json').season!==job.season)throw new Error('This job belongs to an earlier season');
  const req=Readable.from([JSON.stringify(job.body || {})]);req.url=job.endpoint;req.method='POST';req.headers={};
  await runMutation(req,signal,job.id);
}});
const upgrades=require('./lib/upgrade-api').createUpgradeAPI({readJSON,writeJSON,jsonRes,parseBody,store,jobs,allHistory,siteDir,root:__dirname});
let mutationQueue = Promise.resolve();
const server = http.createServer((req, res) => {
  const run = async () => {
    try {
      if(req.method==='POST') {const result=await runMutation(req);jsonRes(res,result.data,result.status);}
      else await handle(req,res);
    } catch(e) {console.error(e.message);if(!res.headersSent)jsonRes(res,{error:e.message},e.status || 500);else res.end();}
  };
  if(req.method==='POST' && !req.url.startsWith('/api/jobs')) mutationQueue=mutationQueue.then(run,run);
  else run();
});
store.transaction(()=>{
  const original=readJSON('league.json'),league=IDS.ensureLeague(structuredClone(original));
  if(JSON.stringify(league)!==JSON.stringify(original))writeJSON('league.json',league);
  for(const name of ['schedule.json','history.json','history-archive-s1-s13.json']) if(fs.existsSync(path.join(dataDir,name))) {const before=readJSON(name),after=IDS.linkRecords(structuredClone(before),league);if(JSON.stringify(before)!==JSON.stringify(after))writeJSON(name,after);}
}).then(()=>server.listen(PORT,'127.0.0.1',()=>{persistence.writeJSON(path.join(dataDir,'.server.json'),{pid:process.pid,port:server.address().port,startedAt:new Date().toISOString()});console.log(CONFIG.league.shortName+' server: http://localhost:'+server.address().port)})).catch(e=>{console.error(e);process.exitCode=1;});
