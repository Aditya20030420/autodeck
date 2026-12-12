// Sync between devices with a pairing code and NO account.
// The code makes two things: a "room" name (where the server keeps one blob) and an AES key (which scrambles the blob on this device).
// The server only ever holds scrambled data it cannot read. Merging is done by the app (newer change per task wins).

// Where the sync server lives (see sync-server/). Empty = not set up yet, and the Sync tab says so.
export const SYNC_URL = 'https://autodeck-sync.autodeck-app.workers.dev'

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'  // no 0/O/1/I, so a code read aloud or typed is hard to get wrong
const enc = new TextEncoder(), dec = new TextDecoder()

/** A new random code: 20 letters/digits (100 bits), shown as XXXXX-XXXXX-XXXXX-XXXXX. */
export function newCode() {
  const b = crypto.getRandomValues(new Uint8Array(20))
  const s = Array.from(b, (x) => ALPHABET[x % 32]).join('')
  return s.match(/.{5}/g).join('-')
}
/** What was typed, cleaned up to a code; null when it isn't one. */
export function cleanCode(text) {
  const s = String(text || '').toUpperCase().replace(/[^A-Z0-9]/g, '')
  if (s.length !== 20 || [...s].some((c) => !ALPHABET.includes(c))) return null
  return s.match(/.{5}/g).join('-')
}

const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s) }
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
const hex = (u8) => Array.from(u8, (x) => x.toString(16).padStart(2, '0')).join('')

/** From the code: { room, key }. One slow derivation (about 0.1 s), whose halves can't be turned into each other. */
export async function deriveKeys(code) {
  const base = await crypto.subtle.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveBits'])
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: enc.encode('autodeck-sync-v1'), iterations: 100000, hash: 'SHA-256' }, base, 384))
  const key = await crypto.subtle.importKey('raw', bits.slice(16), 'AES-GCM', false, ['encrypt', 'decrypt'])
  return { room: hex(bits.slice(0, 16)), key }
}

export async function encryptJSON(key, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(obj))))
  const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12)
  return b64(out)
}
export async function decryptJSON(key, data) {
  const u = unb64(data)
  return JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.slice(0, 12) }, key, u.slice(12))))
}

/** The same content always gives the same text, whatever the order, so "nothing changed" can be told apart from "changed". */
export const canonical = (p) => JSON.stringify({
  tasks: [...(p.tasks || [])].sort((a, b) => (a.id < b.id ? -1 : 1)),
  archive: [...(p.archive || [])].sort((a, b) => (a.id < b.id ? -1 : 1)),
  purged: [...new Set(p.purged || [])].sort(),
})

/** The ids a copy holds (tasks and archive): what the server already has, so those tasks keep syncing both ways. */
export const idsOf = (d) => new Set([...(d?.tasks || []), ...(d?.archive || [])].map((x) => x.id))

/**
 * Which tasks this device sends. `c` = { mode: 'all' | 'chosen' | 'cats', cats: [category names], ov: { id: true | false } }, a choice made on THIS device only.
 * A task's own switch (ov) wins; else a task the server already has keeps syncing; else the mode decides (everything / nothing / its category).
 */
export function isShared(x, known, c) {
  const o = c?.ov?.[x.id]
  if (typeof o === 'boolean') return o
  if (known?.has(x.id)) return true
  return c?.mode === 'chosen' ? false : c?.mode === 'cats' ? (c.cats || []).includes(x.category) : true
}
/** `d` ({tasks, archive, purged}) with the tasks that stay on this device taken out. Returns `d` itself when everything is shared. */
export function shareView(d, known, c) {
  if (!c || (c.mode !== 'chosen' && c.mode !== 'cats' && !Object.values(c.ov || {}).includes(false))) return d
  return { ...d, tasks: (d.tasks || []).filter((x) => isShared(x, known, c)), archive: (d.archive || []).filter((x) => isShared(x, known, c)) }
}

/**
 * The engine. `getLocal()` returns {tasks, archive, purged}; `applyRemote(remote)` merges a remote copy into the app and returns the merged
 * {tasks, archive, purged}; `onStatus({status, at, error})` reports 'syncing' | 'ok' | 'error'. Call `changed()` after local edits.
 */
