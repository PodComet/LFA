const test = require('node:test')
const assert = require('node:assert')
const fs = require('fs')
const path = require('path')
const { startServer } = require('./helpers/server')
const { LEGAL_SCORE_TEXT } = require('../rules')

// Matchday 6 is pending before and after the Task 8 reset; matchday 1 is completed today and is simulated on the fly (temp copy) once the reset has run.
const PENDING_MD = 6, COMPLETED_MD = 1

async function post(baseUrl, url, body) {
  const res = await fetch(baseUrl + url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  return { status: res.status, json: await res.json() }
}

test('manual entry and stats editor enforce the LFA rule', async (t) => {
  const srv = await startServer()
  t.after(() => srv.stop())
  const schedulePath = path.join(srv.dataDir, 'schedule.json')
  const readMatch = (md, idx) => JSON.parse(fs.readFileSync(schedulePath, 'utf8')).matchdays.find(m => m.number === md).matches[idx]

  await t.test('6-5 is rejected with the rule text and nothing is written', async () => {
    const r = await post(srv.baseUrl, `/api/enter-score/${PENDING_MD}/0`, { score: [6, 5] })
    assert.strictEqual(r.status, 400)
    assert.strictEqual(r.json.error, LEGAL_SCORE_TEXT)
    assert.strictEqual(readMatch(PENDING_MD, 0).status, 'pending')
  })

  await t.test('7-7 is rejected', async () => {
    const r = await post(srv.baseUrl, `/api/enter-score/${PENDING_MD}/0`, { score: [7, 7] })
    assert.strictEqual(r.status, 400)
    assert.strictEqual(r.json.error, LEGAL_SCORE_TEXT)
  })

  await t.test('string digits are coerced ("5","3" -> 5-3) and accepted', async () => {
    const r = await post(srv.baseUrl, `/api/enter-score/${PENDING_MD}/0`, { score: ['5', '3'] })
    assert.strictEqual(r.status, 200)
    const m = readMatch(PENDING_MD, 0)
    assert.deepStrictEqual(m.score, [5, 3])
    assert.strictEqual(m.status, 'completed')
    assert.strictEqual(m.method, 'manual')
    assert.strictEqual(m.clockEnded, false)
    assert.strictEqual(m.extended, false)
  })

  await t.test('3-2 is accepted as a clock-ended match', async () => {
    const r = await post(srv.baseUrl, `/api/enter-score/${PENDING_MD}/1`, { score: [3, 2] })
    assert.strictEqual(r.status, 200)
    const m = readMatch(PENDING_MD, 1)
    assert.deepStrictEqual(m.score, [3, 2])
    assert.strictEqual(m.clockEnded, true)
    assert.strictEqual(m.extended, false)
  })

  await t.test('6-4 is accepted as an extended match', async () => {
    const r = await post(srv.baseUrl, `/api/enter-score/${PENDING_MD}/2`, { score: [6, 4] })
    assert.strictEqual(r.status, 200)
    const m = readMatch(PENDING_MD, 2)
    assert.strictEqual(m.clockEnded, false)
    assert.strictEqual(m.extended, true)
  })

  await t.test('stats edit that would produce 6-5 is rejected before any write', async () => {
    // After the Task 8 reset every match is pending: complete md 1 match 0 on this temp copy so it has playerStats
    if (readMatch(COMPLETED_MD, 0).status !== 'completed') await post(srv.baseUrl, `/api/simulate/${COMPLETED_MD}/0`, {})
    const before = readMatch(COMPLETED_MD, 0)
    const body = {
      home: before.playerStats.home.map((p,i)=>({name:p.name,goals:i===0?6:0})),
      away: before.playerStats.away.map((p,i)=>({name:p.name,goals:i===0?5:0}))
    }
    const r = await post(srv.baseUrl, `/api/edit-match-stats/${COMPLETED_MD}/0`, body)
    assert.strictEqual(r.status, 400)
    assert.strictEqual(r.json.error, LEGAL_SCORE_TEXT)
    assert.deepStrictEqual(readMatch(COMPLETED_MD, 0), before)
  })
})
