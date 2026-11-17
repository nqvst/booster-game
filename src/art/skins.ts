import type { GoalId, Stats } from '../progress.ts'
import type { Palette } from './theme.ts'
import { GOALS, reached } from '../progress.ts'
import type { TrailKind } from './trail-kinds.ts'
import { COLOR } from './theme.ts'

// What a player's rocket can look like. Every part has a free option and ones a goal unlocks
// (src/progress.ts). Looks are drawn in sprites.ts (body, paint, flame) and trail.ts (trail).
// Cosmetic only: the hull that crashes is the same for every body (sim/rocket.ts HULL).

type Option = { label: string; unlock: GoalId | null }
// SVG path, same width (±8) and bottom (y 9) as the classic hull so pods and legs fit; tip: nose y.
type Body = Option & { path: string; tip: number }
type Paint = Option & { hull: Palette | null } // null: the team's colors
type Flame = Option & { colors: readonly [nozzle: string, mid: string, tip: string] }
type Trail = Option & { kind: TrailKind | 'exhaust' } // exhaust: the plain puffs and embers

export const SKINS = {
  body: {
    classic: { label: 'Classic', unlock: null, tip: -26, path: 'M0 -26 C5 -22 8 -14 8 -6 L8 6 Q8 9 5 9 L-5 9 Q-8 9 -8 6 L-8 -6 C-8 -14 -5 -22 0 -26 Z' },
    needle: { label: 'Needle', unlock: 'capture-5', tip: -36, path: 'M0 -36 C2 -30 8 -18 8 -6 L8 6 Q8 9 5 9 L-5 9 Q-8 9 -8 6 L-8 -6 C-8 -18 -2 -30 0 -36 Z' },
    bulb: { label: 'Bulb', unlock: 'crash-10', tip: -24, path: 'M0 -24 C7 -24 10 -16 10 -8 L8 6 Q8 9 5 9 L-5 9 Q-8 9 -8 6 L-10 -8 C-10 -16 -7 -24 0 -24 Z' },
    capsule: { label: 'Capsule', unlock: 'maps-3', tip: -20, path: 'M0 -20 C6 -20 8 -15 8 -9 L8 6 Q8 9 5 9 L-5 9 Q-8 9 -8 6 L-8 -9 C-8 -15 -6 -20 0 -20 Z' },
    fin: { label: 'Dart', unlock: 'capture-20', tip: -30, path: 'M0 -30 C4 -26 6 -18 6 -10 L8 -2 L8 6 Q8 9 5 9 L-5 9 Q-8 9 -8 6 L-8 -2 L-6 -10 C-6 -18 -4 -26 0 -30 Z' },
    lance: { label: 'Lance', unlock: 'capture-50', tip: -40, path: 'M0 -40 C1 -32 5 -23 7 -14 L8 -6 L8 6 Q8 9 5 9 L-5 9 Q-8 9 -8 6 L-8 -6 L-7 -14 C-5 -23 -1 -32 0 -40 Z' },
    retro: { label: 'Retro', unlock: 'streak-6', tip: -32, path: 'M0 -32 C6 -24 9 -16 7 -8 C6 -3 7 2 9 6 Q9 9 5 9 L-5 9 Q-9 9 -9 6 C-7 2 -6 -3 -7 -8 C-9 -16 -6 -24 0 -32 Z' },
  },
  paint: {
    team: { label: 'Team', unlock: null, hull: null },
    cherry: { label: 'Cherry', unlock: 'capture-1', hull: ['#ff7b76', '#d63a33', '#7a1a16'] },
    mint: { label: 'Mint', unlock: 'fly-1m', hull: ['#d8ffee', '#7fd9b0', '#35805f'] },
    midnight: { label: 'Midnight', unlock: 'match-3', hull: ['#6a7ab8', '#2f3a72', '#141a3a'] },
    bubblegum: { label: 'Bubblegum', unlock: 'crash-10', hull: ['#ffd9ee', '#ff8fc8', '#b34884'] },
    gold: { label: 'Gold', unlock: 'win-1', hull: ['#fff3b0', '#e6b93e', '#8c6716'] },
    jet: { label: 'Jet', unlock: 'win-5', hull: ['#70707a', '#30303a', '#111114'] },
    lime: { label: 'Lime', unlock: 'steal-25', hull: ['#f0ffb0', '#b4e03c', '#5c7a14'] },
    ocean: { label: 'Ocean', unlock: 'pvp-1', hull: ['#b8f4ff', '#2fa8c8', '#12506a'] },
    snow: { label: 'Snow', unlock: 'flawless-1', hull: ['#ffffff', '#e4ecf4', '#94a4b8'] },
    sunset: { label: 'Sunset', unlock: 'match-50', hull: ['#ffd28a', '#ff8a3c', '#a03a1c'] },
    lavender: { label: 'Lavender', unlock: 'maps-10', hull: ['#f0e4ff', '#b89cf0', '#5c4696'] },
    rust: { label: 'Rust', unlock: 'crash-250', hull: ['#d89a6a', '#9c4f2a', '#4a2212'] },
    chrome: { label: 'Chrome', unlock: 'capture-100', hull: ['#ffffff', '#aab4c0', '#4a525e'] },
    void: { label: 'Void', unlock: 'win-50', hull: ['#7a4ac8', '#2c1458', '#0a0418'] },
  },
  flame: {
    classic: { label: 'Classic', unlock: null, colors: COLOR.flame },
    azure: { label: 'Azure', unlock: 'fly-1m', colors: ['rgba(235,250,255,1)', 'rgba(80,170,255,0.9)', 'rgba(30,60,255,0)'] },
    emerald: { label: 'Emerald', unlock: 'capture-1', colors: ['rgba(240,255,240,1)', 'rgba(90,255,150,0.9)', 'rgba(0,160,70,0)'] },
    violet: { label: 'Violet', unlock: 'match-3', colors: ['rgba(250,235,255,1)', 'rgba(190,100,255,0.9)', 'rgba(110,20,220,0)'] },
    pink: { label: 'Pink', unlock: 'crash-50', colors: ['rgba(255,240,250,1)', 'rgba(255,110,190,0.9)', 'rgba(255,30,120,0)'] },
    crimson: { label: 'Crimson', unlock: 'streak-3', colors: ['rgba(255,235,225,1)', 'rgba(255,50,40,0.9)', 'rgba(150,0,20,0)'] },
    gold: { label: 'Gold', unlock: 'win-20', colors: ['rgba(255,255,235,1)', 'rgba(255,215,60,0.9)', 'rgba(255,150,0,0)'] },
    toxic: { label: 'Toxic', unlock: 'maps-6', colors: ['rgba(250,255,220,1)', 'rgba(190,255,40,0.9)', 'rgba(60,200,0,0)'] },
    ice: { label: 'Ice', unlock: 'fly-2h', colors: ['rgba(255,255,255,1)', 'rgba(150,240,255,0.9)', 'rgba(60,200,255,0)'] },
    ghost: { label: 'Ghost', unlock: 'maps-10', colors: ['rgba(235,255,250,0.9)', 'rgba(120,255,220,0.55)', 'rgba(40,160,160,0)'] },
    white: { label: 'Plasma', unlock: 'win-1', colors: ['rgba(255,255,255,1)', 'rgba(200,230,255,0.9)', 'rgba(120,180,255,0)'] },
  },
  trail: {
    exhaust: { label: 'Exhaust', unlock: null, kind: 'exhaust' },
    ash: { label: 'Ash', unlock: 'crash-10', kind: 'ash' },
    glitter: { label: 'Glitter', unlock: 'fly-10m', kind: 'glitter' },
    petals: { label: 'Petals', unlock: 'match-10', kind: 'petals' },
    rainbow: { label: 'Rainbow', unlock: 'win-5', kind: 'rainbow' },
    bubbles: { label: 'Bubbles', unlock: 'fly-30m', kind: 'bubbles' },
    hearts: { label: 'Hearts', unlock: 'steal-25', kind: 'hearts' },
    snow: { label: 'Snow', unlock: 'maps-6', kind: 'snow' },
    confetti: { label: 'Confetti', unlock: 'match-25', kind: 'confetti' },
    smoke: { label: 'Smoke', unlock: 'crash-100', kind: 'smoke' },
    sparks: { label: 'Sparks', unlock: 'pvp-5', kind: 'sparks' },
    stars: { label: 'Stars', unlock: 'flawless-5', kind: 'stars' },
    rings: { label: 'Rainbow rings', unlock: 'record-1', kind: 'rings' }, // only while holding a scoreboard record
  },
} as const satisfies {
  body: Record<string, Body>
  paint: Record<string, Paint>
  flame: Record<string, Flame>
  trail: Record<string, Trail>
}

