const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')
const { startServer } = require('./helpers/server')

const read = (dir, f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))
const write = (dir, f, d) => fs.writeFileSync(path.join(dir, f), JSON.stringify(d, null, 2))
const post = (base, url, body) => fetch(base + url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) })

test('start-new-season is refused until awards exist', async () => {
  const srv = await startServer()
  try {
    const schedule = read(srv.dataDir, 'schedule.json')
    delete schedule.awards
    write(srv.dataDir, 'schedule.json', schedule)
    const r = await post(srv.baseUrl, '/api/start-new-season')
    assert.equal(r.status, 400)
    assert.match((await r.json()).error, /Finish the season first/)
    assert.equal(read(srv.dataDir, 'history.json').currentSeason, schedule.season, 'season must not advance')
  } finally { await srv.stop() }
})

test('start-new-season is refused when the next season number already exists', async () => {
  const srv = await startServer()
  try {
    const schedule = read(srv.dataDir, 'schedule.json')
    schedule.awards = {}
    write(srv.dataDir, 'schedule.json', schedule)
    const history = read(srv.dataDir, 'history.json')
    const next = history.currentSeason + 1
    if (!history.seasons.some(s => s.number === next)) history.seasons.push({ number: next, standings: [], matchResults: [], playerSeasonStats: [], coachSeasonStats: [] })
    write(srv.dataDir, 'history.json', history)
    const r = await post(srv.baseUrl, '/api/start-new-season')
    assert.equal(r.status, 400)
    assert.equal((await r.json()).error, 'Season ' + next + ' already exists')
    assert.ok(!fs.existsSync(path.join(srv.dataDir, 'seasons')), 'no archive written on refusal')
  } finally { await srv.stop() }
})

test('develop-season applies once per season and ages players by exactly 1', async () => {
  const srv = await startServer()
  try {
    const before = read(srv.dataDir, 'league.json').teams[0].players[0]
    const schedule=read(srv.dataDir,'schedule.json');schedule.awards={};write(srv.dataDir,'schedule.json',schedule)
    const r1 = await post(srv.baseUrl, '/api/develop-season')
    assert.equal(r1.status, 200)
    const r2 = await post(srv.baseUrl, '/api/develop-season')
    assert.equal(r2.status, 400)
    const season = read(srv.dataDir, 'history.json').currentSeason
    assert.equal((await r2.json()).error, 'Development already applied for season ' + season)
    const after = read(srv.dataDir, 'league.json').teams[0].players[0]
    assert.equal(after.name, before.name)
    assert.equal(after.age, before.age + 1)
    const hist = read(srv.dataDir, 'history.json')
    assert.equal(hist.seasons.find(s => s.number === hist.currentSeason).developed, true)
  } finally { await srv.stop() }
})

test('simulating a match creates coachSeasonStats rows when none exist', async () => {
  const srv = await startServer()
  try {
    const history = read(srv.dataDir, 'history.json')
    const season = history.seasons.find(s => s.number === history.currentSeason)
    season.coachSeasonStats = []
    write(srv.dataDir, 'history.json', history)
    const schedule = read(srv.dataDir, 'schedule.json')
    let mdNum = null, idx = -1
    for (const md of schedule.matchdays) {
      idx = md.matches.findIndex(m => m.status !== 'completed')
      if (idx >= 0) { mdNum = md.number; break }
    }
    assert.ok(mdNum !== null, 'need a pending match')
    const match = schedule.matchdays.find(m => m.number === mdNum).matches[idx]
    const r = await post(srv.baseUrl, '/api/simulate/' + mdNum + '/' + idx)
    assert.equal(r.status, 200)
    const league = read(srv.dataDir, 'league.json')
    const after = read(srv.dataDir, 'history.json').seasons.find(s => s.number === history.currentSeason)
    assert.equal(after.coachSeasonStats.length, 2)
    for (const teamName of [match.home, match.away]) {
      const row = after.coachSeasonStats.find(c => c.team === teamName)
      assert.ok(row, 'row for ' + teamName)
      assert.equal(row.coach, league.teams.find(t => t.name === teamName).coach.name)
      assert.equal(row.played, 1)
      assert.equal(row.won + row.drawn + row.lost, 1)
    }
  } finally { await srv.stop() }
})

test('start-new-season archives the old schedule, advances the season and does not age anyone', async () => {
  const srv = await startServer()
  try {
    const schedule = read(srv.dataDir, 'schedule.json')
    schedule.awards = {}
    write(srv.dataDir, 'schedule.json', schedule)
    const history = read(srv.dataDir, 'history.json')
    const next = history.currentSeason + 1
    history.seasons = history.seasons.filter(s => s.number <= history.currentSeason)
    history.seasons.find(s=>s.number===history.currentSeason).developed=true
    schedule.matchdays.forEach(d=>d.matches.forEach(m=>m.status='completed'))
    schedule.playoffs={champion:'Fixture champion'}
    write(srv.dataDir,'schedule.json',schedule)
    write(srv.dataDir, 'history.json', history)
    const league = read(srv.dataDir, 'league.json')
    for(const team of league.teams){team.players.forEach((p,i)=>p.captain=i===0)}
    write(srv.dataDir,'league.json',league)
    const teams = league.teams.slice(0, 4).map(t => t.name)
    const agesBefore = league.teams.map(t => t.players.map(p => p.age))
    const r = await post(srv.baseUrl, '/api/start-new-season', { teams })
    assert.equal(r.status, 200)
    assert.equal((await r.json()).season, next)
    const archive = read(srv.dataDir, path.join('seasons', schedule.season + '.schedule.json'))
    assert.equal(archive.season, schedule.season)
    assert.equal(archive.matchdays.length, schedule.matchdays.length)
    assert.equal(read(srv.dataDir, 'schedule.json').season, next)
    const hist = read(srv.dataDir, 'history.json')
    assert.equal(hist.currentSeason, next)
    assert.equal(hist.seasons.at(-1).coachSeasonStats.length, 4)
    assert.deepEqual(read(srv.dataDir, 'league.json').teams.map(t => t.players.map(p => p.age)), agesBefore)
  } finally { await srv.stop() }
})
