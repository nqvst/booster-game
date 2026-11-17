import { turnCredentials } from './turn.ts'

// Cloudflare Worker behind the game: the only server it has. Deploy steps are in wrangler.toml.
//   GET /                → TURN relay credentials (turn.ts, TURN.md)
//   GET, POST /scores    → the scoreboard (scores.ts, kept in the Scoreboard Durable Object)
// Only the game's own pages may ask: env.ALLOWED_ORIGINS, comma-separated (var).

export { Scoreboard } from './scoreboard.ts'

type Stub = { fetch(request: Request): Promise<Response> }
type Env = {
  ALLOWED_ORIGINS: string
  TURN_KEY_ID: string
  TURN_KEY_API_TOKEN: string
  SCOREBOARD: { idFromName(name: string): unknown; get(id: unknown): Stub }
}

const ROUTES: Record<string, { methods: string[]; handle(request: Request, env: Env): Promise<Response> }> = {
  '/': { methods: ['GET'], handle: (_request, env) => turnCredentials(env) },
  // One scoreboard for everyone.
  '/scores': { methods: ['GET', 'POST'], handle: (request, env) => env.SCOREBOARD.get(env.SCOREBOARD.idFromName('global')).fetch(request) },
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = request.headers.get('Origin')
    if (!origin || !env.ALLOWED_ORIGINS.split(',').map((o) => o.trim()).includes(origin)) {
      return new Response(`Origin ${origin} not allowed`, { status: 403 })
    }
    const cors = { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' }
    const route = ROUTES[new URL(request.url).pathname]
    if (!route) return new Response('Not found', { status: 404, headers: cors })
    if (request.method === 'OPTIONS') {
      const allow = { 'Access-Control-Allow-Methods': route.methods.join(', '), 'Access-Control-Allow-Headers': 'Content-Type' }
      return new Response(null, { headers: { ...cors, ...allow } })
    }
    if (!route.methods.includes(request.method)) return new Response(`${request.method} not allowed`, { status: 405, headers: cors })

    const res = await route.handle(request, env)
    const headers = new Headers(res.headers)
    for (const [name, value] of Object.entries({ ...cors, 'Cache-Control': 'no-store' })) headers.set(name, value)
    return new Response(res.body, { status: res.status, headers })
  },
}
