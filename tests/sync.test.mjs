// Sync between two devices: the real worker code (sync-server/worker.js) behind a fake fetch, and two engines that merge with the app's own merge rules.
import test from 'node:test'
import assert from 'node:assert/strict'
import worker, { Room } from '../sync-server/worker.js'
const S = await import('../.test-build/sync.mjs')
const { mergeTasks, mergeArchive, tombstones } = await import('../.test-build/TodoApp.mjs')

// the server: one Room object per room name, with an in-memory "storage"
const rooms = new Map()
const env = { ROOMS: { idFromName: (n) => n, get: (id) => {
  if (!rooms.has(id)) { const m = new Map(); rooms.set(id, new Room({ storage: { get: async (k) => m.get(k), put: async (o) => { for (const [k, v] of Object.entries(o)) m.set(k, v) } } })) }
  return rooms.get(id)
} } }
let down = false, calls = 0
const fetchFn = async (url, init = {}) => {
  calls++
  if (down) throw new Error('offline')
  return worker.fetch(new Request(url, { method: init.method, body: init.body, headers: init.headers }), env)
}

const task = (id, text, updatedAt = 1) => ({ id, text, done: false, updatedAt })
function device(code) {
  const d = { tasks: [], archive: [], purged: [], status: null }
  d.engine = S.createSyncEngine({ url: 'https://x.test', code, fetchFn, pollMs: 1e9, debounceMs: 5,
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
