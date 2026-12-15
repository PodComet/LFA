const test = require('node:test')
const assert = require('node:assert/strict')
const { prepareTeam, FORMATION } = require('../simulate')

const player = (name, position) => ({
  name, position, rating: '70', age: 25, height: 180, fitness: 100, injured: false,
  currentPOS: [200, 0],
  skill: { passing: '70', shooting: '70', tackling: '70', saving: '70', agility: '70', strength: '70', penalty_taking: '70', jumping: '70' }
})

// GK deliberately NOT first in the roster (O Torn / Puzi Rell shape in data/league.json)
const fixture = {
  name: 'Fixture FC', rating: 70, coach: { name: 'C', rating: '75', style: 'balanced' },
  players: [
    player('Alpha', 'CB'), player('Bravo', 'CM'), player('Charlie', 'CM'), player('Delta', 'GK'),
    player('Echo', 'ST'), player('Foxtrot', 'ST'), player('Golf', 'CB'), player('Hotel', 'CM')
  ]
}

test('prepareTeam puts the GK first at [200,0] and gives the 6 starters distinct formation slots', () => {
  const { engineTeam, substitutes } = prepareTeam(fixture)
  const starters = engineTeam.players
  assert.equal(starters.length, 6)
  assert.equal(starters[0].name, 'Delta')
  assert.equal(starters[0].position, 'GK')
  assert.deepEqual(starters[0].currentPOS, [200, 0])
  assert.deepEqual(starters.map(p => p.currentPOS), FORMATION)
  assert.equal(new Set(starters.map(p => p.currentPOS.join(','))).size, 6)
  // roster order preserved around the GK; leftovers become subs in order
  assert.deepEqual(starters.map(p => p.name), ['Delta', 'Alpha', 'Bravo', 'Charlie', 'Echo', 'Foxtrot'])
  assert.deepEqual(substitutes.map(p => p.name), ['Golf', 'Hotel'])
  assert.deepEqual(substitutes[0].currentPOS, [200, 0], 'subs keep their own currentPOS (they inherit a slot on entry)')
  // input not mutated
  assert.equal(fixture.players[0].name, 'Alpha')
  assert.deepEqual(fixture.players[3].currentPOS, [200, 0])
})

test('prepareTeam on every real roster with >= 6 players: GK first when the roster has one', () => {
  const league = require('./fixtures/runtime/league.json')
  for (const team of league.teams.filter(t => t.players.length >= 6)) {
    const { engineTeam, substitutes } = prepareTeam(team)
    assert.equal(engineTeam.players.length, 6, team.name)
    assert.deepEqual(engineTeam.players.map(p => p.currentPOS), FORMATION, team.name)
    if (team.players.some(p => p.position === 'GK')) assert.equal(engineTeam.players[0].position, 'GK', team.name)
    assert.equal(substitutes.length, Math.min(team.players.length, 10) - 6, team.name)
  }
})
