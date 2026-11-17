import type { BoardView, Boards, Run } from '../worker/scores.ts'
import { readStored, readStoredJson, writeStored } from './storage.ts'

// Fastest times: this browser's own best per PvE map, and everyone's on the Worker's scoreboard
// (worker/scores.ts has the wire format). The game runs fine without the Worker: bests are kept here
// and sent up whenever the scoreboard next answers.

// The dev server talks to `npx wrangler dev` in worker/, so test runs never land on the real scoreboard.
// (No env under Node: the tests bring their own scoreboard.)
const SCORES_URL = import.meta.env?.DEV ? 'http://localhost:8787/scores' : 'https://booster-turn.nqvst.workers.dev/scores'
const TIMEOUT_MS = 8000
const BESTS_KEY = 'booster-bests'
const PLAYER_KEY = 'booster-player'

type Bests = Record<string, number> // map name → ms
type Store = { load(): { player: string; bests: Bests }; save(bests: Bests): void }
type Ask = (body: object | null, player: string) => Promise<Boards>

// 83.42 s → "1:23.4"
export function formatTime(ms: number): string {
  const tenths = Math.floor(ms / 100)
  return `${Math.floor(tenths / 600)}:${String(Math.floor(tenths / 10) % 60).padStart(2, '0')}.${tenths % 10}`
}

// Saved bests from other sessions: only positive whole numbers of ms survive.
export function cleanBests(raw: unknown): Bests {
  if (typeof raw !== 'object' || raw === null) return {}
  return Object.fromEntries(Object.entries(raw).filter(([, ms]) => Number.isInteger(ms) && ms > 0))
}

// Kept in this browser. ?unlock in the URL (testing skins): nothing is saved or sent.
export function storedScores() {
  if (new URLSearchParams(location.search).has('unlock')) {
    return createScores({ load: () => ({ player: '', bests: {} }), save: () => {} }, null)
  }
  return createScores({
    load() {
      const player = readStored(PLAYER_KEY) ?? crypto.randomUUID()
      writeStored(PLAYER_KEY, player)
      return { player, bests: cleanBests(readStoredJson(BESTS_KEY)) }
    },
    save: (bests) => writeStored(BESTS_KEY, JSON.stringify(bests)),
  }, askWorker)
}

// GET, or POST when there's a body.
async function askWorker(body: object | null, player: string): Promise<Boards> {
  const res = await fetch(`${SCORES_URL}?player=${encodeURIComponent(player)}`, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
    ...(body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  })
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`)
  const answer: unknown = await res.json()
  if (typeof answer !== 'object' || answer === null || !('boards' in answer)) throw new Error('scoreboard answered without boards')
  return answer as Boards
}

// ask: null = no scoreboard to talk to.
export function createScores(store: Store, ask: Ask | null) {
  const { player, bests } = store.load()
  let boards: Record<string, BoardView> | null = null // null until the scoreboard has answered once

  return {
    bests,
    get boards() {
      return boards
    },
    // Maps where the fastest time on the scoreboard is this player's.
    records(): string[] {
      return Object.keys(boards ?? {}).filter((map) => boards?.[map].top[0]?.you)
    },
    // A finished run. Returns whether it beat this browser's best on the map.
    finish({ map, ms }: Run): boolean {
      if (bests[map] !== undefined && bests[map] <= ms) return false
      bests[map] = ms
      store.save(bests)
      return true
    },
    // Fetches the boards, sending up any best the scoreboard doesn't have yet. Throws when it can't be reached.
    async sync(name: string): Promise<void> {
      if (!ask) return
      const fresh = await ask(null, player)
      const unsent = Object.entries(bests)
        .filter(([map, ms]) => ms < (fresh.boards[map]?.you?.ms ?? Infinity))
        .map(([map, ms]) => ({ map, ms }))
      boards = (unsent.length ? await ask({ player, name, runs: unsent }, player) : fresh).boards
    },
  }
}

export type Scores = ReturnType<typeof createScores>
