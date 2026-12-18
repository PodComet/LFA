#!/usr/bin/env node
// One-off reset of seasons 14 and 15 (spec section 6, decision D5). Rosters,
// coaches, skills, HOF status stay; results/stats/awards are zeroed and the
// S14->S15 double aging is rolled back by one year for the 100 players who were
// on a roster in season 14 (scripts/s14-roster.json).
//   node scripts/reset-s14-s15.js            # writes data/*.json + data/.reset-done
//   node scripts/reset-s14-s15.js --dry-run  # writes data/reset-preview/*.json and prints a summary
// Refuses to run (either mode) when data/.reset-done exists: a second rollback
// would take another year off the same players.
const fs = require('fs')
const path = require('path')
const assert = require('assert')

// 100 season-14 players minus Nigtem and Polt, see scripts/s14-roster.json
// (today's Nigtem is a different, younger person; Polt's age was edited by hand).
const EXPECTED_ROLLBACKS = 98

const dataDir = process.env.LFA_DATA_DIR || path.join(__dirname, '..', 'data')
const dryRun = process.argv.includes('--dry-run')
const outDir = dryRun ? path.join(dataDir, 'reset-preview') : dataDir
const marker = path.join(dataDir, '.reset-done')

if (fs.existsSync(marker)) {
  console.error(`refusing: ${marker} exists (already reset on ${fs.readFileSync(marker, 'utf8').split('\n')[0]})`)
  process.exit(1)
}

const raw = {}
function read(name) {
  raw[name] = fs.readFileSync(path.join(dataDir, name + '.json'), 'utf8')
  return JSON.parse(raw[name])
}
function write(name, obj) {
  const nl = raw[name].endsWith('\n') ? '\n' : ''
  fs.writeFileSync(path.join(outDir, name + '.json'), JSON.stringify(obj, null, 2) + nl)
}
const zero = (row, keys) => { for (const k of keys) row[k] = 0 }

// D5: a roster entry matches a person when name AND age === ageS14 + 2 (the
// double-aged value); that person goes to ageS14 + 1. Searched in the teams,
// hallOfFame.players and nonLfaTeams. Name alone is not enough: Birdlin and
// Crown each also name a different, younger player today.
function rollbackAges(league, roster) {
  const people = []
  for (const t of league.teams) for (const p of t.players) people.push({ p, where: t.name })
  for (const p of league.hallOfFame.players) people.push({ p, where: 'hallOfFame' })
  for (const t of league.nonLfaTeams || []) for (const p of t.players) people.push({ p, where: t.name })
  const changed = []
  const unmatched = []
  for (const r of roster.players) {
    const hit = people.find(x => x.p.name === r.name && x.p.age === r.ageS14 + 2)
    if (!hit) { unmatched.push(r.name); continue }
    hit.p.age = r.ageS14 + 1
    changed.push({ name: r.name, where: hit.where, from: r.ageS14 + 2, to: r.ageS14 + 1 })
  }
  return { changed, unmatched }
}

const history = read('history')
const schedule = read('schedule')
const league = read('league')
const roster = JSON.parse(fs.readFileSync(path.join(__dirname, 's14-roster.json'), 'utf8'))

// (1) history
const seasons = history.seasons
const s15 = seasons.find(s => s.number === 15 && s.matchResults.length > 0) || seasons.find(s => s.number === 15) // tolerate already-zeroed data
const dup = seasons.find(s => s.number === 15 && s !== s15)
if (s15.coachSeasonStats.length === 0 && dup) s15.coachSeasonStats = structuredClone(dup.coachSeasonStats)
history.seasons = seasons.filter(s => (s.number === 14 || s.number === 15) && s !== dup)
for (const s of history.seasons) {
  for (const row of s.standings) zero(row, ['played', 'won', 'drawn', 'lost', 'gf', 'ga', 'points'])
  for (const row of s.coachSeasonStats) zero(row, ['played', 'won', 'drawn', 'lost', 'points'])
  s.matchResults = []
  s.playoffs = null
  s.playerSeasonStats = []
  s.awards = null
  s.champion = null
  s.guyKilneTrophy = null
}

// (2) schedule
const matches = schedule.matchdays.flatMap(md => md.matches)
for (const m of matches) {
  Object.assign(m, { status: 'pending', score: null, method: null, playerStats: null, playerGrades: null, goalEvents: null })
  delete m.clockEnded
  delete m.extended
}
delete schedule.playoffs
delete schedule.awards

// (3) league
for (const t of league.teams) if (t.coach) delete t.coach.career
const hof = league.hallOfFame
for (const p of [...hof.players, ...hof.coaches]) {
  if (p.achievements) p.achievements = p.achievements.filter(a => a.season === undefined || a.season < 14)
}

// (3b) D5 age rollback
const { changed, unmatched } = rollbackAges(league, roster)

// (4) asserts
const s14 = history.seasons.find(s => s.number === 14)
assert.deepStrictEqual(history.seasons.map(s => s.number), [14, 15])
assert.strictEqual(history.currentSeason, 15)
for (const s of history.seasons) for (const row of s.standings)
  assert.strictEqual(row.played + row.won + row.drawn + row.lost + row.gf + row.ga + row.points, 0, `standings not zero: ${row.team}`)
assert.strictEqual(matches.length, 45)
assert.strictEqual(matches.filter(m => m.status === 'pending').length, 45)
assert.strictEqual(matches.filter(m => m.status === 'completed').length, 0)
assert.ok(league.teams.every(t => !t.coach || t.coach.career === undefined), 'coach.career survived')
const achievements = [...hof.players, ...hof.coaches].flatMap(p => p.achievements || [])
assert.ok(achievements.every(a => !(a.season >= 14)), 'achievement >= 14 survived')
assert.strictEqual(s15.coachSeasonStats.length, 10)
assert.strictEqual(s14.coachSeasonStats.length, 10)
assert.strictEqual(roster.players.length, 100)
assert.strictEqual(changed.length, EXPECTED_ROLLBACKS, `age rollbacks: ${changed.length}, unmatched: ${unmatched.join(', ')}`)

// (5) write
fs.mkdirSync(outDir, { recursive: true })
write('history', history)
write('schedule', schedule)
write('league', league)

// (6) marker
if (!dryRun) fs.writeFileSync(marker, `${new Date().toISOString()}\nagesRolledBack: ${changed.length}\n`)

console.log(`${dryRun ? 'DRY RUN -> ' + outDir : 'RESET -> ' + dataDir}
  seasons kept: ${history.seasons.map(s => s.number).join(', ')} (currentSeason ${history.currentSeason})
  standings rows zeroed: ${history.seasons.reduce((n, s) => n + s.standings.length, 0)}
  coachSeasonStats rows: S14=${s14.coachSeasonStats.length} S15=${s15.coachSeasonStats.length}
  matches pending: ${matches.filter(m => m.status === 'pending').length}/${matches.length}
  coach.career removed: ${league.teams.filter(t => t.coach).length} teams checked
  HOF achievements kept: ${achievements.length}
  ages rolled back: ${changed.length}/${roster.players.length}
  no match (left as is): ${unmatched.length} (${unmatched.join(', ') || '-'})`)
