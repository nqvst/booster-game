import type { GameView } from './sim/game.ts'
import { otherTeam } from './sim/game.ts'
import { readStoredJson, writeStored } from './storage.ts'

// Achievements: goals that unlock skins (src/art/skins.ts). Progress is counted from what this browser shows,
// so host and joiners count the same way, and it is kept in this browser only.
// Most stats only grow. streak is a best-ever. mapsBeaten and records are measured by the scoreboard
// (src/scores.ts) and handed in with note(); records can drop again when someone flies faster.

const STATS = [
  'captures', 'wins', 'matches', 'deaths', 'thrustSeconds',
  'steals', // flags picked up
  'flawless', // wins without going down once
  'streak', // most captures in a row without going down
  'pvpWins',
  'mapsBeaten', // different PvE maps won
  'records', // maps where the fastest time on the scoreboard is this player's
] as const
type Stat = (typeof STATS)[number]
export type Stats = Record<Stat, number>

// per: stat units in one unit of the label, so "10 minutes" shows as 3/10 and not 180/600.
type Goal = { label: string; stat: Stat; target: number; per?: number }

export const GOALS = {
  'capture-1': { label: 'Capture a flag', stat: 'captures', target: 1 },
  'capture-5': { label: 'Capture 5 flags', stat: 'captures', target: 5 },
  'capture-20': { label: 'Capture 20 flags', stat: 'captures', target: 20 },
  'capture-50': { label: 'Capture 50 flags', stat: 'captures', target: 50 },
  'capture-100': { label: 'Capture 100 flags', stat: 'captures', target: 100 },
  'steal-25': { label: 'Grab the flag 25 times', stat: 'steals', target: 25 },
  'streak-3': { label: 'Capture 3 flags in a row without going down', stat: 'streak', target: 3 },
  'streak-6': { label: 'Capture 6 flags in a row without going down', stat: 'streak', target: 6 },
  'win-1': { label: 'Win a match', stat: 'wins', target: 1 },
  'win-5': { label: 'Win 5 matches', stat: 'wins', target: 5 },
  'win-20': { label: 'Win 20 matches', stat: 'wins', target: 20 },
  'win-50': { label: 'Win 50 matches', stat: 'wins', target: 50 },
  'flawless-1': { label: 'Win a match without going down', stat: 'flawless', target: 1 },
  'flawless-5': { label: 'Win 5 matches without going down', stat: 'flawless', target: 5 },
  'pvp-1': { label: 'Win a PvP match', stat: 'pvpWins', target: 1 },
  'pvp-5': { label: 'Win 5 PvP matches', stat: 'pvpWins', target: 5 },
  'maps-3': { label: 'Beat 3 different PvE maps', stat: 'mapsBeaten', target: 3 },
  'maps-6': { label: 'Beat 6 different PvE maps', stat: 'mapsBeaten', target: 6 },
  'maps-10': { label: 'Beat 10 different PvE maps', stat: 'mapsBeaten', target: 10 },
  'match-3': { label: 'Finish 3 matches', stat: 'matches', target: 3 },
  'match-10': { label: 'Finish 10 matches', stat: 'matches', target: 10 },
  'match-25': { label: 'Finish 25 matches', stat: 'matches', target: 25 },
  'match-50': { label: 'Finish 50 matches', stat: 'matches', target: 50 },
  'crash-10': { label: 'Go down 10 times', stat: 'deaths', target: 10 },
  'crash-50': { label: 'Go down 50 times', stat: 'deaths', target: 50 },
  'crash-100': { label: 'Go down 100 times', stat: 'deaths', target: 100 },
  'crash-250': { label: 'Go down 250 times', stat: 'deaths', target: 250 },
  'fly-1m': { label: 'Burn the engines for 1 minute', stat: 'thrustSeconds', target: 60, per: 60 },
  'fly-10m': { label: 'Burn the engines for 10 minutes', stat: 'thrustSeconds', target: 600, per: 60 },
  'fly-30m': { label: 'Burn the engines for 30 minutes', stat: 'thrustSeconds', target: 1800, per: 60 },
  'fly-2h': { label: 'Burn the engines for 2 hours', stat: 'thrustSeconds', target: 7200, per: 3600 },
  'record-1': { label: 'Hold the fastest time on a PvE map', stat: 'records', target: 1 },
} as const satisfies Record<string, Goal>

export type GoalId = keyof typeof GOALS

export const ALL_GOALS = Object.keys(GOALS) as GoalId[]
export const NO_STATS: Readonly<Stats> = Object.freeze(Object.fromEntries(STATS.map((stat) => [stat, 0])) as Stats)
const STATS_KEY = 'booster-stats'

export function reached(goal: GoalId, stats: Stats): boolean {
  return stats[GOALS[goal].stat] >= GOALS[goal].target
}

