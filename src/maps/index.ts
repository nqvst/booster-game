import type { Mode } from './parse.ts'
import { parseMap } from './parse.ts'

// Every src/maps/*.json, keyed by file name. Make and edit them in /editor.html.
const files = import.meta.glob('./*.json', { eager: true, import: 'default' })

export const maps = Object.fromEntries(
  Object.entries(files).map(([path, raw]) => {
    const name = path.slice(2, -'.json'.length)
    return [name, parseMap(raw, name)]
  }),
)

export const DEFAULT_MAP = 'canyon' // the one /art.html shows

const namesFor = (mode: Mode) => Object.keys(maps).filter((n) => maps[n].mode === mode)
const pick = (names: string[]) => names[Math.floor(Math.random() * names.length)]

// The map in the URL if it's made for this mode, else a random one that is.
export function mapFor(wanted: Mode): string {
  const linked = new URLSearchParams(location.search).get('map')
  if (linked && maps[linked]?.mode === wanted) return linked
  const names = namesFor(wanted)
  if (!names.length) throw new Error(`No ${wanted} map in src/maps/. Make one in the editor (mode: ${wanted})`)
  return pick(names)
}

// A random other map of the mode, so a session rotates through them; the same one if it's the only one.
export function anotherMap(mode: Mode, current: string): string {
  const others = namesFor(mode).filter((n) => n !== current)
  return others.length ? pick(others) : current
}

// Dev: a map saved in the editor reloads pages that play maps, not the editor itself.
import.meta.hot?.accept(() => location.reload())
