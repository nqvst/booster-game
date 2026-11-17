import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import type { Entry } from '../worker/scores.ts'
import { parseSubmission, viewBoard, withRun } from '../worker/scores.ts'
import { parseMap } from '../src/maps/parse.ts'
import { createGame } from '../src/sim/game.ts'
import { DEFAULT_SKIN } from '../src/art/skins.ts'
import { createCareer } from '../src/career.ts'

// A won PvE match, from the frame that shows it to the scoreboard and back: the browser's storage is
// a Map here and the Worker is played by its own rules behind a fake fetch.
const server: Record<string, Entry[]> = { canyon: [{ player: 'dex-dex-dex-dex-dex', name: 'Dex', ms: 80000, at: 0 }] }
let down = false
const stored = new Map<string, string>()
Object.assign(globalThis, {
  location: { search: '' },
  localStorage: {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
  },
  fetch: async (url: string, init?: { body?: string }) => {
    if (down) throw new Error('offline')
    const player = new URL(url).searchParams.get('player')
    if (init?.body) {
      const { name, runs } = parseSubmission(JSON.parse(init.body))
      for (const { map, ms } of runs) server[map] = withRun(server[map] ?? [], { player: player ?? '', name, ms, at: 1 })
    }
    const boards = Object.entries(server).map(([map, board]) => [map, viewBoard(board, player)])
    return Response.json({ boards: Object.fromEntries(boards) })
  },
})

const map = parseMap(JSON.parse(readFileSync(new URL('../src/maps/canyon.json', import.meta.url), 'utf8')), 'canyon')
const said: string[] = []
const career = createCareer((text) => said.push(text))
const settle = () => new Promise((resolve) => { setTimeout(resolve, 20) })

// Wins a match at `seconds` on the clock and lets the scoreboard answer.
async function win(seconds: number, ranked = true) {
  const game = createGame(map, [{ id: 'me', team: 'blue', name: 'Jack', skin: DEFAULT_SKIN }], 'pve')
  const playing = { localId: 'me', dt: 1 / 60, map: 'canyon', ranked }
  career.observe(game, playing)
  Object.assign(game, { time: seconds, winner: 'blue', wonAt: seconds })
  career.observe(game, playing)
  await settle()
}

await win(90)
assert.equal(career.scores.bests.canyon, 90000)
assert.equal(career.stats.mapsBeaten, 1)
assert.equal(career.stats.records, 0, 'Dex is faster')
assert.equal(said.at(-1), 'New best on canyon: 1:30.0, #2 on the scoreboard')

await win(95)
assert.equal(said.at(-1), 'canyon in 1:35.0. Your best: 1:30.0')

await win(40, false)
assert.equal(said.at(-1), 'Time not counted: gameplay settings were changed.')
assert.equal(career.scores.bests.canyon, 90000)

await win(70)
assert.equal(career.stats.records, 1)
assert.match(said.at(-1) ?? '', /Hold the fastest time on a PvE map: unlocked Rainbow rings trail/)
assert.deepEqual(server.canyon.map((e) => [e.name, e.ms]), [['Jack', 70000], ['Dex', 80000]])

// Someone flies faster: the record, and what it unlocks, is gone at the next look.
server.canyon = withRun(server.canyon, { player: 'dex-dex-dex-dex-dex', name: 'Dex', ms: 60000, at: 2 })
await career.sync('Jack')
assert.equal(career.stats.records, 0)
assert.match(said.at(-1) ?? '', /record was beaten/)

// Scoreboard down: the time is kept here and goes up when it answers again.
down = true
await win(55)
assert.equal(said.at(-1), 'New best on canyon: 0:55.0')
assert.equal(server.canyon[0].ms, 60000)
down = false
await career.sync('Jack')
assert.deepEqual([server.canyon[0].name, server.canyon[0].ms, career.stats.records], ['Jack', 55000, 1])

assert.deepEqual(JSON.parse(stored.get('booster-bests') ?? ''), { canyon: 55000 }, 'bests are saved')
assert.equal(JSON.parse(stored.get('booster-stats') ?? '').records, 1, 'so is progress')

console.log('career ok')
