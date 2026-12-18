const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')
const { startServer } = require('./helpers/server')
const { isLegalFinal } = require('../rules')

// The shipped data has a half-played season (25/45). init-playoffs requires every
// match completed, so finish the rest with legal scores straight in the temp copy.
function completeRegularSeason(dataDir) {
  const file = path.join(dataDir, 'schedule.json')
  const schedule = JSON.parse(fs.readFileSync(file, 'utf8'))
  let i = 0
  for (const md of schedule.matchdays) for (const m of md.matches) {
    if (m.status === 'completed') continue
    m.status = 'completed'
    m.score = i % 2 ? [i % 4, 5] : [5, i % 4]   // 5-0..5-3 both ways
    m.method = 'manual'
    i++
  }
  fs.writeFileSync(file, JSON.stringify(schedule, null, 2))
}

async function post(baseUrl, url) {
  const r = await fetch(baseUrl + url, { method: 'POST' })
  const j = await r.json()
  assert.equal(r.status, 200, url + ' -> ' + JSON.stringify(j))
  assert.equal(j.success, true, url)
  return j.playoffs
}

// A fresh bracket on the same temp copy: init-playoffs refuses while schedule.playoffs exists.
function resetBracket(dataDir) {
  const file = path.join(dataDir, 'schedule.json')
  const schedule = JSON.parse(fs.readFileSync(file, 'utf8'))
  delete schedule.playoffs
  fs.writeFileSync(file, JSON.stringify(schedule, null, 2))
}

function checkGame(g, home, away, label) {
  assert.equal(typeof g.overtime, 'boolean', label + ' overtime must be a boolean, got ' + g.overtime)
  assert.ok(Array.isArray(g.score) && isLegalFinal(g.score[0], g.score[1], { overtime: g.overtime }), label + ' illegal score ' + JSON.stringify(g.score) + ' overtime=' + g.overtime)
  const [h, a] = g.score
  assert.notEqual(h, a, label + ' a playoff game cannot end level')
  if (g.overtime) {
    assert.equal(Math.abs(h - a), 1, label + ' overtime is decided by exactly one goal')
    assert.ok(Math.max(h, a) <= 6, label + ' overtime score cannot exceed 6-5')
  }
  assert.ok([home, away].includes(g.winner), label + ' winner must be a participant, got ' + g.winner)
  assert.equal(g.winner, h > a ? home : away, label + ' winner must be the higher score')
}

test('playoffs: every game is a legal final, decided by winner, level games go to sudden-death overtime', async () => {
  const srv = await startServer()
  try {
    completeRegularSeason(srv.dataDir)
    let po = await post(srv.baseUrl, '/api/init-playoffs')
    let overtimes = 0
    // Quarterfinals: best of 3, simulate until each series has a winner
    for (let qi = 0; qi < 4; qi++) {
      while (!po.quarterFinals[qi].winner) po = await post(srv.baseUrl, '/api/simulate-playoff/qf/' + qi)
      const s = po.quarterFinals[qi]
      let hi = 0, lo = 0
      for (const [gi, g] of s.games.entries()) {
        checkGame(g, g.home, g.away, 'QF' + qi + ' G' + (gi + 1))
        if (g.overtime) overtimes++
        if (g.winner === s.higherSeed) hi++; else lo++
      }
      assert.ok(hi === 2 || lo === 2, 'QF' + qi + ' series must be won 2 games')
      assert.equal(s.winner, hi === 2 ? s.higherSeed : s.lowerSeed, 'QF' + qi + ' series winner')
      assert.equal(s.seriesScore, hi === 2 ? hi + '-' + lo : lo + '-' + hi)
    }
    // Semifinals + final
    for (let si = 0; si < 2; si++) {
      po = await post(srv.baseUrl, '/api/simulate-playoff/sf/' + si)
      const sf = po.semiFinals[si]
      checkGame(sf, sf.team1, sf.team2, 'SF' + si)
      if (sf.overtime) overtimes++
    }
    po = await post(srv.baseUrl, '/api/simulate-playoff/final/0')
    checkGame(po.final, po.final.team1, po.final.team2, 'Final')
    if (po.final.overtime) overtimes++
    assert.equal(po.champion, po.final.winner)
    // The shoot-out record is retired (D3). Names are split so the repo-wide grep for them stays empty.
    const json = JSON.stringify(po)
    for (const retired of ['shoot' + 'out', 'penalty' + 'Winner']) assert.ok(!json.includes(retired), 'playoffs still carry ' + retired)
    for (const s of po.quarterFinals) for (const g of s.games) {
      for (const key of ['away','home','score','overtime','playerStats','goalEvents','winner','method','seed','goalTraces']) assert.ok(key in g, 'QF missing ' + key)
    }
    const games = po.quarterFinals.reduce((n, s) => n + s.games.length, 0) + 3
    console.log('playoff games: ' + games + ', overtimes: ' + overtimes)

    // Keep playing fresh QF brackets until an overtime game is observed (draw rate ~13%:
    // P(none in 60 games) < 0.03%) so the overtime branch is exercised on every run.
    let played = 0, otGame = null
    while (!otGame && played < 60) {
      resetBracket(srv.dataDir)
      // Each season is a distinct deterministic set of fixtures.
      const scheduleFile=path.join(srv.dataDir,'schedule.json');
      const nextSchedule=JSON.parse(fs.readFileSync(scheduleFile)); nextSchedule.season++;
      fs.writeFileSync(scheduleFile,JSON.stringify(nextSchedule));
      po = await post(srv.baseUrl, '/api/init-playoffs')
      for (let qi = 0; qi < 4 && !otGame && played < 60; qi++) {
        while (!po.quarterFinals[qi].winner && !otGame && played < 60) {
          po = await post(srv.baseUrl, '/api/simulate-playoff/qf/' + qi)
          const s = po.quarterFinals[qi]
          const g = s.games[s.games.length - 1]
          played++
          checkGame(g, g.home, g.away, 'extra QF' + qi + ' G' + s.games.length)
          if (g.overtime) otGame = g
        }
      }
    }
    assert.ok(otGame, 'no overtime game in ' + played + ' extra QF games')
    const [h, a] = otGame.score
    assert.equal(Math.abs(h - a), 1)
    assert.ok(Math.max(h, a) <= 6)
    assert.equal(otGame.winner, h > a ? otGame.home : otGame.away)
    const winnerGoals = (h > a ? otGame.goalEvents.home : otGame.goalEvents.away).filter(e => !e.missed)
    assert.equal(winnerGoals.length, Math.max(h, a), 'goal events sum to the final (post-overtime) score')
    assert.equal(winnerGoals.filter(e => e.overtime).length, 1, 'exactly one goal event is tagged overtime')
    console.log('overtime game after ' + played + ' extra QF games: ' + JSON.stringify({ home: otGame.home, away: otGame.away, score: otGame.score, overtime: otGame.overtime, winner: otGame.winner }))
  } finally { await srv.stop() }
})
