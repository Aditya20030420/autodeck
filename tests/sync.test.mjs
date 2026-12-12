// Sync between two devices: the real worker code (sync-server/worker.js) behind a fake fetch, and two engines that merge with the app's own merge rules.
import test from 'node:test'
import assert from 'node:assert/strict'
import worker, { Room } from '../sync-server/worker.js'
const S = await import('../.test-build/sync.mjs')
const { mergeTasks, mergeArchive, tombstones } = await import('../.test-build/TodoApp.mjs')

// the server: one Room object per room name, with an in-memory "storage"
const rooms = new Map(), sockets = new Map()  // sockets: room name -> the live connections the fake server holds
const env = { ROOMS: { idFromName: (n) => n, get: (id) => {
  if (!rooms.has(id)) { const m = new Map(); rooms.set(id, new Room({ getWebSockets: () => [...(sockets.get(id) || [])], storage: { get: async (k) => m.get(k), put: async (o) => { for (const [k, v] of Object.entries(o)) m.set(k, v) } } })) }
  return rooms.get(id)
} } }
// a stand-in for the browser's WebSocket that connects to the fake server above
class FakeWS {
  constructor(url) {
    this.url = url; const room = url.match(/\/v1\/([a-f0-9]{32})\/ws$/)[1]
    this.sent = []; this.closed = false
    this.server = { send: (m) => queueMicrotask(() => this.onmessage?.({ data: m })) }  // what the server pushes
    if (!sockets.has(room)) sockets.set(room, new Set())
    sockets.get(room).add(this.server); this.room = room
    queueMicrotask(() => this.onopen?.())
  }
  send(m) { this.sent.push(m) }
  close() { this.closed = true; sockets.get(this.room)?.delete(this.server); this.onclose?.() }
}
let down = false, calls = 0
const fetchFn = async (url, init = {}) => {
  calls++
  if (down) throw new Error('offline')
  return worker.fetch(new Request(url, { method: init.method, body: init.body, headers: init.headers }), env)
}

const task = (id, text, updatedAt = 1) => ({ id, text, done: false, updatedAt })
function device(code, opts = {}) {
  const d = { tasks: [], archive: [], purged: [], status: null }
  d.share = opts.share  // this device's choice of what to send (see shareView)
  d.engine = S.createSyncEngine({ url: 'https://x.test', code, fetchFn, WS: opts.WS ?? null, pollMs: 1e9, debounceMs: 5,
    view: (x, known) => S.shareView(x, known, d.share),
    getLocal: () => ({ tasks: d.tasks, archive: d.archive, purged: d.purged }),
    applyRemote: (r) => {
      d.purged = [...new Set([...d.purged, ...(r.purged || [])])]
      const tomb = tombstones(d.archive, r.archive)
      d.archive = mergeArchive(d.archive, r.archive || [], d.tasks, new Set(d.purged)).filter((a) => !d.purged.includes(a.id))
      d.tasks = mergeTasks(d.tasks, r.tasks || [], tomb)
      return { tasks: d.tasks, archive: d.archive, purged: d.purged }
    },
    onStatus: (s) => { d.status = s } })
  return d
}
const settle = (d) => d.engine.now()

test('codes: 20 characters, typed back in any case or with spaces', () => {
  const c = S.newCode()
  assert.match(c, /^[A-Z2-9]{5}(-[A-Z2-9]{5}){3}$/)
  assert.equal(S.cleanCode(c.toLowerCase().replace(/-/g, ' ')), c)
  assert.equal(S.cleanCode('too short'), null)
  assert.notEqual(S.newCode(), S.newCode())
})

test('the server only sees scrambled data, and the wrong code cannot read it', async () => {
  const code = S.newCode(), a = device(code)
  a.tasks = [task('1', 'buy milk')]
  await settle(a.engine ? a : a)
  const k = await S.deriveKeys(code)
  const res = await (await fetchFn(`https://x.test/v1/${k.room}`)).json()
  assert.ok(res.rev >= 1 && res.data)
  assert.ok(!res.data.includes('milk') && !Buffer.from(res.data, 'base64').toString('latin1').includes('milk'))
  const wrong = await S.deriveKeys(S.newCode())
  await assert.rejects(S.decryptJSON(wrong.key, res.data))
})

