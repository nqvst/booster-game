import type { Boards, Entry } from './scores.ts'
import { isPlayerId, parseSubmission, viewBoard, withRun } from './scores.ts'

// The one place scores live: a Durable Object, so two players finishing the same co-op run a moment apart
// are counted one after the other instead of overwriting each other. Storage: map name → its entries.
// The Worker (index.ts) has already checked the origin; this answers GET and POST /scores (see scores.ts).

const MAX_MAPS = 200 // boards kept: a made-up map name can't grow storage forever

// The slice of Cloudflare's Durable Object storage used here.
type Storage = {
  get<T>(key: string): Promise<T | undefined>
  put(key: string, value: unknown): Promise<void>
  list<T>(): Promise<Map<string, T>>
}

export class Scoreboard {
  storage: Storage

  constructor(state: { storage: Storage }) {
    this.storage = state.storage
  }

  async fetch(request: Request): Promise<Response> {
    if (request.method === 'GET') {
      const player = new URL(request.url).searchParams.get('player')
      return Response.json(await this.boards(isPlayerId(player) ? player : null))
    }
    let submission
    try {
      submission = parseSubmission(await request.json())
    } catch (err) {
      return new Response(err instanceof Error ? err.message : String(err), { status: 400 })
    }
    const at = Date.now()
    const known = await this.storage.list<Entry[]>()
    for (const { map, ms } of submission.runs) {
      if (!known.has(map) && known.size >= MAX_MAPS) continue
      const board = withRun(known.get(map) ?? [], { player: submission.player, name: submission.name, ms, at })
      known.set(map, board)
      await this.storage.put(map, board)
    }
    return Response.json(await this.boards(submission.player))
  }

  async boards(player: string | null): Promise<Boards> {
    const stored = await this.storage.list<Entry[]>()
    return { boards: Object.fromEntries([...stored].map(([map, board]) => [map, viewBoard(board, player)])) }
  }
}
