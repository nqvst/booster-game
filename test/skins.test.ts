import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import type { GameView } from '../src/sim/game.ts'
import { parseMap } from '../src/maps/parse.ts'
import { createGame } from '../src/sim/game.ts'
import { DEFAULT_SKIN, SKINS, SKIN_PARTS, cleanSkin, earnedSkin, rewardsOf } from '../src/art/skins.ts'
import { ALL_GOALS, GOALS, NO_STATS, cleanStats, createProgress, progressText, reached } from '../src/progress.ts'

// Skins from storage or other browsers: known options pass, anything else becomes the default.
assert.deepEqual(cleanSkin(null), DEFAULT_SKIN)
assert.deepEqual(cleanSkin({ body: 'needle', paint: 'nope', flame: 7, trail: 'rainbow' }), { ...DEFAULT_SKIN, body: 'needle', trail: 'rainbow' })
assert.deepEqual(cleanSkin({ body: 'constructor' }), DEFAULT_SKIN, 'prototype keys are not options')
for (const part of SKIN_PARTS) {
  const options = Object.values<{ unlock: string | null }>(SKINS[part])
  assert(options.some((o) => o.unlock === null), `part "${part}" needs a free option`)
  assert(options.some((o) => o.unlock !== null), `part "${part}" needs something to unlock`)
}
for (const goal of ALL_GOALS) assert(rewardsOf(goal).length > 0, `goal "${goal}" should unlock something`)
// A skin part whose goal isn't reached (never was, or a scoreboard record that was lost) falls back to the default.
const flashy = { body: 'needle', paint: 'cherry', flame: 'classic', trail: 'rings' } as const
assert.deepEqual(earnedSkin(flashy, { ...NO_STATS, captures: 5 }), { ...DEFAULT_SKIN, body: 'needle', paint: 'cherry' })
assert.deepEqual(earnedSkin(flashy, { ...NO_STATS, captures: 5, records: 1 }), flashy)
assert.equal(progressText('fly-10m', { ...NO_STATS, thrustSeconds: 200 }), '3/10', 'engine time shows in the label\'s unit')
assert.equal(progressText('capture-5', { ...NO_STATS, captures: 9 }), '5/5')
assert.deepEqual(cleanStats({ captures: 3, wins: -1, deaths: 'x', extra: 1 }), { ...NO_STATS, captures: 3 })

// Progress counts what the screen shows: a capture, a death, a win.
const map = parseMap(JSON.parse(readFileSync(new URL('../src/maps/duel.json', import.meta.url), 'utf8')), 'duel')
const game: GameView = createGame(map, [{ id: 'me', team: 'blue', skin: DEFAULT_SKIN }], 'pvp')
const me = game.rockets[0]
game.time = 5
let saves = 0
const progress = createProgress({ ...NO_STATS }, () => saves++)
const frame = (dt = 1 / 60) => progress.observe(game, 'me', dt)
frame()
game.teams.red.flagCarrier = 'me'
frame()
game.teams.red.flagCarrier = null
game.teams.blue.score = 1
assert.deepEqual(frame().unlocked, ['capture-1'], 'scoring while carrying = a capture, reaching the first goal')
assert.equal(progress.stats.steals, 1, 'picking the flag up counts as a steal')
me.alive = false
frame()
me.alive = true
frame()
assert.equal(progress.stats.deaths, 1)
me.input = { left: true, right: false }
for (let i = 0; i < 60; i++) frame()
assert(Math.abs(progress.stats.thrustSeconds - 1) < 1e-6, `thrust time adds up, got ${progress.stats.thrustSeconds}`)
game.winner = 'blue'
assert.deepEqual(frame(), { unlocked: ['win-1', 'pvp-1'], finished: 'won' }, 'a win is counted once, as a match and a win')
assert.equal(progress.stats.matches, 1)
assert.equal(frame().finished, null)
assert.equal(progress.stats.wins, 1, 'the same winner frame after frame counts once')
assert.equal(progress.stats.flawless, 0, 'went down during the match: not flawless')

// The next match, on the same game object as joiners see it: the clock starts over.
const capture = () => {
  game.teams.red.flagCarrier = 'me'
  frame()
  game.teams.red.flagCarrier = null
  game.teams.blue.score++
  return frame()
}
Object.assign(game, { time: 0, winner: null })
frame()
capture()
capture()
assert.deepEqual(capture().unlocked, ['streak-3'], 'three captures since last going down, across matches')
game.winner = 'blue'
assert.deepEqual(frame().unlocked, ['flawless-1'], 'won without going down')
Object.assign(game, { time: 0, winner: null })
frame()
game.winner = 'red'
assert.equal(frame().finished, 'lost')
assert.deepEqual([progress.stats.matches, progress.stats.wins], [3, 2])

// Stats the scoreboard measures are handed in; a record can be lost again.
assert.deepEqual(progress.note({ records: 1, mapsBeaten: 3 }), ['maps-3', 'record-1'])
assert.deepEqual(progress.note({ records: 0 }), [])
assert(!reached('record-1', progress.stats) && reached('maps-3', progress.stats))
assert(saves >= 3, `stats should be saved when they change, saved ${saves} times`)
assert(reached('capture-1', progress.stats) && !reached('capture-5', progress.stats))
assert(Object.values(GOALS).every((g) => g.target > 0))

console.log('skins ok')
