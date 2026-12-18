// Archived seeders (scripts/archive/*.js) overwrite live data. They must refuse to run
// when data/history.json exists unless LFA_ALLOW_SEED=1, and when allowed the history
// they seed must contain only rule-legal finals.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const os = require('os')
const path = require('path')
const { spawnSync } = require('child_process')
const { isLegalFinal } = require('../rules')

const ROOT = path.join(__dirname, '..')
const SEEDERS = ['generate-history.js', 'schedule.js']
const SENTINEL = '{"sentinel":true}'

// Minimal copy of the repo: exactly what the archived seeders require + read.
function mkRepo({ withHistory }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lfa-seeders-'))
  const files = ['rules.js', 'player-development.js', 'data/league.json', 'data/config.json',
    ...SEEDERS.map(f => 'scripts/archive/' + f)]
  for (const f of files) {
    fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true })
    fs.copyFileSync(path.join(ROOT, f), path.join(dir, f))
  }
  if (withHistory) fs.writeFileSync(path.join(dir, 'data', 'history.json'), SENTINEL)
  return dir
}

function run(dir, script, env) {
  const e = { ...process.env, ...env }
  if (!env.LFA_ALLOW_SEED) delete e.LFA_ALLOW_SEED // never inherit an operator override
  return spawnSync(process.execPath, [path.join('scripts', 'archive', script)],
    { cwd: dir, env: e, encoding: 'utf8' })
}

for (const script of SEEDERS) {
  test(`${script} refuses to run when data/history.json exists (exit 2)`, () => {
    const dir = mkRepo({ withHistory: true })
    try {
      const r = run(dir, script, {})
      assert.equal(r.status, 2, 'stderr: ' + r.stderr)
      assert.ok(r.stderr.includes('Refusing to run: data/history.json exists'), r.stderr)
      assert.ok(r.stderr.includes('Set LFA_ALLOW_SEED=1'), r.stderr)
      assert.equal(fs.readFileSync(path.join(dir, 'data', 'history.json'), 'utf8'), SENTINEL)
      assert.ok(!fs.existsSync(path.join(dir, 'data', 'schedule.json')), 'schedule.json must not be written')
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })
}

test('generate-history.js with LFA_ALLOW_SEED=1 (no history.json) seeds only rule-legal finals', () => {
  const dir = mkRepo({ withHistory: false })
  try {
    const r = run(dir, 'generate-history.js', { LFA_ALLOW_SEED: '1' })
    assert.equal(r.status, 0, 'stderr: ' + r.stderr)
    const h = JSON.parse(fs.readFileSync(path.join(dir, 'data', 'history.json'), 'utf8'))
    const league = [], playoff = []
    for (const s of h.seasons) {
      for (const m of s.matchResults) league.push(m.score)
      if (!s.playoffs) continue
      for (const qf of s.playoffs.quarterFinals) for (const g of qf.games) playoff.push(g.score)
      for (const sf of s.playoffs.semiFinals) playoff.push(sf.score)
      playoff.push(s.playoffs.final.score)
    }
    assert.ok(league.length >= 1000, `only ${league.length} league scores`)
    assert.ok(playoff.length >= 100, `only ${playoff.length} playoff scores`)
    const illegal = [...league, ...playoff].filter(([a, b]) => !isLegalFinal(a, b))
    assert.deepEqual(illegal, [], 'illegal finals found')
    assert.deepEqual(playoff.filter(([a, b]) => a === b), [], 'playoff games must be decisive')
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
