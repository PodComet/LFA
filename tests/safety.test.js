const test = require('node:test')
const assert = require('node:assert')
const fs = require('fs')
const os = require('os')
const path = require('path')
const { startServer } = require('./helpers/server')

test('server safety: bad routes answer instead of crashing', async () => {
  const srv = await startServer()
  try {
    // Unknown matchday -> a clean 400
    let r = await fetch(srv.baseUrl + '/api/simulate/999/0', { method: 'POST' })
    assert.strictEqual(r.status, 400)
    assert.ok((await r.json()).error)

    // Non-numeric ids -> 400 today; must never take the process down
    r = await fetch(srv.baseUrl + '/api/simulate/abc/xyz', { method: 'POST' })
    assert.ok(r.status >= 400 && r.status < 600, 'abc/xyz -> ' + r.status)

    // Valid matchday, non-numeric match index: today this throws inside the
    // handler (match is undefined). The error boundary must turn it into a
    // JSON 4xx/5xx, not an unhandled rejection that exits Node.
    r = await fetch(srv.baseUrl + '/api/simulate/1/xyz', { method: 'POST' })
    assert.ok(r.status >= 400 && r.status < 600, '1/xyz -> ' + r.status)
    assert.ok((await r.json()).error)

    // Malformed percent-encoding in a static path -> 400 (decodeURIComponent throws)
    r = await fetch(srv.baseUrl + '/%E0%A4%A')
    assert.strictEqual(r.status, 400)

    // ...and the server is still alive afterwards
    r = await fetch(srv.baseUrl + '/api/league')
    assert.strictEqual(r.status, 200)
    r = await fetch(srv.baseUrl + '/')
    assert.strictEqual(r.status, 200)
    assert.match(r.headers.get('content-type'), /text\/html/)
  } finally { srv.stop() }
})

test('atomic writeJSON: a route that writes data survives and the file is replaced', async () => {
  const srv = await startServer()
  try {
    const before = JSON.parse(fs.readFileSync(path.join(srv.dataDir, 'preferences.json'), 'utf8'))
    const r = await fetch(srv.baseUrl + '/api/preferences', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ startingSeason: (before.startingSeason || 0) + 1 })
    })
    assert.strictEqual(r.status, 200)
    const after = JSON.parse(fs.readFileSync(path.join(srv.dataDir, 'preferences.json'), 'utf8'))
    assert.strictEqual(after.startingSeason, (before.startingSeason || 0) + 1)
    assert.ok(!fs.existsSync(path.join(srv.dataDir, 'preferences.json.tmp')), 'tmp file must not linger')
  } finally { srv.stop() }
})

test('tmp + renameSync replaces an existing file (Windows/NTFS)', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lfa-atomic-'))
  const file = path.join(dir, 'x.json')
  fs.writeFileSync(file, '{"v":1}')
  fs.writeFileSync(file + '.tmp', '{"v":2}')
  fs.renameSync(file + '.tmp', file)
  assert.strictEqual(fs.readFileSync(file, 'utf8'), '{"v":2}')
  assert.ok(!fs.existsSync(file + '.tmp'))
  fs.rmSync(dir, { recursive: true, force: true })
})
