import type { Stats } from './progress.ts'
import { ALL_GOALS, GOALS, progressText, reached } from './progress.ts'
import { rewardsOf } from './art/skins.ts'
import { find } from './dom.ts'

// Achievements dialog, opened from the menu: every goal, how far along it is and what it unlocks.

export function achievementCount(stats: Stats): string {
  return `${ALL_GOALS.filter((goal) => reached(goal, stats)).length}/${ALL_GOALS.length}`
}

export function openAchievements(dialog: HTMLDialogElement, stats: Stats): void {
  find(dialog, '.goal-count').textContent = `${achievementCount(stats)} done`
  find(dialog, '.goal-list').replaceChildren(...ALL_GOALS.map((goal) => {
    const done = reached(goal, stats)
    const row = document.createElement('li')
    row.classList.toggle('done', done)
    row.appendChild(document.createElement('strong')).textContent = GOALS[goal].label
    row.appendChild(document.createElement('span')).textContent = rewardsOf(goal).join(', ')
    row.appendChild(document.createElement('em')).textContent = done ? '✓' : progressText(goal, stats)
    return row
  }))
  dialog.showModal()
  dialog.scrollTop = 0 // opening focuses Done, at the bottom of a long list
}
