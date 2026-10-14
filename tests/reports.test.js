const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')
const zlib = require('zlib')
const { startServer } = require('./helpers/server')

let srv
before(async () => {
  srv = await startServer()
  // Matchday 1 is pending after the Task 8 reset: complete its five matches on the temp copy (a 400 'already played' on older data is fine)
  for (let i = 0; i < 5; i++) await fetch(srv.baseUrl + '/api/simulate/1/' + i, { method: 'POST' })
})
after(() => srv.stop())

const post = (url, body) => fetch(srv.baseUrl + url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

test('POST generate-report persists data/reports/<season>/mdNN.json', async () => {
  const res = await post('/api/generate-report/1', { engine: 'local', force: false })
  assert.equal(res.status, 200)
  const json = await res.json()
  assert.equal(json.success, true)
  assert.equal(json.engine, 'local')
  assert.equal(json.season, 15)
  assert.equal(json.matchday, 1)
  assert.ok(json.generatedAt, 'generatedAt stamped')
  assert.ok(json.report.headline, 'report has a headline')
  const file = path.join(srv.dataDir, 'reports', '15', 'md01.json')
  assert.ok(fs.existsSync(file), 'report file written: ' + file)
  assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).generatedAt, json.generatedAt)
})

test('GET /api/report/1 serves the stored report', async () => {
  const stored = JSON.parse(fs.readFileSync(path.join(srv.dataDir, 'reports', '15', 'md01.json'), 'utf8'))
  const res = await fetch(srv.baseUrl + '/api/report/1')
  assert.equal(res.status, 200)
  const json = await res.json()
  assert.equal(json.report.headline, stored.report.headline)
  assert.equal(json.generatedAt, stored.generatedAt)
})

test('GET /api/report/9 (pending matchday, never generated) -> 404', async () => {
  const res = await fetch(srv.baseUrl + '/api/report/9')
  assert.equal(res.status, 404)
  assert.deepEqual(await res.json(), { error: 'No report' })
})

test('POST without force returns the stored report; force regenerates', async () => {
  const first = await (await post('/api/generate-report/1', { engine: 'local' })).json()
  const again = await (await post('/api/generate-report/1', { engine: 'local', force: false })).json()
  assert.equal(again.generatedAt, first.generatedAt, 'no force -> identical generatedAt')
  await new Promise(r => setTimeout(r, 5))  // ISO timestamps have ms resolution
  const forced = await (await post('/api/generate-report/1', { engine: 'local', force: true })).json()
  assert.notEqual(forced.generatedAt, first.generatedAt, 'force -> new generatedAt')
  const onDisk = JSON.parse(fs.readFileSync(path.join(srv.dataDir, 'reports', '15', 'md01.json'), 'utf8'))
  assert.equal(onDisk.generatedAt, forced.generatedAt, 'forced report replaced the file')
})

test('GET /api/league gzips when Accept-Encoding allows', async () => {
  // Node's fetch transparently decodes gzip; use http directly to see the raw bytes.
  const http = require('http')
  const raw = await new Promise((resolve, reject) => {
    http.get(srv.baseUrl + '/api/league', { headers: { 'Accept-Encoding': 'gzip' } }, r => {
      const chunks = []
      r.on('data', c => chunks.push(c))
      r.on('end', () => resolve({ headers: r.headers, body: Buffer.concat(chunks) }))
    }).on('error', reject)
  })
  assert.equal(raw.headers['content-encoding'], 'gzip')
  assert.equal(raw.headers['content-type'], 'application/json')
  const league = JSON.parse(zlib.gunzipSync(raw.body).toString('utf8'))
  assert.equal(league.teams.length, 15)
})

test('GET /api/league without Accept-Encoding is plain JSON', async () => {
  const http = require('http')
  const raw = await new Promise((resolve, reject) => {
    http.get(srv.baseUrl + '/api/league', { headers: { 'Accept-Encoding': 'identity' } }, r => {
      const chunks = []
      r.on('data', c => chunks.push(c))
      r.on('end', () => resolve({ headers: r.headers, body: Buffer.concat(chunks) }))
    }).on('error', reject)
  })
  assert.equal(raw.headers['content-encoding'], undefined)
  assert.equal(JSON.parse(raw.body.toString('utf8')).teams.length, 15)
})
