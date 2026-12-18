#!/usr/bin/env node
// ---------------------------------------------------------------------------
// One-off seeder (Task 12): persist an `appearance` record on every player and
// coach in league.json so a face never re-rolls. Re-runnable: an existing
// record is never touched (ensureAppearance only fills a miss).
//   node scripts/seed-appearance.js            # writes ./data/league.json
//   LFA_DATA_DIR=/x node scripts/seed-appearance.js
// ---------------------------------------------------------------------------
const fs = require('fs')
const path = require('path')
const { ensureAppearance } = require('../lib/faces')

const dataDir = process.env.LFA_DATA_DIR || path.join(__dirname, '..', 'data')
const file = path.join(dataDir, 'league.json')
const league = JSON.parse(fs.readFileSync(file, 'utf8'))

const counts = { players: 0, coaches: 0, hofPlayers: 0, hofCoaches: 0, nonLfaPlayers: 0, created: 0, kept: 0 }
function seed(person, kind, salt, key) {
  const had = !!person.appearance
  ensureAppearance(person, kind, salt)
  counts[key]++
  counts[had ? 'kept' : 'created']++
}

for (const t of league.teams) {
  for (const p of t.players) seed(p, 'player', t.name, 'players')
  if (t.coach) seed(t.coach, 'coach', t.name, 'coaches')
}
const hof = league.hallOfFame || {}
for (const p of hof.players || []) seed(p, 'player', 'hof', 'hofPlayers')
for (const c of hof.coaches || []) seed(c, 'coach', 'hof', 'hofCoaches')
for (const t of league.nonLfaTeams || []) for (const p of t.players || []) seed(p, 'player', t.name, 'nonLfaPlayers')

fs.writeFileSync(file + '.tmp', JSON.stringify(league, null, 2))
fs.renameSync(file + '.tmp', file)
console.log('Seeded appearance in ' + file)
console.log(counts)
