import type { GameView } from './sim/game.ts'
import type { GoalId } from './progress.ts'
import type { Scores } from './scores.ts'
import { storedProgress } from './progress.ts'
import { formatTime, storedScores } from './scores.ts'
import { unlockMessage } from './art/skins.ts'

// What the player has earned across matches: achievements (progress.ts) and fastest times (scores.ts),
// and telling them when either moves. The game loop feeds it frames; the menu shows what it holds.

// map: the one being played. ranked: whether its time counts (stock gameplay settings).
type Playing = { localId: string; dt: number; map: string; ranked: boolean }
// say: shows a line to the player.
type Earned = { progress: ReturnType<typeof storedProgress>; scores: Scores; say(text: string): void }

export function createCareer(say: (text: string) => void) {
  const earned: Earned = { progress: storedProgress(), scores: storedScores(), say }
  earned.progress.note({ mapsBeaten: Object.keys(earned.scores.bests).length })
  return {
    stats: earned.progress.stats,
    scores: earned.scores,
    // Brings the scoreboard up to date both ways; without it, carries on with what this browser knows.
    async sync(name: string): Promise<void> {
      if (await reachScoreboard(earned, name)) noteRecords(earned)
    },
    // Feed every drawn frame.
    observe(game: GameView, playing: Playing): void {
      const { unlocked, finished } = earned.progress.observe(game, playing.localId, playing.dt)
      announce(earned, unlocked)
      if (finished !== 'won' || game.mode !== 'pve') return
      const name = game.rockets.find((r) => r.id === playing.localId)?.name ?? ''
      finishRun(earned, { game, playing, name }).catch((err: unknown) => console.error('Recording the run failed', err))
    },
  }
}

export type Career = ReturnType<typeof createCareer>

function announce({ say }: Earned, goals: GoalId[]): void {
  for (const goal of goals) say(unlockMessage(goal))
}

// Returns whether the scoreboard answered.
async function reachScoreboard({ scores }: Earned, name: string): Promise<boolean> {
  try {
    await scores.sync(name)
    return true
  } catch (err) {
    console.warn('Scoreboard unreachable, keeping times in this browser for now', err)
    return false
  }
}

// Records can be lost as well as won: someone else flew faster.
function noteRecords(earned: Earned): void {
  const { progress, scores, say } = earned
  const held = progress.stats.records
  const records = scores.records().length
  if (held > 0 && records === 0) say('Your last scoreboard record was beaten. Win one back to keep what it unlocks.')
  announce(earned, progress.note({ records }))
}

// A won PvE match: is it a new best, and where does that put the player?
async function finishRun(earned: Earned, run: { game: GameView; playing: Playing; name: string }): Promise<void> {
  const { progress, scores, say } = earned
  const { map, ranked } = run.playing
  if (run.game.wonAt === null) return
  if (!ranked) {
    say('Time not counted: gameplay settings were changed.')
    return
  }
  const ms = Math.round(run.game.wonAt * 1000)
  if (!scores.finish({ map, ms })) {
    say(`${map} in ${formatTime(ms)}. Your best: ${formatTime(scores.bests[map])}`)
    return
  }
  say(`New best on ${map}: ${formatTime(ms)}`)
  announce(earned, progress.note({ mapsBeaten: Object.keys(scores.bests).length }))
  if (!(await reachScoreboard(earned, run.name))) return
  const rank = scores.boards?.[map]?.you?.rank
  if (rank) say(`New best on ${map}: ${formatTime(ms)}, #${rank} on the scoreboard`)
  noteRecords(earned) // last, so an unlock isn't hidden behind the rank
}
