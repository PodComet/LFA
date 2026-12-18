// rules.js — the one LFA score rule. Pure CommonJS, no deps, no I/O.
// Legal finals: 5-0..5-3 (first to 5), 6-4 (after 4-4, first to 6), 5-5 (draw),
// and any score with max(goals) <= 4 (the clock ended the match, ~5%).
// 5-4, 6-5, 6-6 and anything above 6 are never final in league play.
// Playoff overtime (D3): a level game (0-0..4-4 clock draw, or 5-5) plays on and the next goal
// wins, so with { overtime: true } the legal finals are exactly the one-goal margins up to 6-5.
const CLOCK_RATE = 0.05           // share of matches ended by the clock
const LEGAL_SCORE_TEXT = 'Illegal LFA score: first to 5 (5-0..5-3), 6-4 after 4-4, 5-5 draw, or clock-ended with both <= 4'
const OVERTIME_SCORE_TEXT = 'Illegal overtime score: a level game ends with the next goal (one-goal margin, at most 6-5)'
const randInt = (rnd, a, b) => a + Math.floor(rnd() * (b - a + 1))

function isLegalFinal(a, b, opts = {}) {
  if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < 0) return false
  const hi = Math.max(a, b), lo = Math.min(a, b)
  if (opts.overtime) return hi - lo === 1 && hi <= 6   // level n-n (n <= 5) + the sudden-death goal
  if (hi <= 4) return true                 // clock-ended
  if (hi === 5) return lo <= 3 || lo === 5 // first-to-5 win, or 5-5 draw
  return hi === 6 && lo === 4              // extended win
}

// Whistle: Infinity = goal-terminated match; 0..8 = total goals after which the clock ends it.
function clockStop(rnd = Math.random) { return rnd() < CLOCK_RATE ? randInt(rnd, 0, 8) : Infinity }

// Goal-by-goal race. pHome = p1 / (p1 + p2) from the existing scoreProb().
function raceScore(pHome, rnd = Math.random) {
  const stopAt = clockStop(rnd)
  let h = 0, a = 0, ext = false
  for (;;) {
    if (h + a >= stopAt) break             // whistle checked BEFORE the next goal => max <= 4 by construction
    if (rnd() < pHome) h++; else a++
    if (h >= 4 && a >= 4) ext = true
    if (h === 5 && a === 5) break
    if (!ext && (h >= 5 || a >= 5)) break
    if (ext && (h >= 6 || a >= 6)) break
  }
  return { score: [h, a], clockEnded: h < 5 && a < 5, extended: ext }
}

// Playoff sudden-death overtime: index (0 home, 1 away) of the side that scores the deciding goal.
function overtime(pHome, rnd = Math.random) { return rnd() < pHome ? 0 : 1 }

module.exports = { isLegalFinal, raceScore, overtime, clockStop, CLOCK_RATE, LEGAL_SCORE_TEXT, OVERTIME_SCORE_TEXT }
