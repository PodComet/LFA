// Measure the physics engine with the same team prep as simulate.js (prepareTeam = coach boost + formation).
// Usage: node scripts/measure-engine.js [N=12]
// Reads data/ but never writes. Prints per match: score, how it ended, iterations, wall time,
// goals credited to a player from the other roster, goals by the two starting keepers; then a summary.
const engine = require('../engine/engine')
const { prepareTeam, MAX_ITERATIONS, pitch } = require('../simulate')
const { isLegalFinal, clockStop } = require('../rules')
const league = require('../data/league.json')

const N = parseInt(process.argv[2] || '12', 10)
const teams = league.teams.filter(t => t.players.length >= 6)
// Pairing i: teams[i % T] v teams[(i + 1 + floor(i / T)) % T] — every team plays, no self-pairing while N < T*(T-1)
const pairFor = i => [teams[i % teams.length], teams[(i + 1 + Math.floor(i / teams.length)) % teams.length]]

// Same loop shape as simulate.js runMatch(), minus substitutions and console output.
async function playOne(tA, tB) {
  const a = prepareTeam(tA), b = prepareTeam(tB)
  let md = await engine.initiateGame(a.engineTeam, b.engineTeam, pitch)
  const stopAt = clockStop()
  const iterCap = stopAt === 0 ? 3000 + Math.floor(Math.random() * 12000) : Infinity
  let iteration = 0, extended = false, endedBy = 'goals'
  let goals = 0, wrongTeam = 0, gkGoals = 0
  const keepers = new Set([a.engineTeam.players[0].name, b.engineTeam.players[0].name])
  const t0 = Date.now()
  for (;;) {
    const ko = md.kickOffTeamStatistics.goals, st = md.secondTeamStatistics.goals
    if (iteration >= iterCap || (stopAt > 0 && ko + st >= stopAt)) { endedBy = 'clock'; break }
    if (iteration >= MAX_ITERATIONS && isLegalFinal(ko, st)) { endedBy = 'capped'; break }
    md = await engine.playIteration(md)
    iteration++
    for (const entry of md.iterationLog) {
      const m = entry.match(/^Goal Scored by - (.+?) - \((.+)\)$/)
      if (!m) continue
      goals++
      const rosterTeam = [tA, tB].find(t => t.players.some(p => p.name === m[1]))
      if (!rosterTeam || rosterTeam.name !== m[2]) wrongTeam++
      if (keepers.has(m[1])) gkGoals++
    }
    const g1 = md.kickOffTeamStatistics.goals, g2 = md.secondTeamStatistics.goals
    if (g1 >= 4 && g2 >= 4) extended = true
    if (g1 === 5 && g2 === 5) break
    if (!extended && (g1 >= 5 || g2 >= 5)) break
    if (extended && (g1 >= 6 || g2 >= 6)) break
  }
  const score = [md.kickOffTeamStatistics.goals, md.secondTeamStatistics.goals]
  return { home: tA.name, away: tB.name, score, endedBy, iteration, ms: Date.now() - t0, goals, wrongTeam, gkGoals,
    legal: isLegalFinal(score[0], score[1]) }
}

const median = xs => { const s = [...xs].sort((x, y) => x - y); return s[Math.floor(s.length / 2)] }

;(async () => {
  const rows = []
  for (let i = 0; i < N; i++) {
    const [tA, tB] = pairFor(i)
    const r = await playOne(tA, tB)
    rows.push(r)
    console.log(`${String(i + 1).padStart(2)}. ${r.home} v ${r.away}: ${r.score.join('-')} ${r.endedBy.padEnd(6)} ` +
      `${String(r.iteration).padStart(6)} it ${String((r.ms / 1000).toFixed(1)).padStart(5)} s  wrong-team goals ${r.wrongTeam}/${r.goals}` +
      (r.legal ? '' : '  ILLEGAL'))
  }
  const goals = rows.reduce((s, r) => s + r.goals, 0)
  const wrong = rows.reduce((s, r) => s + r.wrongTeam, 0)
  const gk = rows.reduce((s, r) => s + r.gkGoals, 0)
  const its = rows.map(r => r.iteration), ms = rows.map(r => r.ms)
  console.log('')
  console.log(`matches ${rows.length}  goals ${goals}  own-team attribution ${goals ? ((goals - wrong) / goals * 100).toFixed(1) : 'n/a'}%  keeper goals ${gk}`)
  console.log(`iterations median ${median(its)}  min ${Math.min(...its)}  max ${Math.max(...its)}`)
  console.log(`cap hits ${rows.filter(r => r.endedBy === 'capped').length}  clock-ended ${rows.filter(r => r.endedBy === 'clock').length}  draws ${rows.filter(r => r.score[0] === r.score[1]).length}  illegal ${rows.filter(r => !r.legal).length}`)
  console.log(`wall time total ${(ms.reduce((a, b) => a + b, 0) / 1000).toFixed(1)} s  median ${(median(ms) / 1000).toFixed(1)} s  max ${(Math.max(...ms) / 1000).toFixed(1)} s`)
})().catch(e => { console.error(e); process.exit(1) })
