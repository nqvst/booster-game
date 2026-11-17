import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { TEAMS, parseMap } from '../src/maps/parse.ts'
import { mirrorMap } from '../src/editor/model.ts'
import { createGame, maxPlayersPerTeam } from '../src/sim/game.ts'
import { TEAM_SIZE } from '../src/lobby.ts'
import { playProblems } from './playable.ts'

const dir = new URL('../src/maps/', import.meta.url)

// Every shipped map parses, and parsing keeps it as is. PvP maps are fair: mirroring changes nothing.
// PvP pads fit a full lobby team, or the last player to join can't spawn.
// Every map can be played: rockets spawn in the open, turrets stand on something and there's a way to the flag.
const sorted = (map: object) => Object.fromEntries(
  Object.entries(map).map(([k, v]) => [k, Array.isArray(v) ? v.map((o) => JSON.stringify(o)).sort() : v]),
)
for (const file of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
  const raw = JSON.parse(readFileSync(new URL(file, dir), 'utf8'))
  assert.deepEqual(parseMap(raw, file), raw, `${file} should parse unchanged`)
  assert.deepEqual(playProblems(parseMap(raw, file)), [], `${file} should be playable`)
  if (raw.mode !== 'pvp') continue
  assert.deepEqual(sorted({ ...raw, ...mirrorMap(raw) }), sorted(raw), `${file}: PvP map should be symmetric (editor: Mirror)`)
  const game = createGame(parseMap(raw, file), [], 'pvp')
  for (const team of TEAMS) assert(maxPlayersPerTeam(game, team) >= TEAM_SIZE, `${file}: ${team} pad should fit ${TEAM_SIZE} players`)
}

const canyon = JSON.parse(readFileSync(new URL('canyon.json', dir), 'utf8'))
const broken = (change: (map: typeof canyon) => void) => {
  const map = structuredClone(canyon)
  change(map)
  return () => parseMap(map, 'test')
}
assert.throws(broken((m) => { m.solids[1].w = -5 }), /solids\[1\]\.w must be positive/)
assert.throws(broken((m) => delete m.bases.red), /bases\.red\.pad must be an object/)
assert.throws(broken((m) => { m.bases.blue.pad.w = 20 }), /bases\.blue\.pad\.w must be at least 40/)
assert.throws(broken((m) => { m.cannons[0].team = 'green' }), /cannons\[0\]\.team/)
assert.throws(broken((m) => { m.solids[1].kind = 'cheese' }), /solids\[1\]\.kind must be one of water,concrete,metal,hazard,panel,glass,planks,hull,stone/)
assert.throws(broken((m) => { m.solids[0].water = true }), /solids\[0\]\.water is no longer a field/)
assert.throws(broken((m) => { m.props = [{ kind: 'tree', x: 0, y: 0 }] }), /props\[0\]\.kind must be one of lamp,starburst/)
assert.equal('extra' in parseMap({ ...canyon, extra: 1 }, 'test'), false, 'unknown fields dropped')
assert.throws(broken((m) => { m.biome = 'mars' }), /biome must be one of desert,jungle,nautic,belt/)
assert.throws(broken((m) => { m.gravity = 0 }), /gravity must be positive/)
assert.throws(broken((m) => { m.cannonRange = -1 }), /cannonRange must be positive/)
assert.throws(broken((m) => { m.solids[1].shape = 'square' }), /solids\[1\]\.shape must be one of round,lumpy/)
assert.throws(broken((m) => { m.solids[1].spin = 'fast' }), /solids\[1\]\.spin/)
assert.throws(broken((m) => { m.mode = 'solo' }), /mode must be one of pve,pvp/)
const flipped = parseMap({ ...canyon, props: [{ kind: 'lamp', x: 1, y: 2, flip: true }, { kind: 'lamp', x: 1, y: 2, flip: 'yes' }] }, 'test').props
assert.deepEqual(flipped, [{ kind: 'lamp', x: 1, y: 2, flip: true }, { kind: 'lamp', x: 1, y: 2 }], 'flip kept only when true')
const hanging = parseMap({ ...canyon, cannons: [{ x: 1, y: 2, team: 'red', hang: true }, { x: 1, y: 2, team: 'red', hang: 1 }] }, 'test').cannons
assert.deepEqual(hanging, [{ x: 1, y: 2, team: 'red', hang: true }, { x: 1, y: 2, team: 'red' }], 'hang kept only when true')

// The playability check does catch broken maps.
const unplayable = (change: (map: typeof canyon) => void) => {
  const map = structuredClone(canyon)
  change(map)
  return playProblems(parseMap(map, 'test')).join('; ')
}
assert.match(unplayable((m) => m.solids.push({ x: 1000, y: 0, w: 100, h: 1400 })), /no route from the blue pad to the red flag/)
assert.match(unplayable((m) => m.solids.push({ x: 100, y: 1100, w: 300, h: 130 })), /blue spawn slot 0 at 160,1222 is inside a solid/)
assert.match(unplayable((m) => { m.cannons[0].y = 900 }), /cannon 0 at 2520,900 floats/)
assert.match(unplayable((m) => m.cannons.push({ x: 715, y: 1020, team: 'red' })), /cannon 1 at 715,1020 can shoot rockets on the blue pad/)
assert.match(unplayable((m) => { m.bases.red.pad.x = 3100 }), /red pad reaches outside the map/)

console.log('maps ok')
