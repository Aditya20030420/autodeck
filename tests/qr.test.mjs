// The sync QR code: what we draw must be read back as the same code, and only a real code is accepted.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const QRCode = require('qrcode'), { PNG } = require('pngjs')
const { qrSvg, readQr } = await import('../.test-build/QrCode.mjs')
const { newCode, cleanCode } = await import('../.test-build/sync.mjs')

const pixels = async (text, opt = {}) => { const png = PNG.sync.read(await QRCode.toBuffer(text, { margin: 2, scale: 6, ...opt })); return { d: png.data, w: png.width, h: png.height } }

test('a QR of a sync code reads back as that code', async () => {
  for (let i = 0; i < 5; i++) {
    const code = newCode(), { d, w, h } = await pixels(code)
    assert.equal(cleanCode(readQr(d, w, h)), code)
  }
})
test('white-on-black (inverted) QR codes are read too', async () => {
  const code = newCode(), { d, w, h } = await pixels(code, { color: { dark: '#ffffffff', light: '#000000ff' } })
  assert.equal(cleanCode(readQr(d, w, h)), code)
})
test('a QR of something else is not a sync code, and a blank picture has no QR', async () => {
  const { d, w, h } = await pixels('https://example.com')
  assert.equal(cleanCode(readQr(d, w, h)), null)
  assert.equal(readQr(new Uint8ClampedArray(64 * 64 * 4).fill(255), 64, 64), null)
})
test('the QR picture for the screen is a real SVG', async () => {
  const svg = await qrSvg(newCode())
  assert.match(svg, /<svg[\s\S]*<\/svg>/); assert.ok(!/<script/i.test(svg))
})
