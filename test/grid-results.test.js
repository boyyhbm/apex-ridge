import test from 'node:test'
import assert from 'node:assert/strict'
import { updateRoom } from '../src/hub/grid-results.js'

const finish = {
  code: '891D771A',
  start: 10000,
  phase: 'results',
  host: 'a',
  players: [
    { id: 'b', result: 5.2 },
    { id: 'a', result: 5.4 },
    { id: 'c', result: 'DNF' },
  ],
}
test('leaving at the finish transfers hosting without deleting results, even for DNF', () => {
  let room = updateRoom(null, finish)
  for (const id of ['a', 'c']) {
    const players = room.players.filter((v) => v.id !== id)
    room = updateRoom(room, { ...finish, players, host: 'b' })
    assert.deepEqual(room.classification, finish.players)
    assert.equal(room.host, 'b')
    assert.deepEqual(room.players, players)
  }
  const lobby = updateRoom(room, { phase: 'lobby', players: room.players })
  assert.equal(lobby.players.length, 1)
  assert.ok(!('classification' in lobby))
})
test('new starts, different rooms and practice cannot inherit a previous classification', () => {
  const prior = updateRoom(null, finish)
  const players = finish.players.slice(1).reverse()
  for (const changed of [{ start: 20000 }, { code: '8AC267B1' }]) {
    assert.deepEqual(updateRoom(prior, { ...finish, ...changed, players }).classification, players)
  }
  assert.ok(!('classification' in updateRoom(prior, { ...finish, phase: 'live' })))
})