export function createSyncEngine({ url, code, getLocal, applyRemote, onStatus, fetchFn = (...a) => fetch(...a), WS = typeof WebSocket !== 'undefined' ? WebSocket : null, view = (d) => d, pollMs = 60000, debounceMs = 700 }) {
  let keys = null, rev = 0, last = '', stopped = false, running = false, again = false, timer = null, poll = null
  let sock = null, beat = null, retry = null, wait = 1000, keysP = null, known = new Set()  // known: ids the server holds, so `view` can keep them syncing
  const getKeys = () => (keysP ??= deriveKeys(code).then((k) => (keys = k)))  // derived once, even when the read and the live connection start together
  const call = async (method, body) => {
    const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 15000)
    try {
      const r = await fetchFn(`${url.replace(/\/$/, '')}/v1/${keys.room}`, { method, signal: ctl.signal,
        headers: body ? { 'content-type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined })
      return { status: r.status, body: await r.json() }
    } finally { clearTimeout(to) }
  }
  async function run() {
    if (stopped) return
    if (running) { again = true; return }
    running = true
    try {
      onStatus({ status: 'syncing' })
      await getKeys()
      for (let attempt = 0; attempt < 4; attempt++) {
        let { status, body } = await call('GET')
        if (status !== 200) throw new Error('The sync server said no (' + status + ').')
        rev = body.rev
        let remote = null
        if (body.data) { try { remote = await decryptJSON(keys.key, body.data) } catch { throw new Error('That sync data can\'t be read with this code.') } }
        if (remote) known = idsOf(remote)
        const merged = view(remote ? applyRemote(remote) : getLocal(), known)  // `view` leaves out the tasks this device keeps to itself
        const text = canonical(merged)
        if (remote && text === canonical(view(remote, known))) { last = text; break }  // nothing to send: the server already has everything
        const put = await call('PUT', { rev, data: await encryptJSON(keys.key, { v: 1, ...merged }) })
        if (put.status === 200) { rev = put.body.rev; last = text; known = idsOf(merged); break }
        if (put.status !== 409) throw new Error('Saving to the sync server failed (' + put.status + ').')
        // someone saved in between: read again, merge again, retry
        if (attempt === 3) throw new Error('Another device keeps changing the data; will retry.')
      }
      onStatus({ status: 'ok', at: Date.now() })
    } catch (e) {
      onStatus({ status: 'error', error: e?.name === 'AbortError' ? 'The sync server did not answer.' : (e?.message || 'Sync failed.') })
    } finally {
      running = false
      if (again && !stopped) { again = false; run() }
    }
  }
  // The live connection: the server says { rev } whenever any device saves, and then we read at once. If it drops (sleep, no network),
  // it is opened again with growing pauses; meanwhile the slow poll and the window-focus read keep things in step.
  async function connect() {
    if (stopped || !WS || sock) return
    try {
      await getKeys()
      if (stopped || sock) return
      const s = new WS(`${url.replace(/\/$/, '').replace(/^http/, 'ws')}/v1/${keys.room}/ws`)
      sock = s
      s.onopen = () => { wait = 1000; run(); beat = setInterval(() => { try { s.send('ping') } catch { /* closing */ } }, 25000) }
      s.onmessage = (e) => { try { const m = JSON.parse(e.data); if (m && typeof m.rev === 'number' && m.rev !== rev) run() } catch { /* a pong, or rubbish: ignore */ } }
      const gone = () => {
        if (sock !== s) return
        sock = null; clearInterval(beat)
        if (!stopped) { retry = setTimeout(connect, wait); wait = Math.min(wait * 2, 30000) }
      }
      s.onclose = gone; s.onerror = gone
    } catch { sock = null; if (!stopped) { retry = setTimeout(connect, wait); wait = Math.min(wait * 2, 30000) } }
  }
  const onFocus = () => { run(); connect() }
  return {
    start() {
      run()
      connect()
      poll = setInterval(run, pollMs)
      if (typeof window !== 'undefined') { window.addEventListener('focus', onFocus); window.addEventListener('online', onFocus) }
    },
    changed() {  // a local edit: send soon (and only if it really differs from what the server has)
      if (stopped || !keys) return
      if (canonical(view(getLocal(), known)) === last) return
      clearTimeout(timer); timer = setTimeout(run, debounceMs)
    },
    now: run,
    stop() {
      stopped = true; clearTimeout(timer); clearInterval(poll); clearTimeout(retry); clearInterval(beat)
      try { sock?.close() } catch { /* already closed */ }
      sock = null
      if (typeof window !== 'undefined') { window.removeEventListener('focus', onFocus); window.removeEventListener('online', onFocus) }
    },
  }
}
