const test = require('node:test')
const assert = require('node:assert')
const fs = require('fs')
const os = require('os')
const path = require('path')
const { execFileSync } = require('child_process')

const ROOT = path.join(__dirname, '..')

test('build-site.js against a zeroed season: seasonPlayed semantics + Not started label', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lfa-uiloops-'))
  try {
    const dataDir = path.join(tmp, 'data')
    const siteDir = path.join(tmp, 'site')
    fs.cpSync(path.join(ROOT, 'tests', 'fixtures', 'runtime'), dataDir, { recursive: true })

    // Reset-like data: zero season 14 in place (membership kept, nothing played)
    const hist = JSON.parse(fs.readFileSync(path.join(dataDir, 'history.json'), 'utf8'))
    const s14 = hist.seasons.find(s => s.number === 14)
    s14.matchResults = []; s14.champion = null; s14.playoffs = null; s14.awards = null
    for (const r of s14.standings) for (const k of ['played', 'won', 'drawn', 'lost', 'gf', 'ga', 'points']) r[k] = 0
    fs.writeFileSync(path.join(dataDir, 'history.json'), JSON.stringify(hist))

    execFileSync(process.execPath, ['build-site.js'], { cwd: ROOT, env: { ...process.env, LFA_DATA_DIR: dataDir, LFA_SITE_DIR: siteDir } })
    const html = fs.readFileSync(path.join(siteDir, 'index.html'), 'utf8')

    const m = html.match(/function seasonPlayed\(s\) \{[^\n]*\}/)
    assert.ok(m, 'seasonPlayed source is in the built HTML')
    const seasonPlayed = new Function(m[0] + '; return seasonPlayed')()
    assert.strictEqual(seasonPlayed(null), false)
    assert.strictEqual(seasonPlayed(s14), false, 'zeroed season is not played')
    assert.strictEqual(seasonPlayed({ matchResults: [{}] }), true, 'a result counts')
    assert.strictEqual(seasonPlayed({ matchResults: [], standings: [{ played: 0 }, { played: 3 }] }), true, 'a played standings row counts')
    assert.strictEqual(seasonPlayed({ standings: [] }), false)

    assert.ok(html.includes('Not started'), 'built HTML carries the Not started label')
    assert.ok(html.includes('"champion":null'), 'built HTML embeds the zeroed season')
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})
