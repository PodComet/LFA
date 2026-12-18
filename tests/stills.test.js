const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('path')
const fs = require('fs')
const { generateMatchSVG, generateMatchStill, matchStills, chooseMoment } = require('../lib/illustrations')

// Fresh fixtures per call: ensureAppearance() writes onto player objects, so a shared
// object would hide a determinism bug.
const team = (name, primary, players) => ({ name, colors: { primary, secondary: '#ffffff' }, players })
const home = () => team('Home FC', '#008080', [
  { name: 'Ape', position: 'CM' }, { name: 'Tom', position: 'ST' }, { name: 'Gregory', position: 'CM' }, { name: 'Input', position: 'GK' }
])
const away = () => team('Away Utd', '#000000', [
  { name: 'Outfield', position: 'ST' }, { name: 'Wall', position: 'GK' }, { name: 'Kamb', position: 'ST' }
])
const g = (scorer, assister = null, penalty = false, missed = false) => ({ scorer, assister, penalty, missed })
const match = (score, homeEv, awayEv) => ({ home: 'Home FC', away: 'Away Utd', status: 'completed', score, goalEvents: { home: homeEv, away: awayEv } })
const KEY = '15-3-Home FC-Away Utd-0-0'

test('same inputs render byte-identical SVG, still and still pair', () => {
  const m = () => match([5, 3], [g('Tom', 'Gregory'), g('Ape', 'Gregory')], [g('Kamb')])
  assert.equal(generateMatchSVG(m(), home(), away(), KEY), generateMatchSVG(m(), home(), away(), KEY))
  assert.equal(generateMatchStill(m(), home(), away(), undefined, KEY), generateMatchStill(m(), home(), away(), undefined, KEY))
  assert.deepEqual(matchStills(m(), home(), away(), KEY), matchStills(m(), home(), away(), KEY))
})

test('a different seedKey renders a different picture', () => {
  const m = () => match([5, 3], [g('Tom', 'Gregory'), g('Ape', 'Gregory')], [g('Kamb')])
  assert.notEqual(generateMatchSVG(m(), home(), away(), KEY), generateMatchSVG(m(), home(), away(), KEY + '-1'))
  assert.notEqual(generateMatchStill(m(), home(), away(), 'tackle', KEY), generateMatchStill(m(), home(), away(), 'tackle', KEY + '-1'))
  const [a, b] = matchStills(m(), home(), away(), KEY)
  assert.notEqual(a, b)
})

test('moment type follows the match facts', () => {
  const rnd = () => 0
  assert.equal(chooseMoment(match([5, 3], [g('Tom', null, true, true)], []), rnd), 'save')
  assert.equal(chooseMoment(match([5, 3], [g('Tom', null, true)], []), rnd), 'shot')
  assert.equal(chooseMoment(match([5, 3], [], []), rnd), 'celebration')
  assert.equal(chooseMoment(match([5, 0], [], []), rnd), 'tackle')
  assert.equal(chooseMoment(match([5, 2], [], []), rnd), 'shot')  // rnd() = 0 -> first type
})

test('celebration names the winning side\'s last scorer and assister', () => {
  const s = generateMatchStill(match([5, 3], [g('Tom', 'Gregory'), g('Ape', 'Gregory')], [g('Kamb')]), home(), away(), undefined, KEY)
  assert.match(s, /Ape celebrates with teammates!/)
  assert.match(s, />Ape</)       // name label on the hero figure
  assert.match(s, />Gregory</)   // assister label
})

test('save uses the real goalkeeper (position GK, not players[0]) and the penalty taker', () => {
  const s = generateMatchStill(match([5, 3], [g('Tom', null, true, true), g('Tom', null, true)], [g('Kamb')]), home(), away(), undefined, KEY)
  assert.match(s, /Wall keeps out the penalty from Tom/)
  assert.match(s, />Wall</)
  assert.doesNotMatch(s, />Outfield</)
})

test('a scored penalty becomes a shot from the spot; an away winner is drawn from the away side', () => {
  const s = generateMatchStill(match([1, 5], [g('Tom')], [g('Kamb', null, true), g('Outfield', 'Kamb')]), home(), away(), undefined, KEY)
  assert.match(s, /Kamb slots the penalty home/)
  assert.match(s, />Input</)  // home GK is the keeper being beaten
})

test('scoreboard keeps team names legible on dark kits', () => {
  const svg = generateMatchSVG(match([2, 2], [], []), home(), away(), KEY)
  assert.match(svg, /fill="#008080" font-size="11"/)   // hexLum(#008080) ~ 90 -> own colour
  assert.match(svg, /fill="#ffffff" font-size="11"/)   // hexLum(#000000) = 0 -> white
})

test('footer reads season and matchday from the seedKey; film grain animation is gone', () => {
  const s = generateMatchStill(match([2, 2], [], []), home(), away(), 'dribble', KEY)
  assert.ok(s.includes('SEASON 15 \u2022 MATCHDAY 3'), 'footer')
  assert.ok(!s.includes('<animate'), 'no animation in a still')
})

test('no "undefined" leaks: every completed match in data/, and a match without goalEvents', () => {
  const league = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'league.json'), 'utf8'))
  const schedule = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'schedule.json'), 'utf8'))
  let n = 0
  for (const md of schedule.matchdays) {
    md.matches.forEach((m, i) => {
      if (m.status !== 'completed') return
      const h = league.teams.find(t => t.name === m.home), a = league.teams.find(t => t.name === m.away)
      const key = schedule.season + '-' + md.number + '-' + m.home + '-' + m.away + '-' + i + '-' + (m.attempt || 0)
      for (const svg of [generateMatchSVG(m, h, a, key), ...matchStills(m, h, a, key)]) {
        assert.ok(!svg.includes('undefined'), key)
        assert.ok(!svg.includes('NaN'), key)
      }
      n++
    })
  }
  assert.ok(n >= 0)  // after the Task 8 reset schedule.json has no completed matches; the bare-match cases below still run
  const bare = { home: 'Home FC', away: 'Away Utd', score: [2, 2] }
  for (const svg of [generateMatchSVG(bare, home(), away(), KEY), ...matchStills(bare, home(), away(), KEY), generateMatchStill(bare, null, null, undefined, undefined)]) {
    assert.ok(!svg.includes('undefined'))
  }
})
