const test = require('node:test')
const assert = require('node:assert')
const fs = require('fs')
const path = require('path')
const { isLegalFinal, raceScore, shootout, clockStop, CLOCK_RATE, LEGAL_SCORE_TEXT } = require('../rules')

const DATA = path.join(__dirname, '..', 'data')

// Seeded PRNG so the statistical tests are reproducible (same algorithm Task 12 ships in lib/faces.js).
function mulberry32(seed) {
  let s = seed >>> 0
  return function () {
    s = (s + 0x6D2B79F5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const N = 1e5

test('isLegalFinal: exact legal set for 0..7 x 0..7', () => {
  const legal = new Set(['5-0', '5-1', '5-2', '5-3', '6-4', '5-5'])
  for (let a = 0; a <= 7; a++) for (let b = 0; b <= 7; b++) {
    const hi = Math.max(a, b), lo = Math.min(a, b)
    const expected = hi <= 4 || legal.has(hi + '-' + lo)
    assert.strictEqual(isLegalFinal(a, b), expected, `${a}-${b}`)
  }
})

test('isLegalFinal: rejects 5-4, 6-5, 6-6, 7-0, negatives, non-integers, strings', () => {
  for (const [a, b] of [[5, 4], [4, 5], [6, 5], [5, 6], [6, 6], [7, 0], [0, 7], [-1, 0], [0, -1], [1.5, 0], [5, 1.5]]) {
    assert.strictEqual(isLegalFinal(a, b), false, `${a}-${b}`)
  }
  assert.strictEqual(isLegalFinal('5', 0), false)
  assert.strictEqual(isLegalFinal(5, '0'), false)
  assert.strictEqual(isLegalFinal(null, 0), false)
  assert.strictEqual(isLegalFinal(undefined, undefined), false)
  assert.strictEqual(isLegalFinal(NaN, 0), false)
})

test('constants: CLOCK_RATE is 0.05 and the rule text is exported', () => {
  assert.strictEqual(CLOCK_RATE, 0.05)
  assert.strictEqual(LEGAL_SCORE_TEXT, 'Illegal LFA score: first to 5 (5-0..5-3), 6-4 after 4-4, 5-5 draw, or clock-ended with both <= 4')
})

test('clockStop: Infinity or an integer 0..8; ~5% of calls stop', () => {
  const rnd = mulberry32(7)
  let stops = 0
  for (let i = 0; i < N; i++) {
    const s = clockStop(rnd)
    if (s === Infinity) continue
    stops++
    assert.ok(Number.isInteger(s) && s >= 0 && s <= 8, `stopAt ${s}`)
  }
  const rate = stops / N
  assert.ok(rate > 0.035 && rate < 0.065, `clockStop rate ${rate}`)
})

test('raceScore: 1e5 samples all legal; clock rate 5% +/- 1.5; 4-4 clock-out occurs; extended flag consistent', () => {
  const rnd = mulberry32(42)
  let clock = 0, fourFour = 0
  for (let i = 0; i < N; i++) {
    const r = raceScore(0.55, rnd)
    const [h, a] = r.score
    assert.ok(isLegalFinal(h, a), `illegal ${h}-${a}`)
    assert.strictEqual(r.clockEnded, Math.max(h, a) <= 4, `clockEnded flag ${h}-${a}`)
    if (r.extended) assert.ok(h >= 4 && a >= 4, `extended but ${h}-${a}`)
    if (Math.max(h, a) === 6) assert.ok(r.extended, `6-4 without extended`)
    if (r.clockEnded) clock++
    if (h === 4 && a === 4) fourFour++
  }
  const rate = clock / N
  assert.ok(rate > 0.035 && rate < 0.065, `clock-out rate ${rate}`)
  assert.ok(fourFour >= 1, 'no 4-4 clock-out in 1e5 samples')
})

test('raceScore: draw rate between 8% and 18% at pHome 0.5', () => {
  const rnd = mulberry32(2026)
  let draws = 0
  for (let i = 0; i < N; i++) {
    const [h, a] = raceScore(0.5, rnd).score
    if (h === a) draws++
  }
  const rate = draws / N
  assert.ok(rate > 0.08 && rate < 0.18, `draw rate ${rate}`)
})

test('shootout: always a winner, kicks differ, at least 5 rounds', () => {
  const rnd = mulberry32(99)
  for (let i = 0; i < 1e4; i++) {
    const r = shootout(rnd)
    assert.ok(r.winner === 0 || r.winner === 1)
    assert.notStrictEqual(r.kicks[0], r.kicks[1])
    assert.strictEqual(r.winner, r.kicks[0] > r.kicks[1] ? 0 : 1)
    assert.ok(Math.max(r.kicks[0], r.kicks[1]) <= 5 || r.kicks[0] + r.kicks[1] >= 5)
  }
})

// Collect every 2-element `score` array anywhere under a value (matchResults, playoff games, SF, final).
function collectScores(v, out) {
  if (Array.isArray(v)) { v.forEach(x => collectScores(x, out)); return out }
  if (v && typeof v === 'object') {
    if (Array.isArray(v.score) && v.score.length === 2) out.push(v.score)
    for (const k of Object.keys(v)) if (k !== 'score') collectScores(v[k], out)
  }
  return out
}

// Season 14 in data/ still carries six 6-5 / 5-6 results, so this assertion FAILS until Task 8
// (scripts/reset-s14-s15.js) zeroes the seasons and writes the marker file data/.reset-done.
const resetDone = fs.existsSync(path.join(DATA, '.reset-done'))
test('every stored score in data/ passes isLegalFinal', { skip: !resetDone && 'data/.reset-done missing: Task 8 reset not applied yet (season 14 has 6-5)' }, () => {
  const schedule = JSON.parse(fs.readFileSync(path.join(DATA, 'schedule.json'), 'utf8'))
  const history = JSON.parse(fs.readFileSync(path.join(DATA, 'history.json'), 'utf8'))
  const scores = []
  for (const md of schedule.matchdays) for (const m of md.matches) if (m.status === 'completed') scores.push(m.score)
  for (const s of history.seasons) {
    collectScores(s.matchResults || [], scores)
    collectScores(s.playoffs || null, scores)
  }
  const bad = scores.filter(([h, a]) => !isLegalFinal(h, a))
  assert.deepStrictEqual(bad, [], `illegal stored scores: ${JSON.stringify(bad)}`)
})
