const test = require('node:test')
const assert = require('node:assert')
const fs = require('fs')
const path = require('path')
const { startServer } = require('./helpers/server')

test('smoke: GET /api/league returns 200 with 15 teams from the temp data dir', async () => {
  const srv = await startServer()
  try {
    const res = await fetch(srv.baseUrl + '/api/league')
    assert.strictEqual(res.status, 200)
    const league = await res.json()
    assert.strictEqual(league.teams.length, 15)
    assert.ok(fs.existsSync(path.join(srv.dataDir, 'league.json')), 'temp data dir has league.json')
  } finally {
    await srv.stop()
  }
  assert.ok(!fs.existsSync(srv.dataDir), 'temp data dir removed on stop()')
})
