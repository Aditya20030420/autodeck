// AutoDeck sync server: a tiny Cloudflare Worker that keeps ONE encrypted blob per pairing code.
// It never sees your tasks: the apps encrypt them with a key made from the code, which never leaves your devices.
//   GET  /v1/<room>   -> { rev, data }            (data is null before the first save)
//   PUT  /v1/<room>   { rev, data } -> { rev }    (rev = the revision you last saw; 409 + current copy if someone saved since)
const MAX = 900 * 1024
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET,PUT,OPTIONS', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400' }
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, 'content-type': 'application/json' } })

export class Room {
  constructor(state) { this.state = state }
  async fetch(req) {
    const rev = (await this.state.storage.get('rev')) || 0
    if (req.method === 'GET') return json({ rev, data: (await this.state.storage.get('data')) ?? null })
    let body
    try { body = await req.json() } catch { return json({ error: 'bad json' }, 400) }
    if (typeof body.data !== 'string' || body.data.length > MAX) return json({ error: 'bad data' }, 400)
    if (body.rev !== rev) return json({ error: 'conflict', rev, data: (await this.state.storage.get('data')) ?? null }, 409)
    await this.state.storage.put({ rev: rev + 1, data: body.data })
    return json({ rev: rev + 1 })
  }
}

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS })
    const m = new URL(req.url).pathname.match(/^\/v1\/([a-f0-9]{32})$/)
    if (!m) return json({ ok: true, service: 'autodeck-sync' })
    if (req.method !== 'GET' && req.method !== 'PUT') return json({ error: 'method' }, 405)
    const res = await env.ROOMS.get(env.ROOMS.idFromName(m[1])).fetch(req)
    return new Response(res.body, { status: res.status, headers: { ...CORS, 'content-type': 'application/json' } })
  },
}
