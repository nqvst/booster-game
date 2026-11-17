import type { Scores } from './scores.ts'
import { formatTime } from './scores.ts'
import { maps } from './maps/index.ts'
import { find } from './dom.ts'

// Scoreboard dialog, opened from the menu: the fastest times to win each PvE map, and the player's own.

// refresh: brings scores up to date with the Worker; resolves either way.
export function openScoreboard(dialog: HTMLDialogElement, scores: Scores, refresh: () => Promise<void>): void {
  const select = find<HTMLSelectElement>(dialog, '.scores-map')
  const names = Object.keys(maps).filter((name) => maps[name].mode === 'pve')
  const render = () => {
    const picked = names.includes(select.value) ? select.value : names[0]
    const crowned = new Set(scores.records())
    select.replaceChildren(...names.map((name) => new Option(crowned.has(name) ? `${name} 👑` : name, name, false, name === picked)))
    showBoard(dialog, scores, picked)
  }
  select.onchange = render
  render()
  dialog.showModal()
  refresh().then(render, (err: unknown) => console.error('Refreshing the scoreboard failed', err))
}

function showBoard(dialog: HTMLDialogElement, scores: Scores, map: string): void {
  const board = scores.boards?.[map]
  find(dialog, '.scores-list').replaceChildren(...(board?.top ?? []).map((entry) => {
    const row = document.createElement('li')
    row.classList.toggle('you', entry.you)
    row.appendChild(document.createElement('span')).textContent = entry.name
    row.appendChild(document.createElement('em')).textContent = formatTime(entry.ms)
    return row
  }))
  find(dialog, '.scores-note').textContent = boardNote(scores, map)
}

function boardNote(scores: Scores, map: string): string {
  const best = scores.bests[map]
  const mine = best === undefined ? 'You haven\'t won this map yet.' : `Your best: ${formatTime(best)}`
  if (!scores.boards) return `${mine} Scoreboard not reached: times are kept in this browser and sent when it answers.`
  const board = scores.boards[map]
  if (!board?.top.length) return `${mine} Nobody is on this board yet.`
  return board.you ? `${mine} · #${board.you.rank}` : mine
}
