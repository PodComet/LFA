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

function checkGame(g, home, away, label) {
  assert.ok(Array.isArray(g.score) && isLegalFinal(g.score[0], g.score[1]), label + ' illegal score ' + JSON.stringify(g.score))
  assert.ok([home, away].includes(g.winner), label + ' winner must be a participant, got ' + g.winner)
  if (g.score[0] === g.score[1]) {
    assert.ok(Array.isArray(g.shootout) && g.shootout.length === 2, label + ' draw needs a shootout')
    assert.notEqual(g.shootout[0], g.shootout[1], label + ' shootout cannot tie')
    assert.equal(g.winner, g.shootout[0] > g.shootout[1] ? home : away, label + ' winner must follow the kicks')
    assert.equal(g.penaltyWinner, g.winner, label + ' penaltyWinner')
  } else {
    assert.equal(g.shootout, null, label + ' non-draw must not have a shootout')
    assert.equal(g.penaltyWinner, null, label + ' penaltyWinner')
    assert.equal(g.winner, g.score[0] > g.score[1] ? home : away, label + ' winner must be the higher score')
  }
}

test('playoffs: every game is a legal final, decided by winner, draws go to penalties', async () => {
  const srv = await startServer()
  try {
    completeRegularSeason(srv.dataDir)
    let po = await post(srv.baseUrl, '/api/init-playoffs')
    let shootouts = 0
    // Quarterfinals: best of 3, simulate until each series has a winner
    for (let qi = 0; qi < 4; qi++) {
      while (!po.quarterFinals[qi].winner) po = await post(srv.baseUrl, '/api/simulate-playoff/qf/' + qi)
      const s = po.quarterFinals[qi]
      let hi = 0, lo = 0
      for (const [gi, g] of s.games.entries()) {
        checkGame(g, g.home, g.away, 'QF' + qi + ' G' + (gi + 1))
        if (g.shootout) shootouts++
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
      if (sf.shootout) shootouts++
    }
    po = await post(srv.baseUrl, '/api/simulate-playoff/final/0')
    checkGame(po.final, po.final.team1, po.final.team2, 'Final')
    if (po.final.shootout) shootouts++
    assert.equal(po.champion, po.final.winner)
    const games = po.quarterFinals.reduce((n, s) => n + s.games.length, 0) + 3
    console.log('playoff games: ' + games + ', shootouts: ' + shootouts)
  } finally { srv.stop() }
})
