const { test } = require('node:test')
const assert = require('node:assert')
const fs = require('fs')
const os = require('os')
const path = require('path')
const { execFileSync, spawnSync } = require('child_process')

const ROOT = path.join(__dirname, '..')
const SCRIPT = path.join(ROOT, 'scripts', 'reset-s14-s15.js')
const ROSTER = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts', 's14-roster.json'), 'utf8'))
const load = (dir, name) => JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'))
// every person the D5 rollback searches: rostered, Hall of Fame, non-LFA
const people = league => [...league.teams.flatMap(t => t.players), ...league.hallOfFame.players, ...(league.nonLfaTeams || []).flatMap(t => t.players)]
const ageSum = league => people(league).reduce((n, p) => n + p.age, 0)

// A temp copy of data/ in the PRE-reset state. Once the reset has landed in the
// repo, data/ carries the marker and the rolled-back ages, so the copy drops the
// marker and re-ages the 98 rolled-back players (name AND age === ageS14 + 1)
// back to ageS14 + 2 - the exact inverse of the script's matching rule.
function freshData() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lfa-reset-'))
  fs.cpSync(path.join(ROOT,'tests/fixtures/pre-reset'),dir,{recursive:true})
  return dir
}

test('reset-s14-s15 zeroes both seasons, rolls back the S15 double aging and leaves rosters intact', { skip: !fs.existsSync(SCRIPT) && 'script deleted after use' }, () => {
  const dir = freshData()
  const before = load(dir, 'league.json')
  const out = execFileSync(process.execPath, [SCRIPT], { env: { ...process.env, LFA_DATA_DIR: dir }, encoding: 'utf8' })
  assert.match(out, /matches pending: 45\/45/)
  assert.match(out, /ages rolled back: 98\/100/)
  assert.match(out, /no match \(left as is\): 2 \(Nigtem, Polt\)/)

  const history = load(dir, 'history.json')
  assert.deepStrictEqual(history.seasons.map(s => s.number), [14, 15])
  assert.strictEqual(history.currentSeason, 15)
  for (const s of history.seasons) {
    assert.strictEqual(s.standings.length, 10)
    for (const r of s.standings) assert.strictEqual(r.played + r.won + r.drawn + r.lost + r.gf + r.ga + r.points, 0)
    assert.strictEqual(s.coachSeasonStats.length, 10)
    for (const r of s.coachSeasonStats) {
      assert.strictEqual(r.played + r.won + r.drawn + r.lost + r.points, 0)
      assert.ok(r.team && typeof r.coach === "string" && r.style && r.rating, "coach lineage kept")
    }
    assert.deepStrictEqual(s.matchResults, [])
    assert.deepStrictEqual(s.playerSeasonStats, [])
    assert.strictEqual(s.playoffs, null)
    assert.strictEqual(s.awards, null)
    assert.strictEqual(s.champion, null)
    assert.strictEqual(s.guyKilneTrophy, null)
  }

  const schedule = load(dir, 'schedule.json')
  assert.strictEqual(schedule.season, 15)
  const matches = schedule.matchdays.flatMap(md => md.matches)
  assert.strictEqual(matches.length, 45)
  for (const m of matches) {
    assert.strictEqual(m.status, 'pending')
    for (const k of ['score', 'method', 'playerStats', 'playerGrades', 'goalEvents']) assert.strictEqual(m[k], null)
    assert.ok(!('clockEnded' in m) && !('extended' in m))
  }
  assert.ok(!('playoffs' in schedule) && !('awards' in schedule))

  const league = load(dir, 'league.json')
  assert.strictEqual(league.teams.length, before.teams.length)
  const strip = ps => ps.map(({ age, ...rest }) => rest)
  league.teams.forEach((t, i) => {
    assert.deepStrictEqual(strip(t.players), strip(before.teams[i].players), `roster changed: ${t.name}`)
    if (t.coach) assert.strictEqual(t.coach.career, undefined)
    const coachSansCareer = {...before.teams[i].coach}; delete coachSansCareer.career
    if (t.coach) assert.deepStrictEqual(t.coach, coachSansCareer, `coach changed (age or otherwise): ${t.name}`)
  })
  const hof = league.hallOfFame
  assert.strictEqual(hof.players.length, before.hallOfFame.players.length)
  assert.strictEqual(hof.coaches.length, before.hallOfFame.coaches.length)
  for (const p of [...hof.players, ...hof.coaches]) for (const a of p.achievements || []) assert.ok(!(a.season >= 14))

  // D5: exactly 98 people lost exactly one year; nobody else moved
  assert.strictEqual(ageSum(before) - ageSum(league), 98)
  const ages = (l, name) => people(l).filter(p => p.name === name).map(p => p.age).sort()
  assert.deepStrictEqual(ages(league, 'Birdlin'), [24, 33], 'the 24-year-old Birdlin stays; the S14 Birdlin (32) goes 34 -> 33')
  assert.deepStrictEqual(ages(league, 'Crown'), [34, 39], 'the 34-year-old Crown stays; the S14 Crown (38) goes 40 -> 39')
  assert.deepStrictEqual(ages(league, 'Nigtem'), ages(before, 'Nigtem'), 'unmatched: today\'s Nigtem is a different person')
  assert.deepStrictEqual(ages(league, 'Polt'), ages(before, 'Polt'), 'unmatched: Polt was edited by hand')
  const threat = ROSTER.players.find(r => r.name === 'Threat')
  assert.deepStrictEqual(ages(league, 'Threat'), [threat.ageS14 + 1])

  assert.match(fs.readFileSync(path.join(dir, '.reset-done'), 'utf8'), /^\d{4}-\d{2}-\d{2}T[^\n]*\nagesRolledBack: 98\n$/)
  fs.rmSync(dir, { recursive: true, force: true })
})