export type SkinPart = keyof typeof SKINS
export type Skin = { [P in SkinPart]: keyof (typeof SKINS)[P] }
export const SKIN_PARTS = Object.keys(SKINS) as SkinPart[]
export const DEFAULT_SKIN: Readonly<Skin> = Object.freeze({ body: 'classic', paint: 'team', flame: 'classic', trail: 'exhaust' })

// Skins come from storage and from other browsers: an unknown part option becomes the default.
export function cleanSkin(raw: unknown): Skin {
  const skin = { ...DEFAULT_SKIN }
  if (typeof raw !== 'object' || raw === null) return skin
  for (const part of SKIN_PARTS) {
    const value = (raw as Record<string, unknown>)[part]
    if (typeof value === 'string' && Object.hasOwn(SKINS[part], value)) (skin as Record<SkinPart, string>)[part] = value
  }
  return skin
}

// The skin with every part the player hasn't unlocked (or no longer has: a lost record) back to the default.
export function earnedSkin(skin: Skin, stats: Stats): Skin {
  const earned = { ...skin }
  for (const part of SKIN_PARTS) {
    const { unlock } = SKINS[part][skin[part] as keyof (typeof SKINS)[SkinPart]] as Option
    if (unlock && !reached(unlock, stats)) (earned as Record<SkinPart, string>)[part] = DEFAULT_SKIN[part]
  }
  return earned
}

// What a goal unlocks: "Needle body".
export function rewardsOf(goal: GoalId): string[] {
  return SKIN_PARTS.flatMap((part) =>
    Object.values<Option>(SKINS[part]).filter((option) => option.unlock === goal).map((option) => `${option.label} ${part}`),
  )
}

// For the status line when a goal is reached.
export function unlockMessage(goal: GoalId): string {
  return `${GOALS[goal].label}: unlocked ${rewardsOf(goal).join(', ')}. Pick it in the menu.`
}