test('two devices end up with the same tasks, whoever edits', async () => {
  const code = S.newCode(), pc = device(code), phone = device(code)
  pc.tasks = [task('1', 'one', 5)]; await settle(pc)
  await settle(phone); assert.deepEqual(phone.tasks.map((t) => t.text), ['one'])
  phone.tasks = [...phone.tasks, task('2', 'two', 6)]; await settle(phone)
  pc.tasks = pc.tasks.map((t) => (t.id === '1' ? { ...t, done: true, updatedAt: 9 } : t)); await settle(pc)
  await settle(phone)
  const flat = (d) => d.tasks.map((t) => `${t.id}:${t.done}`).sort().join()
  assert.equal(flat(pc), '1:true,2:false'); assert.equal(flat(phone), flat(pc))
  assert.equal(phone.status.status, 'ok')
})

test('an edit made on both devices at once is not lost (the newer change wins per task)', async () => {
  const code = S.newCode(), pc = device(code), phone = device(code)
  pc.tasks = [task('1', 'a', 1), task('2', 'b', 1)]; await settle(pc); await settle(phone)
  pc.tasks = pc.tasks.map((t) => (t.id === '1' ? { ...t, text: 'a-pc', updatedAt: 10 } : t))
  phone.tasks = phone.tasks.map((t) => (t.id === '2' ? { ...t, text: 'b-phone', updatedAt: 11 } : t))
  await Promise.all([settle(pc), settle(phone)]); await settle(pc); await settle(phone)
  assert.equal(S.canonical(pc), S.canonical(phone))
  assert.deepEqual(pc.tasks.map((t) => t.text).sort(), ['a-pc', 'b-phone'])
})

test('a task deleted (archived) on one device is gone on the other, not brought back', async () => {
  const code = S.newCode(), pc = device(code), phone = device(code)
  pc.tasks = [task('1', 'x', 1)]; await settle(pc); await settle(phone)
  phone.archive = [{ ...phone.tasks[0], archivedAt: 50 }]; phone.tasks = []; await settle(phone); await settle(pc)
  assert.deepEqual(pc.tasks, []); assert.equal(pc.archive.length, 1)
  await settle(pc); await settle(phone)
  assert.deepEqual(phone.tasks, [])
})

test('nothing changed means nothing is sent, and offline is reported and recovers', async () => {
  const code = S.newCode(), pc = device(code)
  pc.tasks = [task('1', 'x')]; await settle(pc)
  const before = rooms.size ? [...rooms.values()].length : 0
  const k = await S.deriveKeys(code)
  const rev1 = (await (await fetchFn(`https://x.test/v1/${k.room}`)).json()).rev
  await settle(pc); await settle(pc)
  assert.equal((await (await fetchFn(`https://x.test/v1/${k.room}`)).json()).rev, rev1)
  down = true; await settle(pc); assert.equal(pc.status.status, 'error'); down = false
  await settle(pc); assert.equal(pc.status.status, 'ok'); assert.ok(before >= 1)
})

test('the server refuses a stale save and rubbish', async () => {
  const r = 'a'.repeat(32), u = `https://x.test/v1/${r}`
  assert.equal((await fetchFn(u, { method: 'PUT', body: JSON.stringify({ rev: 0, data: 'x' }) })).status, 200)
  assert.equal((await fetchFn(u, { method: 'PUT', body: JSON.stringify({ rev: 0, data: 'y' }) })).status, 409)
  assert.equal((await fetchFn(u, { method: 'PUT', body: 'not json' })).status, 400)
  assert.equal((await fetchFn('https://x.test/v1/short')).status, 200)  // not a room: just the "hello" page
})

const until = async (f, ms = 20000) => { const t = Date.now(); while (!(await f())) { if (Date.now() - t > ms) throw new Error('timed out waiting'); await new Promise((r) => setTimeout(r, 20)) } }

test('live connection: a save on one device reaches the other at once, without waiting for a poll', async () => {
  const code = S.newCode(), pc = device(code, { WS: FakeWS }), phone = device(code, { WS: FakeWS })
  try {
    const room = (await S.deriveKeys(code)).room
    pc.engine.start(); phone.engine.start()
    await until(() => sockets.get(room)?.size === 2)  // both are connected
    await until(() => pc.status?.status === 'ok' && phone.status?.status === 'ok')
    pc.tasks = [task('1', 'instant', 5)]; pc.engine.changed()
    await until(() => phone.tasks.length === 1, 3000)  // a few milliseconds' debounce, save, push, read: far less than any poll
    assert.deepEqual(phone.tasks.map((t) => t.text), ['instant'])
  } finally { pc.engine.stop(); phone.engine.stop() }
  assert.equal(sockets.get((await S.deriveKeys(code)).room).size, 0)  // stopping closes the connection
})