test('reset-s14-s15 refuses a second run (marker gate)', { skip: !fs.existsSync(SCRIPT) && 'script deleted after use' }, () => {
  const dir = freshData()
  execFileSync(process.execPath, [SCRIPT], { env: { ...process.env, LFA_DATA_DIR: dir }, encoding: 'utf8' })
  const once = ['history', 'schedule', 'league'].map(n => fs.readFileSync(path.join(dir, n + '.json'), 'utf8'))
  for (const args of [[SCRIPT], [SCRIPT, '--dry-run']]) {
    const r = spawnSync(process.execPath, args, { env: { ...process.env, LFA_DATA_DIR: dir }, encoding: 'utf8' })
    assert.strictEqual(r.status, 1)
    assert.match(r.stderr, /^refusing: .*\.reset-done exists/)
  }
  const twice = ['history', 'schedule', 'league'].map(n => fs.readFileSync(path.join(dir, n + '.json'), 'utf8'))
  assert.deepStrictEqual(twice, once)
  assert.ok(!fs.existsSync(path.join(dir, 'reset-preview')))
  fs.rmSync(dir, { recursive: true, force: true })
})

test('reset-s14-s15 --dry-run leaves data untouched and writes reset-preview', { skip: !fs.existsSync(SCRIPT) && 'script deleted after use' }, () => {
  const dir = freshData()
  const before = ['history', 'schedule', 'league'].map(n => fs.readFileSync(path.join(dir, n + '.json'), 'utf8'))
  const out = execFileSync(process.execPath, [SCRIPT, '--dry-run'], { env: { ...process.env, LFA_DATA_DIR: dir }, encoding: 'utf8' })
  assert.match(out, /^DRY RUN/)
  assert.match(out, /ages rolled back: 98\/100\n {2}no match \(left as is\): 2 \(Nigtem, Polt\)/)
  const after = ['history', 'schedule', 'league'].map(n => fs.readFileSync(path.join(dir, n + '.json'), 'utf8'))
  assert.deepStrictEqual(after, before)
  assert.ok(!fs.existsSync(path.join(dir, '.reset-done')))
  const preview = load(path.join(dir, 'reset-preview'), 'history.json')
  assert.deepStrictEqual(preview.seasons.map(s => s.number), [14, 15])
  assert.strictEqual(ageSum(load(dir, 'league.json')) - ageSum(load(path.join(dir, 'reset-preview'), 'league.json')), 98)
  fs.rmSync(dir, { recursive: true, force: true })
})
