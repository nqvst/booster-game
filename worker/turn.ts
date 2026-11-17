// Hands the game short-lived TURN credentials, so the TURN key's secret never reaches the browser:
// { iceServers: [...] }. Routed from index.ts; how it's used is in TURN.md.
//
// env.TURN_KEY_ID: TURN key id (var). env.TURN_KEY_API_TOKEN: its API token (secret).

type Env = { TURN_KEY_ID: string; TURN_KEY_API_TOKEN: string }

const TTL_SECONDS = 24 * 60 * 60 // a host keeps its credentials for the whole session

export async function turnCredentials(env: Env): Promise<Response> {
  const res = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${env.TURN_KEY_ID}/credentials/generate-ice-servers`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.TURN_KEY_API_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ ttl: TTL_SECONDS }),
  })
  if (!res.ok) {
    const detail = await res.text()
    console.error(`Cloudflare TURN credentials failed: ${res.status} ${detail}`)
    return new Response(`TURN credentials failed: ${res.status}`, { status: 502 })
  }
  return new Response(await res.text(), { headers: { 'Content-Type': 'application/json' } })
}
