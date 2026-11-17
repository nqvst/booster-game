import assert from 'node:assert/strict'
import type { Boards, Entry } from '../worker/scores.ts'
import { KEPT, parseSubmission, viewBoard, withRun } from '../worker/scores.ts'
import { cleanBests, createScores, formatTime } from '../src/scores.ts'

const ME = 'me-me-me-me-me-me'
const DEX = 'dex-dex-dex-dex-dex'

// The Worker's side: what counts as a submission.
const good = { player: ME, name: '  Jack   the\tPilot with a long name ', runs: [{ map: 'belt', ms: 90000 }] }
assert.deepEqual(parseSubmission(good), { player: ME, name: 'Jack the Pilot w', runs: [{ map: 'belt', ms: 90000 }] })
assert.equal(parseSubmission({ ...good, name: 7 }).name, 'Pilot')
assert.throws(() => parseSubmission(null), /JSON object/)
assert.throws(() => parseSubmission({ ...good, player: 'short' }), /player must be/)
assert.throws(() => parseSubmission({ ...good, runs: [] }), /runs must list/)
assert.throws(() => parseSubmission({ ...good, runs: [{ map: '../etc', ms: 90000 }] }), /runs\[0\]\.map/)
assert.throws(() => parseSubmission({ ...good, runs: [{ map: 'belt', ms: 1200 }] }), /runs\[0\]\.ms/)
assert.throws(() => parseSubmission({ ...good, runs: [{ map: 'belt', ms: 90000.5 }] }), /runs\[0\]\.ms/)

// A board keeps each player's best, fastest first, ties to whoever was first.
const entry = (player: string, ms: number, at = 0): Entry => ({ player, name: player.slice(0, 3), ms, at })
let board = withRun([], entry(ME, 90000, 1))
board = withRun(board, entry(DEX, 80000, 2))
board = withRun(board, { ...entry(ME, 95000, 3), name: 'Renamed' })
assert.deepEqual(board.map((e) => [e.name, e.ms]), [['dex', 80000], ['Renamed', 90000]], 'a slower run keeps the best time, takes the new name')
board = withRun(board, entry(ME, 80000, 4))
assert.deepEqual(board.map((e) => e.player), [DEX, ME], 'a tie goes to the earlier run')
board = withRun(board, entry(ME, 70000, 5))
assert.deepEqual(viewBoard(board, ME), {
  top: [{ name: 'me-', ms: 70000, you: true }, { name: 'dex', ms: 80000, you: false }],
  you: { rank: 1, ms: 70000 },
})
assert.equal(viewBoard(board, null).you, null)
let crowded: Entry[] = []
for (let i = 0; i < KEPT + 5; i++) crowded = withRun(crowded, entry(`player-number-${1000 + i}`, 60000 + i))
assert.equal(crowded.length, KEPT, 'the slowest fall off a full board')
assert.deepEqual(viewBoard(crowded, 'player-number-1050').you, { rank: 51, ms: 60050 }, 'ranked below the shown top too')
assert.equal(viewBoard(crowded, 'player-number-1050').top.length, 10)

// The game's side: bests kept in the browser, sent up when the scoreboard lacks them.
assert.equal(formatTime(83420), '1:23.4')
assert.equal(formatTime(5000), '0:05.0')
assert.equal(formatTime(600000), '10:00.0')
assert.deepEqual(cleanBests({ belt: 90000, canyon: -1, chill: 'fast', wreck: 1.5 }), { belt: 90000 })
assert.deepEqual(cleanBests('nope'), {})

const server: Record<string, Entry[]> = { belt: [entry(DEX, 80000)] }
const asked: (object | null)[] = []
const ask = (body: object | null, player: string): Promise<Boards> => {
  asked.push(body)
  if (body) {
    const { name, runs } = parseSubmission(body)
    for (const { map, ms } of runs) server[map] = withRun(server[map] ?? [], { player, name, ms, at: asked.length })
  }
  const boards = Object.entries(server).map(([map, entries]) => [map, viewBoard(entries, player)])
  return Promise.resolve({ boards: Object.fromEntries(boards) })
}
let saved = {}
const store = {
  load: () => ({ player: ME, bests: { canyon: 61000 } }),
  save: (bests: object) => { saved = { ...bests } },
}
const scores = createScores(store, ask)
const myRank = (map: string) => scores.boards?.[map]?.you
assert.equal(myRank('belt'), undefined, 'nothing known before the first sync')
assert.deepEqual(scores.records(), [])
assert.equal(scores.finish({ map: 'belt', ms: 90000 }), true, 'first win on a map is a best')
assert.equal(scores.finish({ map: 'belt', ms: 91000 }), false)
assert.deepEqual(saved, { canyon: 61000, belt: 90000 })
await scores.sync('Jack')
assert.deepEqual(asked[1], { player: ME, name: 'Jack', runs: [{ map: 'canyon', ms: 61000 }, { map: 'belt', ms: 90000 }] }, 'unsent bests go up')
assert.deepEqual(scores.records(), ['canyon'], 'fastest on canyon, behind Dex on belt')
assert.deepEqual(myRank('belt'), { rank: 2, ms: 90000 })
await scores.sync('Jack')
assert.equal(asked.length, 3, 'nothing new to send: one read')
scores.finish({ map: 'belt', ms: 75000 })
await scores.sync('Jack')
assert.deepEqual(scores.records().sort(), ['belt', 'canyon'])
server.belt = withRun(server.belt, entry(DEX, 70000))
await scores.sync('Jack')
assert.deepEqual(scores.records(), ['canyon'], 'a record can be taken back')

// No scoreboard (testing skins with ?unlock): nothing to sync, bests still work.
const offline = createScores({ load: () => ({ player: '', bests: {} }), save: () => {} }, null)
await offline.sync('Jack')
assert.equal(offline.boards, null)

console.log('scores ok')
