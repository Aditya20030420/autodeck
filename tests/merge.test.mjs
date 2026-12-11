// Merging two devices' copies of a task: the properties a standard sync system has.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as A from '../.test-build/TodoApp.mjs'

const H = 3600e3, now = Date.now()
const base = { id: 'a', text: 'original', priority: 'High', category: 'Work', reminder: null, recur: null, done: false, pinned: false, day: '2020-01-01', createdAt: 1, order: 1, subtasks: [], updatedAt: now - 20 * H }
const edit = (prev, change, at) => A.stampChanged([prev], [{ ...prev, ...change }], at)[0]
const merge = (m, r) => A.mergeTasks([m], [r], new Map())[0]

test('different fields changed on two devices at once: both changes are kept (either order)', () => {
  const pc = edit(base, { text: 'new title' }, now - 2 * H)
  const phone = edit(base, { done: true }, now - 1 * H)
  for (const [m, r] of [[pc, phone], [phone, pc]]) { const x = merge(m, r); assert.equal(x.text, 'new title'); assert.equal(x.done, true) }
})

test('the same field changed on both: the later change wins, on both devices', () => {
  const pc = edit(base, { text: 'PC' }, now - 2 * H), phone = edit(base, { text: 'phone' }, now - 1 * H)
  assert.equal(merge(pc, phone).text, 'phone'); assert.equal(merge(phone, pc).text, 'phone')
})

test('a tie is settled the same way on both devices (no endless ping-pong)', () => {
  const pc = edit(base, { text: 'PC' }, now), phone = edit(base, { text: 'phone' }, now)
  assert.equal(merge(pc, phone).text, merge(phone, pc).text)
  const once = merge(pc, phone); assert.equal(merge(once, phone), once); assert.equal(merge(once, pc), once)  // merging again changes nothing
})

test('the daily rollover is not an edit: it never beats a real change from another device', () => {
  const stale = { ...base }                                   // the phone slept all night with this copy
  const rolled = A.normalizeForToday([stale])[0]              // and rolled it forward before syncing (not stamped)
  assert.notEqual(rolled.day, stale.day)
  const pcRename = edit(base, { text: 'renamed on PC' }, now - 10 * H)
  const x = merge(rolled, pcRename)
  assert.equal(x.text, 'renamed on PC')                        // the rename survives
  assert.equal(x.day, rolled.day)                              // and the task is still moved to today
  assert.equal(merge(pcRename, rolled).text, 'renamed on PC')
})

test('a device with a slow clock still wins when its change really is later', () => {
  const ahead = edit(base, { text: 'phone, clock one day ahead' }, now + 24 * H)
  A.seeStamps([ahead])                                          // the PC has received it
  const stamp = A.nowStamp()
  assert.ok(stamp > now + 24 * H)                               // the PC's next change is stamped after it
  const pc = edit(ahead, { text: 'PC, really later' }, stamp)
  assert.equal(merge(ahead, pc).text, 'PC, really later')
})

test('a wildly wrong clock (years ahead) is not followed', () => {
  const before = A.nowStamp()
  A.seeStamps([{ updatedAt: Date.now() + 5 * 365 * 864e5 }])
  assert.ok(A.nowStamp() - before < 60e3)
})

test('older copies without field times still merge (the newer whole task wins)', () => {
  const o = { ...base, updatedAt: 100 }, n = { ...base, text: 'newer', updatedAt: 200 }
  assert.equal(merge(o, n).text, 'newer'); assert.equal(merge(n, o).text, 'newer')
  assert.equal(merge(n, n), n)
})

test('field times survive being read back from storage', () => {
  const t = edit(base, { text: 'x' }, now)
  const back = A.reviveTasks([JSON.parse(JSON.stringify(t))])[0]
  assert.equal(back.fu.text, now); assert.equal(back.base, base.updatedAt)
})
