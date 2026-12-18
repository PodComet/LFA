const test = require('node:test')
const assert = require('node:assert/strict')
const F = require('../lib/faces')

test('hashStr is stable (same algorithm the old cards.js used)', () => {
  assert.equal(F.hashStr('Rivaldo'), 1416076427)
  assert.equal(F.hashStr('Rivaldo|'), 948696153)
})

test('mulberry32 is deterministic and in [0,1)', () => {
  const a = F.mulberry32(7), b = F.mulberry32(7)
  const xs = [a(), a(), a()], ys = [b(), b(), b()]
  assert.deepEqual(xs, ys)
  for (const x of xs) assert.ok(x >= 0 && x < 1)
  assert.notDeepEqual(xs, [F.mulberry32(8)(), F.mulberry32(8)(), F.mulberry32(8)()])
})

test('ensureAppearance is idempotent, deterministic per name+salt, salt-sensitive', () => {
  const p1 = { name: 'Rivaldo' }, p2 = { name: 'Rivaldo' }, p3 = { name: 'Rivaldo' }
  const a = F.ensureAppearance(p1, 'player', 'Alpha FC')
  assert.equal(F.ensureAppearance(p1, 'player', 'Alpha FC'), a)          // same object back, never re-rolled
  assert.equal(F.ensureAppearance(p1, 'player', 'Other'), a)             // salt ignored once persisted
  assert.deepEqual(F.ensureAppearance(p2, 'player', 'Alpha FC'), a)      // same name+salt → same record
  assert.notDeepEqual(F.ensureAppearance(p3, 'player', 'Beta FC'), a)    // different salt → different face
  assert.equal(a.seed, F.hashStr('Rivaldo|Alpha FC'))
  assert.deepEqual(Object.keys(a), ['seed', 'skin', 'hair', 'style', 'build', 'beard', 'stubble', 'face', 'heightMod', 'eyeColor', 'number'])
  assert.ok(a.number >= 1 && a.number <= 98)
  assert.ok(F.SKINS.includes(a.skin) && F.HAIR_COLORS.includes(a.hair) && F.HAIR_STYLES.includes(a.style))
  const c = F.ensureAppearance({ name: 'Don' }, 'coach', 'hof')
  assert.deepEqual(Object.keys(c), ['seed', 'skin', 'hair', 'style', 'face', 'eyeColor'])
})

test('renderHead returns clean SVG for every hairstyle, with and without tilt', () => {
  for (const style of F.HAIR_STYLES) {
    const app = Object.assign(F.rollAppearance(F.mulberry32(1), 'player'), { style, beard: style === 'bald', stubble: style === 'buzz' })
    for (const tilt of [0, -20]) {
      const svg = F.renderHead(20, 20, 13, app, tilt)
      assert.equal(typeof svg, 'string')
      assert.ok(svg.includes('<ellipse'), style)
      assert.ok(!/undefined|NaN/.test(svg), style)
      assert.equal(svg.includes('<g transform="rotate('), tilt !== 0)
    }
  }
  // coach record (no build/beard) renders too
  assert.ok(F.renderHead(20, 20, 13, F.rollAppearance(F.mulberry32(2), 'coach'), 0).includes('<ellipse'))
})