// How far along a goal is, for showing: "3/10".
export function progressText(goal: GoalId, stats: Stats): string {
  const { stat, target, per = 1 }: Goal = GOALS[goal]
  return `${Math.floor(Math.min(stats[stat], target) / per)}/${target / per}`
}

// Saved stats from other sessions: anything but a non-negative number falls back to 0.
export function cleanStats(raw: unknown): Stats {
  const stats = { ...NO_STATS }
  if (typeof raw !== 'object' || raw === null) return stats
  for (const stat of STATS) {
    const value = (raw as Record<string, unknown>)[stat]
    if (typeof value === 'number' && Number.isFinite(value) && value >= 0) stats[stat] = value
  }
  return stats
}

// What one frame showed, to spot what changed since the last one.
type Seen = { game: GameView; time: number; alive: boolean; carrying: boolean; score: number; winner: boolean }
// A match as this player has flown it so far.
type Flight = { streak: number; down: boolean }
// What a frame brought: goals it reached, and how the match ended if it just did.
type Observed = { unlocked: GoalId[]; finished: 'won' | 'lost' | null }

// Progress kept in this browser's storage. ?unlock in the URL: everything unlocked, nothing saved (for testing skins).
export function storedProgress() {
  if (new URLSearchParams(location.search).has('unlock')) {
    const all = Object.fromEntries(STATS.map((stat) => [stat, Infinity])) as Stats
    return createProgress(all, () => {})
  }
  return createProgress(cleanStats(readStoredJson(STATS_KEY)), (stats) => writeStored(STATS_KEY, JSON.stringify(stats)))
}

const whole = (stats: Stats) => STATS.map((stat) => Math.floor(stats[stat])).join()

// onChange fires when a whole number changes (thrust time ticks up every frame).
export function createProgress(stats: Stats, onChange: (stats: Stats) => void) {
  let seen: Seen | null = null
  const flight: Flight = { streak: 0, down: false }

  // Runs change, saves if a whole number moved, returns the goals it reached.
  const tracked = (change: () => void): GoalId[] => {
    const had = new Set(ALL_GOALS.filter((goal) => reached(goal, stats)))
    const was = whole(stats)
    change()
    if (whole(stats) !== was) onChange(stats)
    return ALL_GOALS.filter((goal) => reached(goal, stats) && !had.has(goal))
  }

  return {
    stats,
    // Feed every drawn frame. A new match (another game object, or its clock starting over) starts fresh.
    observe(game: GameView, localId: string, dt: number): Observed {
      const me = game.rockets.find((r) => r.id === localId)
      if (!me) return { unlocked: [], finished: null }
      const now = look(game, me)
      const last = seen?.game === game && seen.time <= now.time ? seen : null
      seen = now
      if (!last) flight.down = false
      const finished = last ? ending(last, now, game.winner === me.team) : null
      const unlocked = tracked(() => {
        if (last) count(stats, flight, { last, now })
        if (finished) countMatch(stats, flight, { won: finished === 'won', pvp: game.mode === 'pvp' })
        if (burning(me)) stats.thrustSeconds += dt
      })
      return { unlocked, finished }
    },
    // Stats measured elsewhere (the scoreboard's): takes their current values.
    note(measured: Partial<Stats>): GoalId[] {
      return tracked(() => Object.assign(stats, measured))
    },
  }
}

type Me = GameView['rockets'][number]
const burning = (me: Me) => me.alive && (me.input.left || me.input.right)

// How the match ended between two frames, if it did.
function ending(last: Seen, now: Seen, iWon: boolean): Observed['finished'] {
  if (last.winner || !now.winner) return null
  return iWon ? 'won' : 'lost'
}

function look(game: GameView, me: Me): Seen {
  return {
    game,
    time: game.time,
    alive: me.alive,
    carrying: game.teams[otherTeam(me.team)].flagCarrier === me.id,
    score: game.teams[me.team].score,
    winner: game.winner !== null,
  }
}

// What happened between two frames of the same match.
function count(stats: Stats, flight: Flight, { last, now }: { last: Seen; now: Seen }): void {
  if (last.alive && !now.alive) {
    stats.deaths++
    Object.assign(flight, { streak: 0, down: true })
  }
  if (!last.carrying && now.carrying) stats.steals++
  if (last.carrying && now.score > last.score) {
    stats.captures++
    flight.streak++
    stats.streak = Math.max(stats.streak, flight.streak)
  }
}

function countMatch(stats: Stats, flight: Flight, { won, pvp }: { won: boolean; pvp: boolean }): void {
  stats.matches++
  if (!won) return
  stats.wins++
  if (pvp) stats.pvpWins++
  if (!flight.down) stats.flawless++
}
