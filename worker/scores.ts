// Scoreboard rules, no Cloudflare in here so `npm test` can run them: fastest time to win each PvE map.
// One entry per player per map (their best). Times are whatever the game reports: the Worker checks they
// are well-formed, not that they were flown.
//
// Wire format, also read by the game (src/scores.ts):
//   GET  /scores?player=<id>                      → Boards
//   POST /scores { player, name, runs: [{ map, ms }] } → Boards, with the runs counted
// player: a random id the browser made up and keeps to itself; it is never sent back out.

export type Entry = { player: string; name: string; ms: number; at: number } // at: when it was set, epoch ms
export type Run = { map: string; ms: number }
export type Submission = { player: string; name: string; runs: Run[] }
// top: fastest first. you: where the asking player stands, also when below the top.
export type BoardView = { top: { name: string; ms: number; you: boolean }[]; you: { rank: number; ms: number } | null }
export type Boards = { boards: Record<string, BoardView> }

const TOP = 10 // entries shown per map
export const KEPT = 100 // entries stored per map: slower ones fall off
const MAP_NAME = /^[a-z0-9-]{1,40}$/ // same as the editor's file names
const PLAYER_ID = /^[A-Za-z0-9-]{16,64}$/
const NAME_LENGTH = 16
const MIN_MS = 5_000 // nobody steals three flags faster
const MAX_MS = 3_600_000
const MAX_RUNS = 50

export function isPlayerId(value: unknown): value is string {
  return typeof value === 'string' && PLAYER_ID.test(value)
}

// Throws saying what's wrong; the Worker answers 400 with that.
export function parseSubmission(raw: unknown): Submission {
  if (typeof raw !== 'object' || raw === null) throw new Error('body must be a JSON object')
  const { player, name, runs } = raw as Record<string, unknown>
  if (!isPlayerId(player)) throw new Error('player must be 16-64 characters of A-Z, a-z, 0-9, -')
  if (!Array.isArray(runs) || runs.length === 0 || runs.length > MAX_RUNS) throw new Error(`runs must list 1-${MAX_RUNS} runs`)
  return { player, name: cleanName(name), runs: runs.map(parseRun) }
}

function parseRun(raw: unknown, i: number): Run {
  const { map, ms } = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  if (typeof map !== 'string' || !MAP_NAME.test(map)) throw new Error(`runs[${i}].map must be a map name`)
  if (typeof ms !== 'number' || !Number.isInteger(ms) || ms < MIN_MS || ms > MAX_MS) {
    throw new Error(`runs[${i}].ms must be a whole number ${MIN_MS}-${MAX_MS}`)
  }
  return { map, ms }
}

function cleanName(raw: unknown): string {
  const name = typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim().slice(0, NAME_LENGTH) : ''
  return name || 'Pilot'
}

// The board with this run counted: a player's entry keeps their best time and takes their newest name.
// Ties go to whoever was first.
export function withRun(board: Entry[], run: Entry): Entry[] {
  const old = board.find((e) => e.player === run.player)
  const best = old && old.ms <= run.ms ? { ...old, name: run.name } : run
  const others = board.filter((e) => e.player !== run.player)
  return [...others, best].sort((a, b) => a.ms - b.ms || a.at - b.at).slice(0, KEPT)
}

export function viewBoard(board: Entry[], player: string | null): BoardView {
  const rank = board.findIndex((e) => e.player === player)
  return {
    top: board.slice(0, TOP).map((e) => ({ name: e.name, ms: e.ms, you: e.player === player })),
    you: rank < 0 ? null : { rank: rank + 1, ms: board[rank].ms },
  }
}
