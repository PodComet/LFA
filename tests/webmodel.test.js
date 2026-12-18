const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { isLegalFinal, raceScore } = require('../rules')
const { startServer } = require('./helpers/server')

test('POST /api/simulate persists a legal score with clockEnded/extended flags', async () => {
  const srv = await startServer()
  try {
    const schedule = await (await fetch(srv.baseUrl + '/api/schedule')).json()
    let mdNum = -1, idx = -1
    for (const md of schedule.matchdays) {
      const i = md.matches.findIndex(m => m.status === 'pending')
      if (i >= 0) { mdNum = md.number; idx = i; break }
    }
    assert.ok(mdNum > 0, 'schedule has a pending match')

    const res = await fetch(`${srv.baseUrl}/api/simulate/${mdNum}/${idx}`, { method: 'POST' })
    assert.equal(res.status, 200)
    const body = await res.json()
    assert.equal(body.success, true)
    const m = body.match
    assert.equal(m.status, 'completed')
    assert.equal(m.method, 'model')
    assert.ok(isLegalFinal(m.score[0], m.score[1]), 'legal final: ' + m.score.join('-'))
    assert.equal(typeof m.clockEnded, 'boolean')
    assert.equal(typeof m.extended, 'boolean')
    assert.equal(m.clockEnded, Math.max(...m.score) <= 4)

    // persisted on disk too
    const onDisk = JSON.parse(fs.readFileSync(path.join(srv.dataDir, 'schedule.json'), 'utf8'))
    const saved = onDisk.matchdays.find(d => d.number === mdNum).matches[idx]
    assert.deepEqual(saved.score, m.score)
    assert.equal(saved.clockEnded, m.clockEnded)
    assert.equal(saved.extended, m.extended)

    // second simulate of the same match is refused
    const again = await fetch(`${srv.baseUrl}/api/simulate/${mdNum}/${idx}`, { method: 'POST' })
    assert.equal(again.status, 400)
  } finally {
    srv.stop()
  }
})

test('raceScore draw rate with scoreProb inputs is 8-18%', () => {
  // copied verbatim from serve-cards.js simulateMatchWithEngine
  function scoreProb(teamRating, oppRating, homeBonus, offBoost, defPenalty) {
    const base = 0.42 + (teamRating - oppRating) / 250 + homeBonus / 10 + (offBoost || 0) / 5 - (defPenalty || 0) / 5
    return Math.max(0.15, Math.min(0.70, base))
  }
  const league = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'runtime', 'league.json'), 'utf8'))
  const ratings = league.teams.map(t => parseInt(t.rating, 10)).filter(Number.isInteger)
  assert.ok(ratings.length >= 2)

  const N = 20000
  let draws = 0
  for (let i = 0; i < N; i++) {
    const r1 = ratings[i % ratings.length]
    const r2 = ratings[Math.floor(i / ratings.length) % ratings.length]
    const p1 = scoreProb(r1, r2, 0.3, 0, 0)
    const p2 = scoreProb(r2, r1, -0.15, 0, 0)
    const { score } = raceScore(p1 / (p1 + p2))
    assert.ok(isLegalFinal(score[0], score[1]), 'illegal ' + score.join('-'))
    if (score[0] === score[1]) draws++
  }
  const rate = draws / N
  assert.ok(rate >= 0.08 && rate <= 0.18, `draw rate ${(rate * 100).toFixed(1)}% outside 8-18%`)
})