test('the server only upgrades a real websocket request, and rubbish on the live connection is ignored', async () => {
  const code = S.newCode(), d = device(code, { WS: FakeWS })
  const r = await worker.fetch(new Request(`https://x.test/v1/${'c'.repeat(32)}/ws`), env)
  assert.equal(r.status, 426)
  try {
    const room = (await S.deriveKeys(code)).room
    d.engine.start(); await until(() => sockets.get(room)?.size === 1)
    const ws = [...sockets.get(room)][0]
    ws.send('pong'); ws.send('{"rev":"x"}'); ws.send('{bad')  // must not throw or loop
    await new Promise((r) => setTimeout(r, 100)); assert.notEqual(d.status?.status, 'error')
  } finally { d.engine.stop() }
})

// what the server holds for a code, read with the code (as a third device would)
async function serverHas(code) {
  const k = await S.deriveKeys(code), r = await (await fetchFn(`https://x.test/v1/${k.room}`)).json()
  return r.data ? await S.decryptJSON(k.key, r.data) : { tasks: [], archive: [] }
}
const texts = (d) => d.tasks.map((t) => t.text).sort()

test('only tasks I choose: a private task is never sent, a chosen one is, and switching it on later sends it', async () => {
  const code = S.newCode(), pc = device(code), phone = device(code, { share: { mode: 'chosen', cats: [], ov: {} } })
  phone.tasks = [{ ...task('p', 'private secret', 5), category: 'Personal' }, { ...task('w', 'shared one', 5), category: 'Work' }]
  phone.share.ov.w = true
  await settle(phone); await settle(pc)
  assert.deepEqual(texts(pc), ['shared one'])
  assert.deepEqual((await serverHas(code)).tasks.map((t) => t.text), ['shared one'])  // the private one never reached the server
  phone.share.ov.p = true; phone.engine.changed(); await new Promise((r) => setTimeout(r, 100)); await settle(pc)
  assert.deepEqual(texts(pc), ['private secret', 'shared one'])
})

test('only these categories: tasks follow their category, and a task switch beats the category', async () => {
  const code = S.newCode(), pc = device(code), phone = device(code, { share: { mode: 'cats', cats: ['Work'], ov: { h: false, f: true } } })
  phone.tasks = [{ ...task('a', 'work', 5), category: 'Work' }, { ...task('b', 'home', 5), category: 'Personal' },
    { ...task('h', 'work but private', 5), category: 'Work' }, { ...task('f', 'home but shared', 5), category: 'Personal' }]
  await settle(phone); await settle(pc)
  assert.deepEqual(texts(pc), ['home but shared', 'work'])
})

test('tasks that came from another device keep syncing both ways, even in "only tasks I choose"', async () => {
  const code = S.newCode(), pc = device(code), phone = device(code, { share: { mode: 'chosen', cats: [], ov: {} } })
  pc.tasks = [task('1', 'from the PC', 5)]; await settle(pc); await settle(phone)
  assert.deepEqual(texts(phone), ['from the PC'])
  phone.tasks = [{ ...phone.tasks[0], text: 'edited on the phone', updatedAt: 99 }, { ...task('2', 'phone only', 5), category: 'Personal' }]
  phone.engine.changed(); await new Promise((r) => setTimeout(r, 100)); await settle(pc)
  assert.deepEqual(texts(pc), ['edited on the phone'])  // the shared task followed, the private one stayed
})

test('a task marked "this device only" stops being sent, and nothing bounces back and forth', async () => {
  const code = S.newCode(), pc = device(code), phone = device(code, { share: { mode: 'all', cats: [], ov: {} } })
  pc.tasks = [task('1', 'one', 5), task('2', 'two', 5)]; await settle(pc); await settle(phone)
  phone.share.ov['1'] = false
  phone.tasks = phone.tasks.map((t) => (t.id === '1' ? { ...t, text: 'one, edited privately', updatedAt: 50 } : t))
  phone.engine.changed(); await new Promise((r) => setTimeout(r, 100))
  for (let i = 0; i < 3; i++) { await settle(pc); await settle(phone) }
  assert.deepEqual((await serverHas(code)).tasks.map((t) => t.text).sort(), ['one', 'two'])  // the private edit never left the phone
  assert.ok(phone.tasks.some((t) => t.text === 'one, edited privately'))
})

test('shareView: "everything" with no private task sends the data untouched', () => {
  const d = { tasks: [task('1', 'a')], archive: [] }
  assert.equal(S.shareView(d, new Set(), { mode: 'all', cats: [], ov: { x: true } }), d)
  assert.equal(S.shareView(d, new Set(), undefined), d)
})
