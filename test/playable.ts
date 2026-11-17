import type { GameMap, Rect, Team } from '../src/maps/parse.ts'
import type { Game } from '../src/sim/game.ts'
import { TEAMS } from '../src/maps/parse.ts'
import { config } from '../src/config.ts'
import { createGame, flagHome, maxPlayersPerTeam } from '../src/sim/game.ts'
import { BARREL_LENGTH, PIVOT_HEIGHT } from '../src/sim/cannon.ts'
import { solidAt } from '../src/sim/geometry.ts'
import { FOOT_Y, spawnState } from '../src/sim/rocket.ts'

// Can this map be played at all? Not whether it's fun: whether rockets can spawn, turrets stand on something,
// nobody gets shot before taking off, and there is a way to the flag. Returns what's wrong, in words.

type Point = { x: number; y: number }
type Solids = Game['map'] // the map as the game holds it: pads and turret pedestals are solids too

const CLEARANCE = 30 // room a rocket needs around its center to fly somewhere
const CELL = 20 // flood-fill grid
const HOVER = 50 // above a pad's top: where a route starts and ends
const SURFACE_REACH = 6 // how far below (or above, hanging) a turret's foot its surface may be
const RAY_STEP = 4
const RING = Array.from({ length: 12 }, (_, i) => (i / 12) * Math.PI * 2)

export function playProblems(map: GameMap): string[] {
  const game = createGame(map, [], map.mode)
  return [
    ...padProblems(game),
    ...cannonProblems(map),
    ...(map.mode === 'pve' ? ambushProblems(game) : []),
    ...routeProblems(game),
  ]
}

// Pads inside the map, with nothing but air where rockets spawn.
function padProblems(game: Game): string[] {
  const { map } = game
  const problems: string[] = []
  for (const team of TEAMS) {
    const { pad } = map.bases[team]
    if (pad.x < 0 || pad.y < 0 || pad.x + pad.w > map.width || pad.y + pad.h > map.height) {
      problems.push(`${team} pad reaches outside the map`)
    }
    if (!usesPad(game, team)) continue
    spawnSlots(game, team).forEach((spot, slot) => {
      if (!hasRoom(map, spot, FOOT_Y - 1)) problems.push(`${team} spawn slot ${slot} at ${at(spot)} is inside a solid`)
    })
  }
  return problems
}

// In PvE the computer has no rockets: its pad only holds the flag.
const usesPad = (game: Game, team: Team) => game.mode === 'pvp' || team === 'blue'

function spawnSlots(game: Game, team: Team): Point[] {
  const { pad } = game.map.bases[team]
  return Array.from({ length: maxPlayersPerTeam(game, team) }, (_, slot) => spawnState(slot, pad))
}

// A turret stands on a solid (or hangs from one) with its pivot in the open.
function cannonProblems(map: GameMap): string[] {
  const pads: Solids = { ...map, solids: [...map.solids, ...TEAMS.map((team) => map.bases[team].pad)] }
  return map.cannons.flatMap((cannon, i) => {
    const side = cannon.hang ? -1 : 1
    const held = solidAt(pads, cannon.x, cannon.y + side * SURFACE_REACH)
    const pivotFree = !solidAt(pads, cannon.x, cannon.y - side * PIVOT_HEIGHT)
    if (held && !held.spin && held.kind !== 'water' && pivotFree) return []
    return [`cannon ${i} at ${at(cannon)} ${held ? 'is buried or on something it cannot stand on' : 'floats: no solid to hold it'}`]
  })
}

// PvE: no turret can hit a rocket that is still sitting on the players' pad.
function ambushProblems(game: Game): string[] {
  const problems: string[] = []
  game.cannons.forEach((cannon, i) => {
    const pivot = { x: cannon.x, y: cannon.hang ? cannon.y + PIVOT_HEIGHT : cannon.y - PIVOT_HEIGHT }
    const inSight = spawnSlots(game, 'blue').some((spot) => {
      const near = Math.hypot(spot.x - pivot.x, spot.y - pivot.y) <= config.cannon.range
      return near && clearLine(game.map, pivot, spot)
    })
    if (inSight) problems.push(`cannon ${i} at ${at(cannon)} can shoot rockets on the blue pad`)
  })
  return problems
}

// Whether a bullet leaving the barrel gets from the turret's pivot to the target. A spinning solid doesn't
// count as cover: it moves.
function clearLine(map: Solids, from: Point, to: Point): boolean {
  const length = Math.hypot(to.x - from.x, to.y - from.y)
  const reach = length - config.rocket.hitRadius
  for (let d = BARREL_LENGTH; d < reach; d += RAY_STEP) {
    const solid = solidAt(map, from.x + ((to.x - from.x) * d) / length, from.y + ((to.y - from.y) * d) / length)
    if (solid && !solid.spin) return false
  }
  return true
}

// A way to fly from every team's pad to the other team's flag (PvE: from the players' pad to the computer's).
function routeProblems(game: Game): string[] {
  const above = (pad: Rect, x: number) => ({ x, y: pad.y - HOVER })
  return TEAMS.filter((team) => usesPad(game, team)).flatMap((team) => {
    const other = TEAMS.find((t) => t !== team) as Team
    const from = above(game.map.bases[team].pad, spawnSlots(game, team)[0].x)
    const to = above(game.map.bases[other].pad, flagHome(game.map.bases[other]).x)
    return hasRoute(game.map, from, to) ? [] : [`no route from the ${team} pad to the ${other} flag`]
  })
}

function hasRoute(map: Solids, from: Point, to: Point): boolean {
  const cols = Math.ceil(map.width / CELL)
  const cell = (p: Point) => Math.floor(p.y / CELL) * cols + Math.floor(p.x / CELL)
  const center = (index: number) => ({ x: ((index % cols) + 0.5) * CELL, y: (Math.floor(index / cols) + 0.5) * CELL })
  const open = new Map<number, boolean>() // filled as cells are asked about: most never are
  const isOpen = (index: number) => {
    if (!open.has(index)) open.set(index, hasRoom(map, center(index)))
    return open.get(index) === true
  }
  const goal = cell(to)
  const queue = [cell(from)].filter(isOpen)
  const seen = new Set(queue)
  for (let i = 0; i < queue.length; i++) {
    if (queue[i] === goal) return true
    // Left and right can't wrap to another row: a cell past the map's edge has no room, so the fill stops there.
    for (const next of [queue[i] - 1, queue[i] + 1, queue[i] - cols, queue[i] + cols]) {
      if (seen.has(next) || !isOpen(next)) continue
      seen.add(next)
      queue.push(next)
    }
  }
  return false
}

// Whether a rocket centered here is clear of everything, with room to spare. A spinning solid blocks its whole sweep.
function hasRoom(map: Solids, center: Point, below = CLEARANCE): boolean {
  const swept = map.solids.some((s) => {
    const sweep = Math.hypot(s.w, s.h) / 2 + CLEARANCE
    return s.spin && Math.hypot(center.x - s.x - s.w / 2, center.y - s.y - s.h / 2) < sweep
  })
  if (swept || solidAt(map, center.x, center.y)) return false
  return [CLEARANCE, CLEARANCE / 2].every((radius) => RING.every((angle) => {
    const dy = Math.min(Math.sin(angle) * radius, below) // on a pad the feet stand on it: only look down as far as them
    return !solidAt(map, center.x + Math.cos(angle) * radius, center.y + dy)
  }))
}

const at = (p: Point) => `${Math.round(p.x)},${Math.round(p.y)}`
