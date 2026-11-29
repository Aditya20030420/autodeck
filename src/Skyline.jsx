import { useEffect, useRef } from 'react'

// A city behind the app. It is built as today's progress (0-100) rises: towers grow, windows light up, traffic fills the road, and a
// crane keeps working on the last tower until the day is done. Three depth layers shift a little with the mouse.
const rnd = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x) }
const ss = (v) => { v = v < 0 ? 0 : v > 1 ? 1 : v; return v * v * (3 - 2 * v) }  // smoothstep: eases in and out
const COLS = {
  dark: { far: '#1d3a5a', mid: '#17324f', near: '#122a45', edge: '#4f86b8', star: '#e2e8f0', haze: '#1a3856', warm: '#fde68a', road: '#0b1a2b' },
  light: { far: '#b9c8dc', mid: '#a3b4cc', near: '#8fa3be', edge: '#ffffff', star: '#94a3b8', haze: '#dce5f1', warm: '#f59e0b', road: '#7f90ab' },
}
// far to near: building width, max height (share of the screen), window size, body opacity, window opacity, mouse shift in px
const LAYERS = [
  { key: 'far', seed: 1, bw: 50, maxH: 0.34, gap: 2, ws: 9, body: 0.45, win: 0.2, par: 6 },
  { key: 'mid', seed: 4, bw: 62, maxH: 0.43, gap: 3, ws: 10, body: 0.58, win: 0.3, par: 12 },
  { key: 'near', seed: 7, bw: 74, maxH: 0.52, gap: 4, ws: 12, body: 0.72, win: 0.42, par: 22 },
]
// Aurora colour themes. `css` are the six colours (r g b) of the Aurora background (null = follow the accent colour); `sky` are the three
// colours of the northern lights in the night sky (r,g,b); `sw` is a swatch for the Settings button.
export const AURORA_THEMES = [
  { id: 'classic', label: 'Classic', css: null, sky: ['90,255,160', '170,120,255', '60,230,200'], sw: ['#2dd4bf', '#84cc16', '#818cf8'] },
  { id: 'northern', label: 'Northern', css: ['52 211 153', '74 222 128', '34 211 238', '139 92 246', '45 212 191', '167 139 250'], sky: ['90,255,160', '170,120,255', '60,230,200'], sw: ['#34d399', '#22d3ee', '#8b5cf6'] },
  { id: 'sunset', label: 'Sunset', css: ['251 146 60', '244 114 182', '250 204 21', '168 85 247', '253 164 175', '192 132 252'], sky: ['255,150,90', '255,110,190', '190,110,255'], sw: ['#fb923c', '#f472b6', '#a855f7'] },
  { id: 'ocean', label: 'Ocean', css: ['14 165 233', '56 189 248', '45 212 191', '59 130 246', '34 211 238', '99 102 241'], sky: ['60,190,255', '60,230,220', '110,130,255'], sw: ['#0ea5e9', '#2dd4bf', '#6366f1'] },
  { id: 'candy', label: 'Candy', css: ['244 114 182', '232 121 249', '125 211 252', '167 139 250', '249 168 212', '196 181 253'], sky: ['255,130,200', '230,130,255', '140,210,255'], sw: ['#f472b6', '#e879f9', '#7dd3fc'] },
  { id: 'forest', label: 'Forest', css: ['22 163 74', '132 204 22', '16 185 129', '21 128 61', '163 230 53', '52 211 153'], sky: ['120,255,100', '60,220,140', '200,255,90'], sw: ['#16a34a', '#84cc16', '#10b981'] },
  { id: 'twilight', label: 'Twilight', css: ['79 70 229', '124 58 237', '59 130 246', '192 38 211', '99 102 241', '167 139 250'], sky: ['120,120,255', '190,100,255', '90,170,255'], sw: ['#4f46e5', '#7c3aed', '#c026d3'] },
  { id: 'gold', label: 'Gold', css: ['245 158 11', '250 204 21', '251 146 60', '234 88 12', '253 224 71', '252 211 77'], sky: ['255,210,80', '255,160,60', '255,235,120'], sw: ['#f59e0b', '#facc15', '#ea580c'] },
  { id: 'glacier', label: 'Glacier', css: ['125 211 252', '165 243 252', '186 230 253', '147 197 253', '103 232 249', '199 210 254'], sky: ['150,230,255', '190,220,255', '120,255,235'], sw: ['#7dd3fc', '#a5f3fc', '#c7d2fe'] },
  { id: 'ember', label: 'Ember', css: ['239 68 68', '249 115 22', '250 204 21', '190 24 93', '251 146 60', '244 63 94'], sky: ['255,110,80', '255,170,60', '240,70,130'], sw: ['#ef4444', '#f97316', '#facc15'] },
]
const WIND = { calm: 0, breeze: 0.5, windy: 1 }
const SEASON_BY_MONTH = ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter']  // northern hemisphere
const BRANCH = [[-9, -14], [0, -18], [9, -13], [-5, -8], [6, -7]]  // where a bare tree's branches end (from the trunk top)
const LEAF = ['#c2410c', '#d97706', '#b45309', '#dc2626', '#ca8a04']
const PETAL = ['#f9a8d4', '#fbcfe8', '#ffffff', '#f472b6']
const WORDS = ['DONE', 'GO!', 'FOCUS', 'NICE', 'WOW', 'YES', 'GOAL', 'GREAT']  // what the rooftop signs say
const NEON = ['#f472b6', '#22d3ee', '#a3e635', '#fb923c']  // rooftop sign colours
const PEOPLE = ['#e2e8f0', '#f472b6', '#fbbf24', '#60a5fa', '#34d399']
const CONFETTI = ['#ef4444', '#f59e0b', '#22c55e', '#3b82f6', '#a855f7', '#ec4899', '#14b8a6']  // confetti and balloons
const RAINBOW = ['#ef4444', '#f97316', '#facc15', '#22c55e', '#38bdf8', '#6366f1', '#a855f7']
// The firework shapes and their light colours (r,g,b). Each burst expands straight into one of these.
const SHAPES = ['heart', 'star', 'trophy', 'check', 'rocket']
const SHAPE_RGB = { heart: '255,105,150', star: '255,205,70', trophy: '255,170,60', check: '80,220,130', rocket: '120,225,255' }
const FW_EXP = 0.85, FW_HOLD = 1.6, FW_FALL = 1.5  // seconds: expand into the shape, hold and twinkle, fall and fade
const back = (u) => 1 + 2.1 * (u - 1) ** 3 + 1.1 * (u - 1) ** 2  // eases out with a small overshoot
// draws a shape into a unit box of size S (the light will be sampled from it)
const shapePath = (c, k, S) => {
  const m = S / 2
  c.beginPath()
  if (k === 'heart') {
    for (let i = 0; i <= 80; i++) {
      const t = (i / 80) * 6.2832, x = 16 * Math.sin(t) ** 3, y = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))
      const px = m + x * S * 0.027, py = m + y * S * 0.027 + S * 0.02
      i ? c.lineTo(px, py) : c.moveTo(px, py)
    }
    c.closePath()
  } else if (k === 'star') {
    for (let i = 0; i < 10; i++) {
      const a = -1.5708 + (i * Math.PI) / 5, r = (i % 2 ? 0.42 : 1) * S * 0.46
      i ? c.lineTo(m + Math.cos(a) * r, m + Math.sin(a) * r) : c.moveTo(m + Math.cos(a) * r, m + Math.sin(a) * r)
    }
    c.closePath()
  } else if (k === 'trophy') {
    c.moveTo(m - S * 0.3, m - S * 0.4); c.lineTo(m + S * 0.3, m - S * 0.4); c.lineTo(m + S * 0.24, m + S * 0.06)
    c.quadraticCurveTo(m + S * 0.18, m + S * 0.2, m + S * 0.06, m + S * 0.22); c.lineTo(m + S * 0.06, m + S * 0.32)
    c.lineTo(m + S * 0.22, m + S * 0.36); c.lineTo(m + S * 0.22, m + S * 0.44); c.lineTo(m - S * 0.22, m + S * 0.44)
    c.lineTo(m - S * 0.22, m + S * 0.36); c.lineTo(m - S * 0.06, m + S * 0.32); c.lineTo(m - S * 0.06, m + S * 0.22)
    c.quadraticCurveTo(m - S * 0.18, m + S * 0.2, m - S * 0.24, m + S * 0.06); c.closePath()
  } else if (k === 'rocket') {  // pointed nose, slim body, swept fins and a flame (drawn upright; tilted when sampled)
    c.moveTo(m, S * 0.02); c.bezierCurveTo(m + S * 0.16, S * 0.16, m + S * 0.14, S * 0.5, m + S * 0.12, S * 0.66)
    c.lineTo(m - S * 0.12, S * 0.66); c.bezierCurveTo(m - S * 0.14, S * 0.5, m - S * 0.16, S * 0.16, m, S * 0.02); c.closePath()
    c.moveTo(m + S * 0.12, S * 0.46); c.lineTo(m + S * 0.3, S * 0.76); c.lineTo(m + S * 0.12, S * 0.66); c.closePath()
    c.moveTo(m - S * 0.12, S * 0.46); c.lineTo(m - S * 0.3, S * 0.76); c.lineTo(m - S * 0.12, S * 0.66); c.closePath()
    c.moveTo(m - S * 0.08, S * 0.68); c.lineTo(m + S * 0.08, S * 0.68); c.lineTo(m, S * 0.96); c.closePath()
  }
}
const LANTERN = ['#fb923c', '#f97316', '#ef4444', '#fbbf24']
const FIREWORK = ['#fbbf24', '#f472b6', '#22d3ee', '#a3e635', '#c084fc']
const CAR_Z = 1.5  // street furniture (cars, people, lamps, lights) is drawn this much larger, to match the bigger buildings
const ROAD = 14  // height of the road strip along the bottom
const CAR_COLORS = ['#e11d48', '#2563eb', '#f59e0b', '#10b981', '#e2e8f0', '#7c3aed']
// The sky by the clock: hour, then top colour (r,g,b) and horizon colour (r,g,b)
const SKY = [[0, 10, 20, 50, 20, 40, 80], [5, 20, 30, 70, 80, 60, 110], [6.5, 110, 150, 210, 255, 170, 120], [9, 125, 190, 245, 180, 220, 250],
  [16, 125, 190, 245, 190, 225, 250], [18, 120, 120, 200, 255, 140, 100], [19.5, 40, 50, 110, 150, 80, 120], [21, 10, 20, 50, 20, 40, 80], [24, 10, 20, 50, 20, 40, 80]]
const DAY = [125, 190, 245, 190, 225, 250]
const skyAt = (h) => {
  let i = 0
  while (i < SKY.length - 2 && h >= SKY[i + 1][0]) i++
  const a = SKY[i], b = SKY[i + 1], k = (h - a[0]) / (b[0] - a[0] || 1)
  return a.slice(1).map((v, j) => v + (b[j + 1] - v) * k)
}
const WEATHER_PICKS = ['clear', 'rain', 'snow', 'fog', 'clear', 'rain']  // "random" weather changes every 20 minutes
// a soft round glow, drawn behind lit windows at night
const glowSprite = (rgb) => {
  const s = document.createElement('canvas'); s.width = s.height = 32
  const x = s.getContext('2d'), gr = x.createRadialGradient(16, 16, 0, 16, 16, 16)
  gr.addColorStop(0, `rgba(${rgb},.9)`); gr.addColorStop(1, `rgba(${rgb},0)`)
  x.fillStyle = gr; x.fillRect(0, 0, 32, 32)
  return s
}
const clear = (rgb) => rgb.replace('rgb(', 'rgba(').replace(')', ',0)')  // the same colour, fully transparent (fading from black would go grey)
const mix = (x, y, k) => {
  const p = (h) => (h[0] === '#' ? [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) : h.match(/\d+/g).slice(0, 3).map(Number))
  const [a, b] = [p(x), p(y)]
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * k)).join(',')})`
}

// Every building is decided once (size, roof style, and a fixed random rank for each window), so nothing re-rolls while it animates.
const build = (W, H, river) => LAYERS.map((L) => {
  const list = []
  for (let i = 0, x = -70; x < W + 70; i++) {
    const sd = L.seed * 1000 + i
    const w = L.bw * (0.6 + rnd(sd) * 0.9)
    const full = H * L.maxH * (0.3 + rnd(sd + 50) * 0.7)
    const v = rnd(sd + 200)
    const style = v < 0.45 ? 0 : v < 0.65 ? 1 : v < 0.8 ? 2 : v < 0.92 ? 3 : 4  // box, stepped, slanted roof, spire, rooftop tank
    const cols = Math.max(1, Math.floor((w - 8) / (L.ws + 3)))
    const rows = Math.max(0, Math.floor((full - 12) / (L.ws + 5)))
    const ks = new Float32Array(rows * cols), ph = new Float32Array(rows * cols)
    for (let n = 0; n < ks.length; n++) { ks[n] = rnd(sd * 7 + n * 3.7); ph[n] = rnd(sd * 13 + n * 5.1) }
    const inRiver = river && L.key !== 'far' && x + w > river.x0 - 4 && x < river.x1 + 4  // the near and middle towers leave room for the river
    const sign = L.key === 'near' && style < 3 && rnd(sd + 300) > 0.62 ? { col: NEON[Math.floor(rnd(sd + 310) * 4)], w: Math.min(34, w * 0.7) } : null
    if (!inRiver) list.push({ x, w, full, delay: rnd(sd + 90) * 0.3, style, cols, rows, ks, ph, pad: (w - (cols * (L.ws + 3) - 3)) / 2, h: 0, gr: 0, sign, mat: Math.floor(rnd(sd + 500) * 4), smoke: L.key !== 'far' && style < 2 && !sign && rnd(sd + 400) > 0.4 ? rnd(sd + 410) : -1 })
    x += w + L.gap
  }
  list.crane = -1  // the near tower that finishes last gets the crane
  if (L.key === 'near') {
    let best = -1
    list.forEach((b, i) => { const s = b.delay * 2 + b.full / H + (b.x > W * 0.1 && b.x < W * 0.9 ? 1 : 0); if (s > best) { best = s; list.crane = i } })
    if (list[list.crane]) list[list.crane].sign = null
  }
  return list
})

export default function Skyline({ pct, dark, accent, show = true, tod = true, weather = 'clear', aurora = 'classic', wind = 'calm', season = 'auto' }) {
  const ref = useRef(null)
  const redraw = useRef(null)
  const live = useRef({ pct, dark, show, tod, weather, aurora, wind, season })
  live.current = { pct, dark, show, tod, weather, aurora, wind, season }
  const glow = useRef({ warm: null, acc: null })
  const ac = useRef('45,212,191')  // the accent colour as r,g,b, read from the page's --ac1
  useEffect(() => { ac.current = getComputedStyle(document.documentElement).getPropertyValue('--ac1').trim().replace(/ +/g, ',') || '45,212,191'; glow.current.acc = glowSprite(ac.current); redraw.current?.() }, [accent])

  useEffect(() => {
    const cv = ref.current, g = cv.getContext('2d')
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    let W = 0, H = 0, raf = 0, last = 0, offAt = 0, bld = [], mx = 0, tx = 0
    // Detail adapts to the device: qlv 2 is everything, 1 drops the finest touches, 0 keeps only the essentials. It is lowered when drawing
    // is slow or frames arrive late (and raised again after a quiet spell), and the canvas resolution is capped, never raised again.
    let qlv = 2, ema = 8, ems = 33, lastQ = 0, dprCap = 1.5
    let shown = still ? live.current.pct / 100 : 0  // the city builds itself up when the app opens
    let night = live.current.dark ? 1 : 0           // 0 = day, 1 = night; glides when the theme changes
    let todAmt = live.current.tod ? 1 : 0           // how much the sky follows the clock; glides when switched
    let wr = 0, wsn = 0, wf = 0                     // how much rain, snow and fog there is right now (each eases in and out)
    const drops = Array.from({ length: 260 }, (_, i) => ({ x: rnd(i), y: rnd(i + 50), v: 0.7 + rnd(i + 90) * 0.6, l: 9 + rnd(i + 130) * 9, z: i % 100 < 45 ? 0 : i % 100 < 85 ? 1 : 2 }))  // z: far, middle and near rain
    const flakes = Array.from({ length: 110 }, (_, i) => ({ x: rnd(i + 300), y: rnd(i + 350), v: 0.5 + rnd(i + 390) * 0.8, r: 1 + rnd(i + 430) * 1.8, ph: rnd(i + 470) * 6.3 }))
    // the street: a river, lamps, traffic lights, cars that stop at red, people, and a firework show at 100%
    const world = { river: null, lamps: [], lights: [], trees: [], props: [] }
    const cars = Array.from({ length: 17 }, (_, i) => {
      const bus = i % 7 === 3, suv = !bus && i % 3 === 1, base = 26 + rnd(i + 900) * 52
      return { i, dir: i % 2 ? -1 : 1, bus, suv, len: (bus ? 26 : suv ? 17 : 15) * CAR_Z, base, v: base, x: 0 }
    })
    const people = Array.from({ length: 16 }, (_, i) => ({ i, dir: i % 3 ? 1 : -1, spd: 6 + rnd(i + 1900) * 8, x: 0, ph: rnd(i + 1950) * 6.3 }))
    const fw = { rockets: [], bursts: [], flashes: [], lanterns: [], bag: [], until: 0, next: 0, nextL: 0 }
    // the light points of each shape, sampled once from its outline
    const shapeCache = {}
    const shapePts = (kind) => shapeCache[kind] ||= (() => {
      const S = 96, o = document.createElement('canvas'); o.width = o.height = S
      const c = o.getContext('2d'); c.fillStyle = c.strokeStyle = '#fff'
      if (kind === 'check') { c.lineWidth = 13; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); c.moveTo(S * 0.2, S * 0.54); c.lineTo(S * 0.42, S * 0.76); c.lineTo(S * 0.8, S * 0.26); c.stroke() }
      else {
        if (kind === 'rocket') { c.save(); c.translate(S / 2, S / 2); c.rotate(Math.PI / 4); c.translate(-S / 2, -S / 2) }  // tilted, like the rocket emoji
        shapePath(c, kind, S); c.fill()
      }
      if (kind === 'trophy') { c.lineWidth = 6; c.beginPath(); c.arc(S * 0.2, S * 0.3, S * 0.1, 0.5 * Math.PI, 1.5 * Math.PI); c.stroke(); c.beginPath(); c.arc(S * 0.8, S * 0.3, S * 0.1, 1.5 * Math.PI, 0.5 * Math.PI); c.stroke() }
      if (kind === 'rocket') { c.globalCompositeOperation = 'destination-out'; c.beginPath(); c.arc(S * 0.5, S * 0.32, S * 0.06, 0, 6.3); c.fill(); c.restore() }  // the window
      const d = c.getImageData(0, 0, S, S).data, a = []
      for (let y = 0; y < S; y += 4) for (let x = 0; x < S; x += 4) if (d[(y * S + x) * 4 + 3] > 128) a.push([(x / S - 0.5) * 2, (y / S - 0.5) * 2])
      return a
    })()
    // where one light of a burst is at a given age: it flies straight out from the burst point to its place in the shape, holds, then falls
    const posOf = (b, p, age, o) => {
      const e = back(Math.min(1, Math.max(0, (age - p.dl) / FW_EXP)))
      o[0] = b.x + p.tx * b.R * e; o[1] = b.y + p.ty * b.R * e; o[2] = 1
      if (age > FW_EXP + FW_HOLD) { const f = (age - FW_EXP - FW_HOLD) / FW_FALL; o[1] += f * f * 90; o[0] += Math.sin(p.ph) * f * 12; o[2] = Math.max(0, 1 - f) }
    }
    const pa = [0, 0, 0], pb = [0, 0, 0]
    const spr = {}  // glow sprites by colour
    const sp = (rgb) => (spr[rgb] ||= glowSprite(rgb))
    let wn = 0, wph = 0        // how windy it is right now (0-1, eases), and a clock that runs faster in wind so clouds speed up without jumping
    // a tall gradient used to shade facades: a touch of sky light at the top, darker toward the street
    const shade = (() => { const o = document.createElement('canvas'); o.width = 2; o.height = 64; const x = o.getContext('2d'), gr = x.createLinearGradient(0, 0, 0, 64)
      gr.addColorStop(0, 'rgba(255,255,255,.16)'); gr.addColorStop(0.35, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(0,0,0,.3)'); x.fillStyle = gr; x.fillRect(0, 0, 2, 64); return o })()
    let leaf = 1; const treeCol = [34, 150, 70]  // how much of its leaves a tree has (0 bare in winter, 1 full) and the canopy colour, which glides between seasons
    let gloomNow = 0           // how grey the weather is (rain, snow, fog); people switch their lights on when it is
    let snowCap = 0, sPart = 0, sKind = 'off', bo = 0, bv = 0, cr = { s: 0, v: 0, pjx: 0, pvx: 0 }  // snow on the roofs (0-1), how visible the season's falling things are, which season they are, how far the bridge is open
    const shed = []  // leaves and petals that have come off the trees: they fall, land on the pavement, and fade
    const auCv = document.createElement('canvas'), auG = auCv.getContext('2d'), AUQ = 0.25  // a quarter-size scratch canvas for the aurora
    let au = 0, auNext = 0  // how visible the northern lights are right now, and when the scratch canvas is next redrawn
    let auCur = live.current.aurora, auPrev = auCur, auX = 1  // the colours in use, the ones fading out, and how far the change has got
    const strips = {}  // aurora curtain slices: bright at the bottom edge, fading upward
    const strip = (rgb) => strips[rgb] ||= (() => {
      const s = document.createElement('canvas'); s.width = 4; s.height = 64
      const x = s.getContext('2d'), gr = x.createLinearGradient(0, 0, 0, 64)
      gr.addColorStop(0, `rgba(${rgb},0)`); gr.addColorStop(0.55, `rgba(${rgb},.3)`); gr.addColorStop(0.85, `rgba(${rgb},.75)`); gr.addColorStop(1, `rgba(${rgb},0)`)  // soft at both edges
      x.fillStyle = gr; x.fillRect(1, 0, 2, 64); return s  // the side columns stay clear, so neighbouring slices melt together
    })()
    const fest = { start: 0, until: 0, conf: [], balloons: [], acc: 0, nextB: 0 }  // the daytime celebration: rainbow, balloons, confetti
    let prevTarget = live.current.pct
    glow.current.warm = glowSprite('253,230,138')
    if (!glow.current.acc) glow.current.acc = glowSprite(ac.current)

    const size = () => {
      const r = Math.min(devicePixelRatio || 1, dprCap)
      W = innerWidth; H = innerHeight
      cv.width = W * r; cv.height = H * r
      g.setTransform(r, 0, 0, r, 0, 0)
      const rw = Math.max(150, Math.min(300, W * 0.2))
      world.river = W >= 640 ? { x0: W * 0.6, x1: W * 0.6 + rw } : null
      world.lamps = []
      for (let x = 50, i = 0; x < W; x += 110 + rnd(i + 500) * 60, i++) world.lamps.push(x)
      world.lights = [W * 0.16, W * 0.44, W * 0.9].map((x) => (world.river && x > world.river.x0 - 20 && x < world.river.x1 + 20 ? world.river.x0 - 40 : x))
      world.trees = []  // trees along the pavement, kept clear of the river and the street lamps
      for (let x = 24, i = 0; x < W - 10; x += 42 + rnd(i + 4000) * 85, i++) {
        if (world.river && x > world.river.x0 - 14 && x < world.river.x1 + 14) continue
        if (world.lamps.some((lx) => Math.abs(lx + 2 - x) < 16)) continue
        world.trees.push({ x, pine: rnd(i + 4010) < 0.3, h: 0.8 + rnd(i + 4020) * 0.5, ph: rnd(i + 4030) * 6.3, v: rnd(i + 4040) * 2 - 1, d: rnd(i + 4050) * 0.5 })
      }
      world.props = []  // benches, bus shelters, bins and hydrants along the pavement
      for (let x = 70, i = 0; x < W - 30; x += 150 + rnd(i + 5000) * 210, i++) {
        if (world.river && x > world.river.x0 - 20 && x < world.river.x1 + 20) continue
        if (world.lamps.some((lx) => Math.abs(lx + 2 - x) < 24) || world.trees.some((tr) => Math.abs(tr.x - x) < 22)) continue
        world.props.push({ x, kind: Math.floor(rnd(i + 5010) * 4) })
      }
      auCv.width = Math.ceil(W * AUQ); auCv.height = Math.ceil(H * 0.5 * AUQ)
      bld = build(W, H, world.river)
    }
    const initWorld = () => {
      for (const dir of [1, -1]) {  // spread each lane's cars out evenly so none start inside another
        const lane = cars.filter((c) => c.dir === dir)
        lane.forEach((c, k) => { c.x = ((k + 0.3 + rnd(c.i + 950) * 0.4) * (W + 160)) / lane.length - 80; c.v = c.base * 0.8 })
      }
      people.forEach((q) => { q.x = rnd(q.i + 1920) * W })
    }
    // the light cycle: green, amber, then red (cars brake for amber and red)
    const lightAt = (t) => { const m = (t % 20000) / 1000; return m < 12 ? 'g' : m < 14 ? 'a' : 'r' }
    // Cars follow the Intelligent Driver Model: each has a limited acceleration and braking, wants a gap that grows with its speed, and
    // brakes for the car ahead, a red light (an amber one only if it can still stop) or a lifted bridge, which counts as a stopped car.
    const ACC = 90, BRK = 120, HEADWAY = 1.0, MINGAP = 7  // px/s², px/s², seconds, px
    const step = (t, sec) => {
      const ls = lightAt(t)
      for (const c of cars) {
        const front = c.x + c.dir * c.len
        let gap = 1e5, vLead = c.base
        for (const o of cars) {
          if (o === c || o.dir !== c.dir) continue
          const d = c.dir * (o.x - front)
          if (d > 0 && d < gap) { gap = d; vLead = o.v }
        }
        const stops = []
        if (ls !== 'g') for (const xl of world.lights) stops.push(xl)
        if (world.river && bo > 0.12) stops.push(c.dir > 0 ? world.river.x0 - 10 : world.river.x1 + 10)
        for (const xl of stops) {
          const d = c.dir * (xl - front) - 2
          if (d < -3 || d > gap) continue
          if (ls === 'a' && d < (c.v * c.v) / (2 * BRK) + 2) continue  // too close to stop on amber: drive through
          gap = Math.max(d, 0.1); vLead = 0
        }
        const sStar = MINGAP + c.v * HEADWAY + (c.v * (c.v - vLead)) / (2 * Math.sqrt(ACC * BRK))
        let a = ACC * (1 - (c.v / c.base) ** 4 - (sStar / Math.max(gap, 0.1)) ** 2)
        a = Math.max(-BRK * 1.6, Math.min(ACC, a))
        c.acc = a; c.v = Math.max(0, c.v + a * sec)
        c.x += c.dir * c.v * sec
        // a car that leaves one side comes back at the other, behind the last car there (never on top of it)
        if (c.dir > 0 && c.x > W + 60) { c.x = Math.min(-60, ...cars.filter((o) => o !== c && o.dir > 0).map((o) => o.x - o.len * 2 - 24)) - rnd(c.i + t) * 40; c.v = c.base * 0.8 }
        if (c.dir < 0 && c.x < -60) { c.x = Math.max(W + 60, ...cars.filter((o) => o !== c && o.dir < 0).map((o) => o.x + o.len * 2 + 24)) + rnd(c.i + t) * 40; c.v = c.base * 0.8 }
      }
      for (const q of people) { q.x += q.dir * q.spd * sec; if (q.x > W + 10) q.x = -10; if (q.x < -10) q.x = W + 10 }
    }

    const drawLayer = (li, p, t, c, ox, boost) => {
      const L = LAYERS[li], list = bld[li], base = H - ROAD, ws = L.ws
      // a facade gets depth: sky light at the top fading to shadow, a darker side away from the light, and thin floor lines
      const facade = (fx, fy, fw, fh, mat) => {
        if (qlv < 1) return
        g.globalAlpha = L.body * 0.9 * (1 - 0.35 * night); g.drawImage(shade, fx, fy, fw, fh)
        g.globalAlpha = 0.13; g.fillStyle = '#000'; g.fillRect(fx + fw * 0.82, fy, fw * 0.18, fh)
        g.globalAlpha = 0.2; g.fillRect(fx - 0.5, fy, fw + 1, 1.6)  // the roof ledge
        if (qlv < 2) return
        g.globalAlpha = 0.07; for (let yy = base - 6 - ws; yy > fy + 6; yy -= (ws + 5) * 3) g.fillRect(fx, yy, fw, 1)
        if (mat === 1) {  // glass: vertical mullions and a soft streak of sky reflected across it
          g.globalAlpha = 0.07; g.fillStyle = '#ffffff'; for (let mxl = fx + 8; mxl < fx + fw - 2; mxl += 8) g.fillRect(mxl, fy, 0.8, fh)
          g.globalAlpha = 0.07 * (1 - night * 0.6); g.beginPath(); g.moveTo(fx + fw * 0.15, fy); g.lineTo(fx + fw * 0.4, fy); g.lineTo(fx + fw * 0.05, fy + fh * 0.7); g.lineTo(fx, fy + fh * 0.7); g.closePath(); g.fill()
        } else if (mat === 2 && li === 2) {  // brick (near towers): horizontal courses
          g.globalAlpha = 0.06; g.fillStyle = '#000'; for (let by2 = fy + 3; by2 < fy + fh; by2 += 7) g.fillRect(fx, by2, fw, 0.8)
        } else if (mat === 3) {  // steel: a grid of panels
          g.globalAlpha = 0.07; g.fillStyle = '#000'
          for (let sx3 = fx + 16; sx3 < fx + fw; sx3 += 16) g.fillRect(sx3, fy, 0.7, fh)
          for (let sy3 = fy + 20; sy3 < fy + fh; sy3 += 20) g.fillRect(fx, sy3, fw, 0.7)
        }
      }
      const glassC = mix('#7f9cc4', '#08152b', night)
      // building materials: plain concrete, blue glass curtain wall, brick, dark steel (each tints the body a little)
      const matTint = [null, mix('#6fa8dc', '#1f4f86', night), mix('#b9765c', '#5a2f24', night), mix('#4b5568', '#1b2433', night)]
      const matC = matTint.map((tc) => (tc ? mix(c[L.key], tc, 0.26) : c[L.key]))
      // bodies and roofs
      for (const b of list) {
        const gr = ss(p * 1.3 - b.delay), h = b.full * (0.3 + 0.7 * gr), top = base - h, x = b.x + ox
        b.h = h; b.gr = gr
        g.globalAlpha = L.body; g.fillStyle = matC[b.mat]
        if (b.style === 1) {  // stepped: a wide base and a narrower top tier
          g.fillRect(x, base - h * 0.72, b.w, h * 0.72 + 10)
          g.fillRect(x + b.w * 0.19, top, b.w * 0.62, h * 0.28 + 1)
        } else if (b.style === 2) {  // slanted roof
          g.beginPath(); g.moveTo(x, base + 10); g.lineTo(x, top); g.lineTo(x + b.w, top + h * 0.14); g.lineTo(x + b.w, base + 10); g.fill()
        } else g.fillRect(x, top, b.w, h + 10)
        if (gr > 0.3) {
          if (b.style === 1) { facade(x, base - h * 0.72, b.w, h * 0.72 + 10, b.mat); facade(x + b.w * 0.19, top, b.w * 0.62, h * 0.28 + 1, b.mat) }
          else if (b.style === 2) facade(x, top + h * 0.14, b.w, h * 0.86 + 10, b.mat)
          else facade(x, top, b.w, h + 10, b.mat)
        }
        if (li === 2 && gr > 0.6) {  // a lit shopfront with a striped awning at the foot of each near building
          const sh = rnd(b.x * 0.37 + 9)
          g.globalAlpha = 0.14 + 0.4 * night; g.fillStyle = c.warm; g.fillRect(x + 3, base - 11, b.w - 6, 9)
          g.globalAlpha = 0.5; g.fillStyle = '#0b1a2b'; g.fillRect(x + b.w * 0.5 - 1.5, base - 11, 3, 9)
          g.globalAlpha = 0.4; for (let dx = x + 3 + 9; dx < x + b.w - 8; dx += 9) if (Math.abs(dx - (x + b.w * 0.5)) > 4) g.fillRect(dx, base - 11, 1, 9)  // shop window frames
          g.globalAlpha = 0.75 - 0.2 * night; g.fillStyle = NEON[Math.floor(sh * 4)]; g.fillRect(x + 3, base - 14, b.w - 6, 3)
          g.globalAlpha = 0.3; g.fillStyle = '#ffffff'; for (let sx2 = x + 3; sx2 < x + b.w - 7; sx2 += 8) g.fillRect(sx2, base - 14, 4, 3)
          if (night > 0.05 && qlv >= 1) { g.globalAlpha = night * 0.4; g.drawImage(glow.current.warm, x + b.w * 0.5 - b.w * 0.55, base - 24, b.w * 1.1, 26) }
        }
        if (snowCap > 0.02 && gr > 0.5) {  // winter: a white cap of snow on each roof
          g.globalAlpha = Math.min(1, L.body * 1.25) * snowCap; g.fillStyle = mix('#ffffff', '#c9d9ee', night * 0.5)
          g.fillRect(x - 1, (b.style === 1 ? base - h * 0.72 : top) - 1, b.w + 2, 2.4 * snowCap)
          if (b.style === 1) g.fillRect(x + b.w * 0.19 - 1, top - 1, b.w * 0.62 + 2, 2.4 * snowCap)
        }
        if (b.style === 3) {  // spire with a light at the tip
          const len = (10 + ws * 1.6) * gr
          g.fillRect(x + b.w / 2 - 0.5, top - len, 1, len)
          if (li === 2 && gr > 0.9) {
            const pulse = still ? 0 : Math.max(0, Math.sin(t / 900 + x)) ** 3
            if (pulse > 0.02) { g.globalAlpha = 0.9 * pulse; g.fillStyle = boost > 0.5 ? '#fbbf24' : '#f43f5e'; g.beginPath(); g.arc(x + b.w / 2, top - len - 2, 2, 0, 7); g.fill() }
          }
        } else if (b.style === 4 && gr > 0.9) {  // rooftop water tank
          g.fillRect(x + b.w * 0.25, top - 8, b.w * 0.3, 5)
          g.fillRect(x + b.w * 0.27, top - 3, 1.5, 3); g.fillRect(x + b.w * 0.5, top - 3, 1.5, 3)
        } else if (b.style === 0 && gr > 0.9 && li > 0) {  // plain roofs: air-conditioning units, and sometimes an antenna with a blinking light
          const rr = rnd(b.x * 0.19 + 3)
          g.globalAlpha = L.body; g.fillStyle = mix(c[L.key], '#000000', 0.25)
          g.fillRect(x + b.w * 0.15, top - 4, b.w * 0.22, 4); g.fillRect(x + b.w * 0.45, top - 3, b.w * 0.14, 3)
          if (rr > 0.5) {
            g.fillRect(x + b.w * 0.8, top - 14, 1, 14); g.fillRect(x + b.w * 0.8 - 3, top - 11, 7, 1)
            if (li === 2 && rr > 0.7 && !still && (t / 1300 + rr * 7) % 1 < 0.14) { g.globalAlpha = 0.9; g.fillStyle = '#f43f5e'; g.beginPath(); g.arc(x + b.w * 0.8 + 0.5, top - 15, 1.6, 0, 7); g.fill() }
          }
        }
        if (b.sign && gr > 0.92) {  // rooftop billboard: a dim panel by day, glowing and flickering neon at night
          const sx = x + b.w / 2 - b.sign.w / 2, sy = top - 15, fl = still ? 1 : (t / (900 + b.x * 3)) % 1 < 0.04 ? 0.25 : 1
          g.globalAlpha = L.body; g.fillStyle = c[L.key]; g.fillRect(sx + 2, sy + 9, 1, 6); g.fillRect(sx + b.sign.w - 3, sy + 9, 1, 6)
          g.globalAlpha = 0.16 * night * fl; g.fillStyle = b.sign.col; g.fillRect(sx - 3, sy - 3, b.sign.w + 6, 15)
          g.globalAlpha = (0.4 + 0.55 * night * fl) * L.body / 0.72; g.fillRect(sx, sy, b.sign.w, 9)
          if (b.sign.w >= 16) {  // the sign shows a short word, fading from one to the next ("WIN!" when the day is done)
            const q0 = still ? 0 : t / 4200 + b.x * 0.013, wd = p >= 0.99 ? 'WIN!' : WORDS[Math.floor(q0) % WORDS.length]
            g.globalAlpha = 0.92 * (still ? 1 : ss((q0 % 1) * 5) * ss((1 - (q0 % 1)) * 5)); g.fillStyle = '#ffffff'
            g.font = '700 6.5px system-ui,sans-serif'; g.textAlign = 'center'; g.fillText(wd, sx + b.sign.w / 2, sy + 6.8, b.sign.w - 4)
          } else { g.globalAlpha = 0.55; g.fillStyle = '#ffffff'; g.fillRect(sx + 3, sy + 2.5, b.sign.w - 6, 1); g.fillRect(sx + 3, sy + 5.2, (b.sign.w - 6) * 0.55, 1) }
        }
        g.globalAlpha = L.body * 0.35; g.fillStyle = c.edge; g.fillRect(x, top, 1, h)  // a thin highlight on the lit edge
        if (b.smoke >= 0 && gr > 0.5) {  // a chimney with soft smoke curling up and drifting
          const cx = x + b.w * (0.6 + 0.25 * b.smoke), ty = b.style === 1 ? top : top
          g.globalAlpha = L.body; g.fillStyle = c[L.key]; g.fillRect(cx - 1.5, ty - 6, 3, 6)
          g.fillStyle = mix('#ffffff', '#9fb3cc', night)
          for (let j = 0; j < 5; j++) {
            const u = still ? j / 5 : ((t / 5200 + j / 5 + b.smoke) % 1)
            g.globalAlpha = Math.min(1, u * 8) * (1 - u) * (0.4 - 0.1 * night) * (li === 2 ? 1 : 0.75) * ss((gr - 0.5) / 0.4)
            g.beginPath(); g.arc(cx + Math.sin(u * 5 + j + b.smoke * 9) * 3 * u + u * u * (22 + 46 * wn), ty - 8 - (1 - (1 - u) ** 2) * 42, 2.6 + u * 8.5, 0, 7); g.fill()
          }
        }
      }
      if (qlv >= 1) {  // the glass panes (dark or sky-tinted even when unlit): all of a building's panes in one path, so it costs one fill
        g.fillStyle = glassC; g.globalAlpha = L.body * (0.55 - 0.15 * night)
        for (const b of list) {
          const x = b.x + ox, top = base - b.h, stepH = b.style === 1 ? b.h * 0.72 : b.h
          g.beginPath()
          for (let r = 0; r < b.rows; r++) {
            const wy = base - (li === 2 ? 20 : 6) - ws - r * (ws + 5)
            if (wy < top + 6) break
            const upper = b.style === 1 && base - wy > stepH
            for (let cc = 0; cc < b.cols; cc++) {
              const wx = x + b.pad + cc * (ws + 3)
              if (upper && (wx < x + b.w * 0.19 + 2 || wx + ws > x + b.w * 0.81 - 2)) continue
              if (b.style === 2 && wy < top + b.h * 0.14 * ((wx - x) / b.w) + 6) continue
              g.rect(wx, wy, ws - 2, ws)
            }
          }
          g.fill()
        }
      }
      // windows: each is lit once progress passes its own fixed rank, fading in smoothly
      const sweep = (t / 7000) % 1.4 - 0.2
      for (const b of list) {
        const x = b.x + ox, top = base - b.h, stepH = b.style === 1 ? b.h * 0.72 : b.h
        for (let r = 0; r < b.rows; r++) {
          const wy = base - (li === 2 ? 20 : 6) - ws - r * (ws + 5)
          if (wy < top + 6) break
          const upper = b.style === 1 && base - wy > stepH
          for (let cc = 0; cc < b.cols; cc++) {
            const wx = x + b.pad + cc * (ws + 3)
            if (upper && (wx < x + b.w * 0.19 + 2 || wx + ws > x + b.w * 0.81 - 2)) continue
            if (b.style === 2 && wy < top + b.h * 0.14 * ((wx - x) / b.w) + 6) continue
            if (li === 2 && qlv >= 2) { g.globalAlpha = 0.22; g.fillStyle = '#000'; g.fillRect(wx + (ws - 2) / 2, wy, 1, ws) }  // window frame
            const n = r * b.cols + cc, k = b.ks[n], u = ss((p - k) / 0.1)
            if (u <= 0.01) continue
            let a = L.win * u * (1 + 0.7 * gloomNow)  // more rooms are lit when it is grey outside
            if (!still && b.ph[n] > 0.85) {  // a few rooms dim now and then, like someone switching a light off
              const q = Math.sin(t / (1500 + b.ph[n] * 3000) + b.ph[n] * 90)
              if (q > 0.6) a *= 1 - 0.8 * ss((q - 0.6) / 0.25)
            }
            if (boost > 0) a += boost * 0.5 * Math.max(0, 1 - Math.abs(wx / W - sweep) * 7)  // when the day is done, a wave of light runs across
            if (night > 0.05 && li > 0 && a > 0.1 && b.ph[n] < 0.55 && (qlv >= 2 || (qlv === 1 && li === 2))) {  // soft halo around lit windows at night
              const sz = ws * 3.4
              g.globalAlpha = Math.min(1, a * night * (li === 2 ? 0.55 : 0.4))
              g.drawImage(k < 0.3 ? glow.current.warm : glow.current.acc, wx + (ws - 2) / 2 - sz / 2, wy + ws / 2 - sz / 2, sz, sz)
            }
            const blind = li > 0 && k > 0.62 && k < 0.74, wh = blind ? ws * 0.55 : ws
            if (k > 0.945 && !still) { g.globalAlpha = Math.min(1, a) * (0.55 + 0.45 * Math.sin(t / 120 + b.ph[n] * 60)); g.fillStyle = '#93c5fd' }  // a TV flickering in the room
            else { g.globalAlpha = a > 1 ? 1 : a; g.fillStyle = k > 0.92 ? '#dbeafe' : k < 0.3 ? c.warm : c.win }
            g.fillRect(wx, wy, ws - 2, wh)
            if (blind) { g.globalAlpha = Math.min(1, a) * 0.3; g.fillStyle = '#d9c9a0'; g.fillRect(wx, wy + wh, ws - 2, ws - wh) }  // blinds pulled half down
          }
        }
      }
    }

    const draw = (t, dt = 0) => {
      const { pct: target, dark } = live.current
      // eased by elapsed time, so it feels the same at any frame rate
      shown += (target / 100 - shown) * (still ? 1 : 1 - Math.exp(-dt / 600))
      night += ((dark ? 1 : 0) - night) * (still ? 1 : 1 - Math.exp(-dt / 250))
      if (Math.abs(night - (dark ? 1 : 0)) < 0.002) night = dark ? 1 : 0
      mx += (tx - mx) * (still ? 0 : 1 - Math.exp(-dt / 300))
      if (!still && dt > 0) step(t, Math.min(dt, 100) / 1000)
      if (!still && target >= 100 && prevTarget < 100) { fw.until = t + 9000; fw.next = t + 200; fest.start = t; fest.until = t + 9000 }  // all done: fireworks at night, a rainbow with balloons and confetti by day
      prevTarget = target
      const c = {}
      for (const k in COLS.dark) c[k] = mix(COLS.light[k], COLS.dark[k], night)
      c.win = `rgb(${ac.current})`
      const boost = still ? 0 : ss((shown - 0.97) / 0.03)
      g.globalCompositeOperation = 'source-over'
      g.clearRect(0, 0, W, H)

      // weather: ease each kind toward its target
      const wk = still ? 'clear' : live.current.weather === 'random' ? WEATHER_PICKS[Math.floor(rnd(Math.floor(Date.now() / 1200000) + 77) * 6)] : live.current.weather
      const wEase = 1 - Math.exp(-dt / 1500)
      wr += ((wk === 'rain' ? 1 : 0) - wr) * wEase; wsn += ((wk === 'snow' ? 1 : 0) - wsn) * wEase; wf += ((wk === 'fog' ? 1 : 0) - wf) * wEase
      const gloom = Math.min(1, wr * 0.75 + wsn * 0.4 + wf * 0.5)
      gloomNow = gloom
      // wind eases between calm, breeze and windy; wph is a clock that runs faster in wind, so clouds speed up without jumping
      wn += ((WIND[live.current.wind] ?? 0) - wn) * (still ? 1 : 1 - Math.exp(-dt / 1200)); wph += Math.min(dt, 100) / 1000 * (1 + 2.5 * wn)
      // season (by the calendar, or chosen): the old season's falling things fade out before the new one's fade in; winter puts snow on the roofs
      const sT = live.current.season === 'auto' ? SEASON_BY_MONTH[new Date().getMonth()] : live.current.season, sEase = still ? 1 : 1 - Math.exp(-dt / 700)
      if (sT !== sKind) { sPart += (0 - sPart) * sEase; if (sPart < 0.03) sKind = sT } else sPart += (1 - sPart) * sEase
      snowCap += ((sT === 'winter' ? 1 : 0) - snowCap) * (still ? 1 : 1 - Math.exp(-dt / 900))

      // --- sky, following the real clock (dawn and dusk glow, dim at night) ---
      todAmt += ((live.current.tod ? 1 : 0) - todAmt) * (still ? 1 : 1 - Math.exp(-dt / 700))
      const now = new Date(), hrs = now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600
      const sk = skyAt(hrs).map((v, j) => DAY[j] + (v - DAY[j]) * todAmt).map(Math.round)
      const cn = Math.max(0, Math.min(1, (150 - (sk[0] + sk[1] + sk[2]) / 3) / 110))  // 0 in daylight, 1 in the middle of the night
      const dusk = Math.max(0, Math.min(1, (sk[3] - sk[5] - 30) / 150))                  // how orange the horizon is
      if (night < 0.99) {
        const sky = g.createLinearGradient(0, 0, 0, H * 0.8)
        sky.addColorStop(0, `rgba(${sk[0]},${sk[1]},${sk[2]},${0.55 * (1 - 0.55 * cn)})`)
        sky.addColorStop(0.7, `rgba(${sk[3]},${sk[4]},${sk[5]},${0.32 * (1 - 0.5 * cn)})`); sky.addColorStop(1, `rgba(${sk[3]},${sk[4]},${sk[5]},0)`)
        g.globalAlpha = (1 - night) * (1 - 0.45 * gloom); g.fillStyle = sky; g.fillRect(0, 0, W, H)
      }
      if (night > 0.01 && dusk > 0.02) {  // the dusk or dawn glow also shows with the dark theme
        const hz = g.createLinearGradient(0, H * 0.3, 0, H)
        hz.addColorStop(0, `rgba(${sk[3]},${sk[4]},${sk[5]},0)`); hz.addColorStop(1, `rgba(${sk[3]},${sk[4]},${sk[5]},.4)`)
        g.globalAlpha = night * dusk * 0.8; g.fillStyle = hz; g.fillRect(0, H * 0.3, W, H * 0.7)
      }
      if (gloom > 0.02) {  // overcast: a grey veil over the sky
        g.globalAlpha = 0.17 * gloom; g.fillStyle = mix('#7b8da3', '#0b1a2b', night); g.fillRect(0, 0, W, H * 0.8)
      }
      g.fillStyle = mix(mix('#ffffff', '#7f9cc4', night), mix('#8995a6', '#46556b', night), wr * 0.85)  // clouds drift all the time: white by day, dim blue-grey at night, heavy grey in rain
      for (let i = 0; i < 7; i++) {
        const cw = 90 + rnd(i + 300) * 110, cy = H * (0.06 + rnd(i + 400) * 0.36)
        const cx = ((rnd(i + 500) * (W + 400) + (still ? 0 : wph) * (8 + rnd(i + 600) * 10)) % (W + 400)) - 200
        g.globalAlpha = Math.min(1, (0.35 + rnd(i + 700) * 0.25) * (1 - 0.5 * night) + 0.2 * wr)
        for (const [dx, dy, r] of [[0, 0, 0.32], [-0.3, 0.06, 0.22], [0.3, 0.05, 0.25], [0.08, -0.12, 0.24]]) {
          g.beginPath(); g.ellipse(cx + dx * cw, cy + dy * cw, r * cw, r * cw * 0.6, 0, 0, 7); g.fill()
        }
      }
      if (night > 0.01) {  // stars fade in at night
        g.fillStyle = c.star
        for (let i = 0; i < 60; i++) {
          g.globalAlpha = night * (0.25 + 0.5 * (still ? 0.6 : 0.5 + 0.5 * Math.sin(t / 900 + i * 2.3)))
          g.fillRect(rnd(i) * W, rnd(i + 200) * H * 0.5, 1.5, 1.5)
        }
      }
      // northern lights: slow green and violet curtains high in the night sky, only when it is clear; they come and go
      const auT = night * (1 - gloom) * (0.88 + 0.12 * Math.sin(t / 20000))  // always there on clear nights, breathing a little
      au += (auT - au) * (still ? 1 : 1 - Math.exp(-dt / 1200))
      // when the colours change, the old ones fade out while the new ones fade in
      if (live.current.aurora !== auCur) { auPrev = auCur; auCur = live.current.aurora; auX = still ? 1 : 0 }
      auX += (1 - auX) * (still ? 1 : 1 - Math.exp(-dt / 350)); if (auX > 0.995) auX = 1
      if (au > 0.01) {
        if (t >= auNext || t < auNext - 5000) {  // the curtains move slowly, so the small scratch picture is redrawn about ten times a second and reused in between
          auNext = t + 90
          auG.clearRect(0, 0, auCv.width, auCv.height); auG.globalCompositeOperation = 'lighter'
          const skyOf = (id) => (AURORA_THEMES.find((a) => a.id === id) || AURORA_THEMES[0]).sky
          for (let k = 0; k < 3; k++) {
          const tt = still ? 0 : t, by = H * (0.14 + 0.08 * k)
          const layers = auX < 1 ? [[strip(skyOf(auPrev)[k]), 1 - auX], [strip(skyOf(auCur)[k]), auX]] : [[strip(skyOf(auCur)[k]), 1]]
          for (let x = -10; x < W + 10; x += 10) {
            const y = by + Math.sin(x / W * 3 + tt / 9000 * (1 + k * 0.3) + k * 2) * H * 0.04 + Math.sin(x / 130 + tt / 5000) * 8
            const hh = H * (0.15 + 0.06 * Math.sin(x / 90 + tt / 4000 + k))
            const a0 = au * 0.36 * (0.3 + 0.7 * Math.sin(x / 170 + tt / 7000 + k * 1.7) ** 2)
            for (const [sprite, wgt] of layers) { auG.globalAlpha = a0 * wgt; auG.drawImage(sprite, x * AUQ, (y - hh) * AUQ, 26 * AUQ, hh * AUQ) }
          }
          }
        }
        g.globalCompositeOperation = 'lighter'; g.globalAlpha = 1
        g.drawImage(auCv, 0, 0, auCv.width / AUQ, auCv.height / AUQ)
        g.globalCompositeOperation = 'source-over'
      }
      if (!still) {
        // a shooting star now and then, at night
        const s1 = t / 14000, f = s1 - Math.floor(s1)
        if (night > 0.4 && f < 0.05) {
          const u = f / 0.05, cyc = Math.floor(s1)
          const hx = W * (0.25 + 0.6 * rnd(cyc + 1000)) - u * 260, hy = H * (0.04 + 0.12 * rnd(cyc + 1100)) + u * 130
          const tail = g.createLinearGradient(hx + 70, hy - 35, hx, hy)
          tail.addColorStop(0, 'rgba(226,232,240,0)'); tail.addColorStop(1, 'rgba(255,255,255,1)')
          g.globalAlpha = night * ss(u * 5) * (1 - u * u); g.strokeStyle = tail; g.lineWidth = 1.5
          g.beginPath(); g.moveTo(hx + 70, hy - 35); g.lineTo(hx, hy); g.stroke()
        }
        // a plane crossing every so often, with a trail (and blinking lights at night)
        const pc = t / 50000, pf = pc - Math.floor(pc)
        if (pf < 0.4) {
          const u = pf / 0.4, dir = Math.floor(pc) % 2 ? -1 : 1
          const px = dir > 0 ? -40 + u * (W + 80) : W + 40 - u * (W + 80), py = H * 0.13 + u * 14 + (Math.floor(pc) % 3) * 22
          const fa = ss(u * 8) * ss((1 - u) * 8)
          const tr = g.createLinearGradient(px - dir * 90, 0, px, 0)
          tr.addColorStop(0, 'rgba(255,255,255,0)'); tr.addColorStop(1, 'rgba(255,255,255,.7)')
          g.globalAlpha = fa * 0.4; g.fillStyle = tr; g.fillRect(Math.min(px, px - dir * 90), py - 0.5, 90, 1)
          g.globalAlpha = fa; g.fillStyle = mix('#64748b', '#e2e8f0', night); g.fillRect(px - 2, py - 1, 5, 2)
          if (night > 0.3 && t % 1100 < 140) { g.globalAlpha = fa * night; g.fillStyle = '#f43f5e'; g.fillRect(px - 2, py - 2, 2, 2) }
        }
        // a small flock of birds by day
        const bc = t / 75000, bf = bc - Math.floor(bc)
        if (night < 0.98 && bf < 0.5) {
          const u = bf / 0.5
          g.strokeStyle = '#475569'; g.lineWidth = 1.3
          for (let i = 0; i < 5; i++) {
            const bx = -30 + u * (W + 60) - i * 26, by = H * 0.2 + Math.sin(u * 6 + i) * 10 + i * 8, fl = Math.sin(t / 180 + i * 1.7) * 3
            g.globalAlpha = 0.6 * (1 - night) * ss(u * 8) * ss((1 - u) * 8)
            g.beginPath(); g.moveTo(bx - 5, by - fl); g.lineTo(bx, by); g.lineTo(bx + 5, by - fl); g.stroke()
          }
        }
      }

      // rainbow (behind the buildings), part of the daytime celebration
      if (!still && fest.start && t >= fest.start) {
        const ra = ss((t - fest.start) / 1200) * (1 - ss((t - fest.until) / 2500)) * (1 - night)
        if (ra > 0.01) {
          const R = Math.min(W * 0.46, H * 0.78), bw = R * 0.028
          g.lineWidth = bw + 0.6
          for (let i = 0; i < 7; i++) { g.strokeStyle = RAINBOW[i]; g.globalAlpha = 0.42 * ra; g.beginPath(); g.arc(W * 0.5, H - ROAD, R - i * bw, Math.PI, 0); g.stroke() }
        }
      }
      // fireworks (behind the buildings): each burst expands straight into a shape (heart, star, trophy, check, rocket)
      if (!still && (t < fw.until || fw.rockets.length || fw.bursts.length || fw.flashes.length)) {
        const sec = Math.min(dt, 100) / 1000, nf = night
        if (t < fw.until && t >= fw.next && night > 0.35) {
          { const ty = H * (0.2 + 0.22 * Math.random()); fw.rockets.push({ x: W * (0.15 + 0.7 * Math.random()), y: H - ROAD, ty, vy: -Math.sqrt(2 * 420 * (H - ROAD - ty)), hist: [] }) }  // launch speed chosen so gravity brings it to a stop at ty
          fw.next = t + 700 + Math.random() * 600
        }
        g.globalCompositeOperation = 'lighter'
        g.lineCap = 'round'
        for (let i = fw.rockets.length - 1; i >= 0; i--) {
          const r = fw.rockets[i]
          r.hist.push(r.x, r.y); if (r.hist.length > 20) r.hist.splice(0, 2)
          r.vy += 420 * sec; r.y += r.vy * sec  // gravity (420 px/s²) slows it on the way up
          r.x += Math.sin(t / 90 + i) * 0.25
          g.strokeStyle = '#fde68a'; g.lineWidth = 1.5
          for (let k = 2; k < r.hist.length; k += 2) { g.globalAlpha = 0.7 * nf * (k / r.hist.length); g.beginPath(); g.moveTo(r.hist[k - 2], r.hist[k - 1]); g.lineTo(r.hist[k], r.hist[k + 1]); g.stroke() }
          g.globalAlpha = nf; g.drawImage(sp('253,230,138'), r.x - 4, r.y - 4, 8, 8)
          if (r.vy >= -12) {  // burst at the top of the arc: the lights start expanding into the next shape at once
            if (!fw.bag.length) fw.bag = [...SHAPES].sort(() => Math.random() - 0.5)
            const kind = fw.bag.pop()
            fw.bursts.push({ x: r.x, y: r.y, age: 0, rgb: SHAPE_RGB[kind], R: Math.max(70, Math.min(130, Math.min(W, H) * 0.16)), held: 0,
              pts: shapePts(kind).map((q) => ({ tx: q[0], ty: q[1], ph: Math.random() * 6.3, sz: 0.7 + Math.random() * 0.6, dl: Math.random() * 0.06 })) })
            fw.flashes.push({ x: r.x, y: r.y, age: 0, rgb: SHAPE_RGB[kind] })
            fw.rockets.splice(i, 1)
          }
        }
        for (let i = fw.flashes.length - 1; i >= 0; i--) {
          const f = fw.flashes[i]; f.age += sec
          if (f.age > 0.35) { fw.flashes.splice(i, 1); continue }
          const sz = 120 + f.age * 260; g.globalAlpha = 0.5 * (1 - f.age / 0.35) * nf
          g.drawImage(sp(f.rgb), f.x - sz / 2, f.y - sz / 2, sz, sz)
        }
        for (let i = fw.bursts.length - 1; i >= 0; i--) {
          const b = fw.bursts[i]; b.age += sec
          if (b.age > FW_EXP + FW_HOLD + FW_FALL) { fw.bursts.splice(i, 1); continue }
          const held = b.age > FW_EXP && b.age < FW_EXP + FW_HOLD + 0.3
          if (b.age > 0.5 && held) { const sz = b.R * 2.9; g.globalAlpha = 0.12 * nf; g.drawImage(sp(b.rgb), b.x - sz / 2, b.y - sz / 2, sz, sz) }  // a faint glow behind the shape
          g.strokeStyle = `rgb(${b.rgb})`; g.lineWidth = 1.1
          for (const p of b.pts) {
            posOf(b, p, b.age, pa)
            if (pa[2] <= 0.01) continue
            posOf(b, p, Math.max(0, b.age - 0.05), pb)
            g.globalAlpha = 0.55 * pa[2] * nf; g.beginPath(); g.moveTo(pb[0], pb[1]); g.lineTo(pa[0], pa[1]); g.stroke()  // a short trail
            const tw = held ? 0.75 + 0.25 * Math.sin(t / 180 + p.ph * 3) : 1, sz = 7 + 4 * p.sz
            g.globalAlpha = pa[2] * tw * nf; g.drawImage(sp(b.rgb), pa[0] - sz / 2, pa[1] - sz / 2, sz, sz)
            g.globalAlpha = pa[2] * tw * 0.9 * nf; g.fillStyle = '#fff'; g.fillRect(pa[0] - 0.8, pa[1] - 0.8, 1.6, 1.6)
          }
        }
        g.globalCompositeOperation = 'source-over'
      }

      // distant hills on the horizon, fading into the haze behind the far towers
      for (let k = 0; k < 2; k++) {
        g.fillStyle = mix(mix('#a9bdd6', '#243f5f', night), mix('#8fa6c2', '#1b3350', night), k); g.globalAlpha = (0.3 + 0.12 * k) * (1 - 0.3 * gloom)
        g.beginPath(); g.moveTo(0, H)
        for (let hx2 = 0; hx2 <= W + 24; hx2 += 24) g.lineTo(hx2 - mx * (3 + 4 * k), H * 0.68 + k * 22 - (Math.sin(hx2 / (170 - k * 40) + k * 2.1) * 26 + Math.sin(hx2 / (63 + k * 11) + k) * 9 + 30))
        g.lineTo(W + 24, H); g.closePath(); g.fill()
      }
      // --- city ---
      const gl = g.createLinearGradient(0, H, 0, H * 0.45)
      gl.addColorStop(0, `rgba(${ac.current},${0.03 + 0.1 * shown})`); gl.addColorStop(1, `rgba(${ac.current},0)`)
      g.globalAlpha = 1; g.fillStyle = gl; g.fillRect(0, H * 0.45, W, H * 0.55)
      const haze = g.createLinearGradient(0, H * 0.5, 0, H)  // distance haze: the far towers fade into the air
      haze.addColorStop(0, clear(c.haze)); haze.addColorStop(1, c.haze)
      for (let li = 0; li < 3; li++) {
        drawLayer(li, shown, t, c, -mx * LAYERS[li].par, boost)
        if (li < 2) { g.globalAlpha = 0.3; g.fillStyle = haze; g.fillRect(0, H * 0.5, W, H * 0.5) }
      }

      // crane on the last tower, until it is finished
      const nb = bld[2], cb = nb[nb.crane]
      if (cb) {
        const ca = 1 - ss((cb.gr - 0.88) / 0.12)
        if (ca > 0.02) {
          const cx = cb.x - mx * LAYERS[2].par + cb.w * 0.3, top = H - ROAD - cb.h, mh = 58
          const jx = cx + 58 * Math.cos(still ? 1 : t / 5200 + 1), cable = 14 + (still ? 0 : 8 * Math.sin(t / 2300))
          if (!still && dt > 0) {  // the payload is a damped pendulum driven by the jib tip's acceleration: s'' = -(g/L)s - c s' - a
            const s2 = Math.min(dt, 100) / 1000, vx = (jx - cr.pjx) / s2, ax = (vx - cr.pvx) / s2
            if (cr.pjx) { cr.v += (-(300 / (cable + 8)) * cr.s - 0.9 * cr.v - Math.max(-60, Math.min(60, ax))) * s2; cr.s = Math.max(-9, Math.min(9, cr.s + cr.v * s2)) }
            cr.pjx = jx; cr.pvx = vx
          }
          const hx = jx + cr.s
          g.globalAlpha = ca * 0.85; g.fillStyle = g.strokeStyle = '#f59e0b'; g.lineWidth = 2
          g.fillRect(cx - 1, top - mh, 2, mh)
          g.beginPath(); g.moveTo(cx - (jx - cx) * 0.3, top - mh); g.lineTo(jx, top - mh); g.stroke()
          g.lineWidth = 1; g.globalAlpha = ca * 0.6
          g.beginPath(); g.moveTo(jx, top - mh); g.lineTo(hx, top - mh + cable); g.stroke()
          g.fillRect(hx - 2, top - mh + cable, 4, 3)
          if (!still) { g.globalAlpha = ca * Math.max(0, Math.sin(t / 700)) ** 3; g.fillStyle = '#f43f5e'; g.beginPath(); g.arc(cx, top - mh - 3, 2, 0, 7); g.fill() }
        }
      }

      // aircraft: a hot-air balloon drifts across by day; at night a helicopter sweeps a searchlight over the rooftops
      if (!still) {
        const bc = wph / 80, bf = bc - Math.floor(bc)
        if (bf < 0.75 && night < 0.95) {
          const u = bf / 0.75, bdir = Math.floor(bc) % 2 ? -1 : 1, bx = bdir > 0 ? -40 + u * (W + 80) : W + 40 - u * (W + 80), by = H * 0.3 + Math.sin(u * 9) * 7 + (Math.floor(bc) % 3) * 16
          const ba = ss(u * 8) * ss((1 - u) * 8) * (1 - night) * (1 - 0.5 * gloom), r = 15
          if (ba > 0.02) {
            g.save(); g.translate(bx, by); g.rotate(Math.sin(wph / 2.2) * 0.05 + wn * 0.08 * bdir); g.globalAlpha = ba
            g.save(); g.beginPath(); g.ellipse(0, 0, r * 0.9, r * 1.05, 0, 0, 7); g.moveTo(-r * 0.55, r * 0.8); g.lineTo(-4, r * 1.55); g.lineTo(4, r * 1.55); g.lineTo(r * 0.55, r * 0.8); g.closePath(); g.clip()
            const bands = ['#ef4444', '#f59e0b', '#ffffff', '#3b82f6', '#22c55e']
            for (let i = 0; i < 5; i++) { g.fillStyle = bands[i]; g.fillRect(-r + i * (2 * r) / 5, -r * 1.1, (2 * r) / 5 + 0.6, r * 2.8) }
            g.globalAlpha = ba * 0.22; g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(-r * 0.3, -r * 0.3, r * 0.22, r * 0.5, 0.3, 0, 7); g.fill()
            g.restore()
            g.globalAlpha = ba * 0.8; g.strokeStyle = '#475569'; g.lineWidth = 0.7
            g.beginPath(); g.moveTo(-4, r * 1.55); g.lineTo(-3.5, r * 1.95); g.moveTo(4, r * 1.55); g.lineTo(3.5, r * 1.95); g.stroke()
            g.globalAlpha = ba; g.fillStyle = '#92400e'; g.fillRect(-4, r * 1.95, 8, 5.5)
            const fk = 0.75 + 0.25 * Math.sin(t / 90)
            g.globalAlpha = ba * 0.9 * fk; g.fillStyle = '#fb923c'; g.beginPath(); g.arc(0, r * 1.5, 1.7 * fk, 0, 7); g.fill()
            g.restore()
          }
        }
        const hc = wph / 70, hf = hc - Math.floor(hc)
        if (night > 0.4 && hf < 0.4) {
          const u = hf / 0.4, hd = Math.floor(hc) % 2 ? -1 : 1, hx = hd > 0 ? -50 + u * (W + 100) : W + 50 - u * (W + 100), hy = H * 0.22 + Math.sin(u * 6) * 8
          const fa = ss(u * 8) * ss((1 - u) * 8) * night * (1 - 0.6 * gloom)
          if (fa > 0.02) {
            const tgx = hx + Math.sin(wph / 1.6) * Math.min(170, W * 0.14) + hd * 40, tgy = H - ROAD - H * 0.05  // where the beam lands: it swings side to side
            g.globalCompositeOperation = 'lighter'
            const bm = g.createLinearGradient(hx, hy + 4, tgx, tgy)
            bm.addColorStop(0, 'rgba(255,248,215,.6)'); bm.addColorStop(1, 'rgba(255,248,215,0)')
            g.globalAlpha = fa * 0.4; g.fillStyle = bm
            g.beginPath(); g.moveTo(hx, hy + 4); g.lineTo(tgx - 24, tgy); g.lineTo(tgx + 24, tgy); g.closePath(); g.fill()
            g.globalAlpha = fa * 0.45; g.drawImage(sp('255,248,215'), tgx - 30, tgy - 13, 60, 26)  // the pool of light
            g.globalCompositeOperation = 'source-over'
            g.save(); g.translate(hx, hy); g.scale(hd, 1); g.rotate(0.1); g.globalAlpha = fa  // pitched forward, as helicopters fly
            g.fillStyle = '#475569'; g.beginPath(); g.ellipse(0, 0, 11, 5.5, 0, 0, 7); g.fill()
            g.beginPath(); g.moveTo(-8, -2); g.lineTo(-25, -1); g.lineTo(-25, 1.2); g.lineTo(-8, 3); g.closePath(); g.fill()  // tail
            g.fillRect(-26, -7, 2.2, 8)  // tail fin
            g.fillStyle = '#bae6fd'; g.globalAlpha = fa * 0.85; g.beginPath(); g.ellipse(5.5, -1.2, 4.5, 3.2, 0, 0, 7); g.fill()  // cockpit glass
            g.globalAlpha = fa; g.fillStyle = '#64748b'; g.fillRect(-8, 6.6, 16, 1); g.fillRect(-5, 5, 1, 2); g.fillRect(4, 5, 1, 2)  // skids
            g.fillStyle = '#334155'; g.fillRect(-0.7, -8.5, 1.4, 3.4)
            const rl = 24 * Math.abs(Math.cos(t / 40)) + 4  // the main rotor, a blur of spinning blades
            g.strokeStyle = '#cbd5e1'; g.lineWidth = 1.3; g.globalAlpha = fa * 0.8; g.beginPath(); g.moveTo(-rl, -8.7); g.lineTo(rl, -8.7); g.stroke()
            g.globalAlpha = fa * 0.1; g.fillStyle = '#cbd5e1'; g.beginPath(); g.ellipse(0, -8.7, 25, 2.4, 0, 0, 7); g.fill()
            if (t % 1000 < 130) { g.globalAlpha = fa; g.fillStyle = '#ef4444'; g.beginPath(); g.arc(-25, -7.5, 1.7, 0, 7); g.fill() }
            if (t % 1300 < 90) { g.globalAlpha = fa; g.fillStyle = '#ffffff'; g.beginPath(); g.arc(0, 6, 1.6, 0, 7); g.fill() }
            g.restore()
          }
        }
      }
      // river with boats and reflections of the lit windows
      const rv = world.river
      if (rv) {
        const wy = H - ROAD - 22, ww = rv.x1 - rv.x0
        g.save(); g.beginPath(); g.rect(rv.x0, wy, ww, 22); g.clip()
        const wg = g.createLinearGradient(0, wy, 0, H - ROAD)
        wg.addColorStop(0, mix('#8fb8e0', '#1d3f66', night)); wg.addColorStop(1, mix('#6e9bc8', '#0f2a47', night))
        g.globalAlpha = 0.9; g.fillStyle = wg; g.fillRect(rv.x0, wy, ww, 22)
        for (let k = 0, n = Math.round(26 * shown); k < n; k++) {  // window lights reflected as shimmering streaks
          const fl = still ? 1 : 0.6 + 0.4 * Math.sin(t / 500 + k * 2.1)
          g.globalAlpha = 0.5 * fl * (0.25 + 0.75 * night); g.fillStyle = k % 3 === 0 ? c.warm : c.win
          g.fillRect(rv.x0 + 6 + rnd(k + 1200) * (ww - 12), wy + 2 + rnd(k + 1300) * 14, 1.6, 2 + rnd(k + 1400) * 5)
        }
        g.fillStyle = '#ffffff'; g.globalAlpha = 0.22
        for (let k = 0; k < 10; k++) g.fillRect(rv.x0 + ((rnd(k + 1500) * ww + (still ? 0 : t / 1000) * (6 + rnd(k + 1600) * 8)) % ww), wy + 3 + rnd(k + 1700) * 16, 6, 1)
        let sailX = -1e9
        for (let i = 0; i < 2; i++) {  // a sailboat and a small ferry
          const dir = i ? -1 : 1, pos = ((i * 0.5 * ww + (still ? 0 : i === 0 ? wph * 0.5 : t / 1000) * (9 + i * 5)) % (ww + 60)) - 30
          const bx = dir > 0 ? rv.x0 + pos : rv.x1 - pos, by = wy + 15 + i * 3 + (still ? 0 : Math.sin(t / 650 + i * 2) * 0.9)
          if (i === 0) sailX = bx
          g.globalAlpha = 0.3; g.fillStyle = '#ffffff'; g.fillRect(bx - dir * 18, by, 12, 0.8)  // wake
          g.globalAlpha = 0.95; g.fillStyle = mix('#e8eef6', '#8aa0bb', night)
          g.beginPath(); g.moveTo(bx - 7, by - 3); g.lineTo(bx + 7, by - 3); g.lineTo(bx + 5, by); g.lineTo(bx - 5, by); g.closePath(); g.fill()
          if (i === 0) { g.beginPath(); g.moveTo(bx, by - 3); g.lineTo(bx, by - 14); g.lineTo(bx + dir * 7, by - 3); g.closePath(); g.fill() } else g.fillRect(bx - 2, by - 6.5, 5, 3.5)
          g.globalAlpha = 0.2; g.fillRect(bx - 5, by + 1.5, 10, 1.5)  // reflection
          if (night > 0.05) { g.globalAlpha = night * 0.9; g.drawImage(glow.current.warm, bx + dir * 7 - 7, by - 10, 14, 14) }
        }
        g.restore()
        {  // a drawbridge across the river: both leaves lift when the sailboat's mast comes near
          const mid = (rv.x0 + rv.x1) / 2, half = (rv.x1 - rv.x0) / 2, deckY = wy + 5
          const bt = still ? 0 : ss(1 - Math.abs(sailX - mid) / (ww * 0.2 + 28))
          if (still) { bo = bt; bv = 0 } else { const s2 = Math.min(dt, 100) / 1000; bv += (26 * (bt - bo) - 6 * bv) * s2; bo += bv * s2; if (bo < 0) { bo = 0; bv = 0 } }
          const ang = bo * 1.15
          g.lineCap = 'round'; g.strokeStyle = mix('#94a3b8', '#3b4a63', night); g.lineWidth = 2.6; g.globalAlpha = 0.95
          g.beginPath(); g.moveTo(rv.x0, deckY); g.lineTo(rv.x0 + Math.cos(ang) * half, deckY - Math.sin(ang) * half)
          g.moveTo(rv.x1, deckY); g.lineTo(rv.x1 - Math.cos(ang) * half, deckY - Math.sin(ang) * half); g.stroke()
          g.globalAlpha = 0.9; g.fillStyle = mix('#7f90ab', '#1d3552', night); g.fillRect(rv.x0 - 5, wy - 4, 5, 22); g.fillRect(rv.x1, wy - 4, 5, 22)  // the two towers
          const open = bo > 0.1, bl = still ? 1 : 0.5 + 0.5 * Math.sin(t / 220)
          g.fillStyle = open ? '#ef4444' : '#22c55e'; g.globalAlpha = open ? 0.4 + 0.6 * bl : 0.9
          g.beginPath(); g.arc(rv.x0 - 2.5, wy - 6, 1.6, 0, 7); g.arc(rv.x1 + 2.5, wy - 6, 1.6, 0, 7); g.fill()  // red while open, green when closed
        }
        g.globalAlpha = 0.55; g.fillStyle = c.near; g.fillRect(rv.x0 - 3, wy + 4, 3, 18); g.fillRect(rv.x1, wy + 4, 3, 18)  // banks
      }
      // an elevated track with a train now and then
      const ty = H - ROAD - 56
      g.globalAlpha = 0.28 + 0.22 * night; g.fillStyle = mix('#7f90ab', '#0b1a2b', night); g.fillRect(0, ty, W, 2)
      g.globalAlpha = 0.14 + 0.16 * night; for (let x = 30; x < W; x += 110) g.fillRect(x, ty + 2, 1.6, 54)
      const tc = t / 40000, tf = tc - Math.floor(tc)
      if (!still && tf < 0.45) {
        const u = tf / 0.45, dir = Math.floor(tc) % 2 ? -1 : 1, cl = 24, tl = 5 * (cl + 2)
        const x0 = dir > 0 ? -tl + u * (W + tl) : W - u * (W + tl)
        for (let i = 0; i < 5; i++) {
          const cx = x0 + i * (cl + 2)
          g.globalAlpha = 0.95; g.fillStyle = mix('#b9c8dc', '#2b4566', night); g.fillRect(cx, ty - 10, cl, 9)
          g.globalAlpha = 0.9; g.fillStyle = `rgb(${ac.current})`; g.fillRect(cx, ty - 4.5, cl, 1.2)
          g.fillStyle = c.warm; g.globalAlpha = 0.55 + 0.4 * night
          for (let j = 0; j < 4; j++) g.fillRect(cx + 2.5 + j * 5.2, ty - 8.5, 3, 3)
        }
        if (night > 0.05) { g.globalAlpha = night * 0.8; g.drawImage(glow.current.warm, (dir > 0 ? x0 + tl : x0) - 12, ty - 14, 24, 16) }  // headlight
      }
      // pavement and street lamps (they switch on at dusk)
      g.globalAlpha = 0.5; g.fillStyle = mix('#c4d0e0', '#1a3a5c', night); g.fillRect(0, H - ROAD - 2, W, 2)
      g.globalAlpha = 0.18; g.fillStyle = mix('#ffffff', '#6b86a8', night); g.fillRect(0, H - ROAD - 2, W, 0.8)  // kerb edge catching the light
      g.globalAlpha = 0.07; g.fillStyle = '#000'; for (let tj = 5; tj < W; tj += 14) g.fillRect(tj, H - ROAD - 1.2, 0.8, 1.2)  // paving joints
      const lampAmt = Math.max(night, cn, dusk * 0.7)
      for (const lx of world.lamps) {
        g.save(); g.translate(lx, H - ROAD); g.scale(CAR_Z, CAR_Z); g.translate(-lx, -(H - ROAD))
        g.globalAlpha = 0.7; g.fillStyle = mix('#64748b', '#0b1a2b', night * 0.5); g.fillRect(lx, H - ROAD - 17, 1.2, 17); g.fillRect(lx, H - ROAD - 17, 5, 1.2)
        g.globalAlpha = 0.9; g.fillStyle = lampAmt > 0.3 ? '#fff4c2' : '#94a3b8'; g.fillRect(lx + 3, H - ROAD - 16, 3, 1.5)
        if (lampAmt > 0.05) {
          g.globalAlpha = lampAmt * 0.9; g.drawImage(glow.current.warm, lx + 4.5 - 15, H - ROAD - 15 - 15, 30, 30)
          g.globalAlpha = lampAmt * 0.12; g.fillStyle = '#fde68a'; g.beginPath(); g.ellipse(lx + 4.5, H - ROAD, 16, 3, 0, 0, 7); g.fill()
        }
        g.restore()
      }
      {  // trees along the pavement: blossom in spring, green in summer, autumn colours, bare with snow in winter; they sway more in wind
        const sc = Math.max(0.75, Math.min(1.25, H / 760)) * 1.45, base = H - ROAD, ease = still ? 1 : 1 - Math.exp(-dt / 900), dk = night * 0.55
        const tT = sT === 'spring' ? [120, 196, 108] : sT === 'autumn' ? [214, 118, 30] : [34, 150, 70]
        for (let i = 0; i < 3; i++) treeCol[i] += (tT[i] - treeCol[i]) * ease
        leaf += ((sT === 'winter' ? 0 : 1) - leaf) * ease
        const wood = mix('#7c4a21', '#2b1b10', dk), f = 1 - dk * 0.62, sec3 = Math.min(dt, 100) / 1000
        for (const tr of world.trees) {
          const gw = 0.5 + 0.5 * ss(shown * 1.5 - tr.d), s2 = sc * tr.h * gw
          const sway = still ? 0 : Math.sin(wph * 1.4 + tr.ph) * (1 + 3.5 * wn) * s2, th = (tr.pine ? 8 : 13) * s2
          g.globalAlpha = 0.16; g.fillStyle = '#000'; g.beginPath(); g.ellipse(tr.x + 3, base + 1, 10 * s2, 2, 0, 0, 7); g.fill()
          g.globalAlpha = 0.95; g.fillStyle = wood; g.fillRect(tr.x - 1.5 * s2, base - th, 3 * s2, th)
          if (tr.pine) {  // evergreen: three tiers, white tips in winter
            for (let k = 0; k < 3; k++) {
              const w = (13 - k * 3.2) * s2, y0 = base - th - k * 9 * s2, tx = tr.x + sway * (0.4 + k * 0.3)
              g.globalAlpha = 0.95; g.fillStyle = mix('#1f7a3f', '#0b2a1a', dk)
              g.beginPath(); g.moveTo(tr.x - w, y0); g.lineTo(tx, y0 - 14 * s2); g.lineTo(tr.x + w, y0); g.closePath(); g.fill()
              if (snowCap > 0.05) { g.globalAlpha = 0.85 * snowCap; g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(tx - w * 0.45, y0 - 7.7 * s2); g.lineTo(tx, y0 - 14 * s2); g.lineTo(tx + w * 0.45, y0 - 7.7 * s2); g.closePath(); g.fill() }
            }
          } else {
            const cy = base - th - 7 * s2, r = 9.5 * s2, cx = tr.x + sway
            if (leaf < 0.96) {  // bare branches (with a little snow on them in winter)
              g.globalAlpha = 0.9 * (1 - leaf); g.strokeStyle = wood; g.lineWidth = 1.2 * s2; g.beginPath()
              for (const [dx, dy] of BRANCH) { g.moveTo(tr.x, base - th * 0.85); g.lineTo(cx + dx * s2, base - th + (dy + 6) * s2) }
              g.stroke()
              if (snowCap > 0.05) { g.globalAlpha = 0.9 * snowCap * (1 - leaf); g.fillStyle = '#ffffff'; for (const [dx, dy] of BRANCH) g.fillRect(cx + dx * s2 - 1.6, base - th + (dy + 6) * s2 - 1.6, 3.2, 1.8) }
            }
            if (leaf > 0.02) {  // the canopy: three overlapping rounds with a lighter patch
              g.fillStyle = `rgb(${Math.round((treeCol[0] + tr.v * 18) * f)},${Math.round((treeCol[1] - Math.abs(tr.v) * 8) * f)},${Math.round(treeCol[2] * f)})`
              g.globalAlpha = 0.95 * leaf
              g.beginPath(); g.arc(cx, cy, r, 0, 7); g.arc(cx - r * 0.55, cy + r * 0.28, r * 0.72, 0, 7); g.arc(cx + r * 0.55, cy + r * 0.28, r * 0.72, 0, 7); g.fill()
              g.globalAlpha = 0.18 * leaf * (1 - night * 0.6); g.fillStyle = '#ffffff'; g.beginPath(); g.arc(cx - r * 0.25, cy - r * 0.3, r * 0.5, 0, 7); g.fill()
              if (sT === 'spring') { g.fillStyle = '#fbcfe8'; g.globalAlpha = 0.85 * leaf; for (let k = 0; k < 7; k++) { g.beginPath(); g.arc(cx + (rnd(tr.ph * 9 + k) - 0.5) * r * 1.7, cy + (rnd(tr.ph * 7 + k + 5) - 0.5) * r * 1.3, 1.5 * s2 + 0.4, 0, 7); g.fill() } }
            }
            if (!still && (sT === 'autumn' || sT === 'spring') && sPart > 0.3 && leaf > 0.5 && gw > 0.8) {  // now and then a leaf (or petal) lets go of the canopy
              tr.acc = (tr.acc || 0) + sec3 * 0.9 * (0.6 + 0.8 * rnd(tr.ph))
              if (tr.acc >= 1 && shed.length < 140) {
                tr.acc = 0
                shed.push({ x: cx + (Math.random() - 0.5) * r * 1.4, y: cy + r * 0.4 + Math.random() * r * 0.4, vx: 0, vy: 0, vt: 22 + Math.random() * 26, ph: Math.random() * 6.3, rot: Math.random() * 6.3, c: Math.floor(Math.random() * 5), sz: (1.1 + Math.random() * 0.8) * s2 * 1.15, rest: 0, age: 0, kind: sT })
              }
            }
            if (sT === 'autumn') for (let k = 0; k < 5; k++) { g.globalAlpha = 0.7 * sPart; g.fillStyle = LEAF[k % 5]; g.fillRect(tr.x + (rnd(tr.ph * 5 + k) - 0.5) * 22, base + 0.5 + (k % 2) * 2, 2, 1.2) }  // fallen leaves
          }
        }
      }
      for (const pr of world.props) {  // street furniture
        const dkp = night * 0.55
        g.save(); g.translate(pr.x, H - ROAD); g.scale(CAR_Z, CAR_Z); g.globalAlpha = 0.92
        if (pr.kind === 0) {  // bench
          g.fillStyle = mix('#8a5a2b', '#2b1b10', dkp); g.fillRect(-8, -4, 16, 1.6); g.fillRect(-8, -8, 16, 1.2)
          g.fillStyle = mix('#475569', '#1e293b', dkp); g.fillRect(-7, -3, 1, 3); g.fillRect(6, -3, 1, 3)
        } else if (pr.kind === 1) {  // bus shelter with a lit panel
          g.fillStyle = mix('#64748b', '#1e293b', dkp); g.fillRect(-11, -15, 1, 15); g.fillRect(10, -15, 1, 15); g.fillRect(-12, -16, 24, 2)
          g.globalAlpha = 0.18 + 0.35 * night; g.fillStyle = c.warm; g.fillRect(-9, -13, 18, 10)
          g.globalAlpha = 0.9; g.fillStyle = mix('#8a5a2b', '#2b1b10', dkp); g.fillRect(-6, -4, 12, 1.2)
        } else if (pr.kind === 2) {  // litter bin
          g.fillStyle = mix('#475569', '#1e293b', dkp); g.fillRect(-3, -6, 6, 6); g.fillRect(-3.6, -7, 7.2, 1.2)
        } else {  // fire hydrant
          g.fillStyle = '#dc2626'; g.fillRect(-1.5, -5, 3, 5); g.fillRect(-2.3, -6.2, 4.6, 1.4); g.fillRect(-3, -3.5, 6, 1)
        }
        g.restore()
      }
      if (shed.length) {  // leaves and petals in the air: they fall to a terminal speed, flutter, drift with the wind, land, and fade after a few seconds
        const sec3 = Math.min(dt, 100) / 1000, base2 = H - ROAD, dk2 = night * 0.3
        for (let i = shed.length - 1; i >= 0; i--) {
          const q = shed[i]
          if (!q.rest) {
            q.vy += (q.vt - q.vy) * (1 - Math.exp(-sec3 / 0.6)); q.vx += (4 + 55 * wn - q.vx) * (1 - Math.exp(-sec3 / 0.8))
            q.x += (q.vx + Math.sin(t / 500 + q.ph) * 18) * sec3; q.y += q.vy * sec3; q.rot += (1.5 + Math.sin(t / 400 + q.ph)) * sec3 * 2
            const gy = base2 - 1 + (q.ph % 1) * 2.5
            if (q.y >= gy) { q.rest = 1; q.age = 0; q.y = gy }
          } else { q.age += sec3; if (q.age > 6) { shed.splice(i, 1); continue } }
          g.save(); g.translate(q.x, q.y); g.rotate(q.rot); g.scale(1, q.rest ? 0.35 : 0.55 + 0.45 * Math.cos(t / 280 + q.ph))
          g.globalAlpha = 0.9 * (q.rest ? Math.max(0, 1 - Math.max(0, q.age - 3) / 3) : 1) * (1 - dk2)
          g.fillStyle = q.kind === 'autumn' ? LEAF[q.c] : PETAL[q.c % 4]
          g.beginPath(); g.ellipse(0, 0, q.sz * 1.5, q.sz, 0, 0, 7); g.fill(); g.restore()
        }
      }
      if (!still) {  // people walking on the pavement
        for (const q of people) {
          const al = ss(2 + 12 * shown - q.i)
          if (al < 0.02) continue
          const fy = H - ROAD + 0.5, sw = Math.sin(t / 150 + q.ph) * 1.3
          g.save(); g.translate(q.x, fy); g.scale(CAR_Z, CAR_Z); g.translate(-q.x, -fy)
          g.globalAlpha = al * 0.9; g.fillStyle = g.strokeStyle = mix(PEOPLE[q.i % PEOPLE.length], '#0b1a2b', night * 0.4); g.lineWidth = 1
          g.fillRect(q.x - 1.2, fy - 5, 2.4, 3.4)
          g.beginPath(); g.arc(q.x, fy - 6.4, 1.3, 0, 7); g.fill()
          g.beginPath(); g.moveTo(q.x - 0.5, fy - 1.6); g.lineTo(q.x - 0.5 + sw, fy); g.moveTo(q.x + 0.5, fy - 1.6); g.lineTo(q.x + 0.5 - sw, fy); g.stroke()
          g.restore()
        }
      }
      const ls = still ? 'g' : lightAt(t)  // traffic lights
      for (const lx of world.lights) {
        g.save(); g.translate(lx, H - ROAD); g.scale(CAR_Z, CAR_Z); g.translate(-lx, -(H - ROAD))
        g.globalAlpha = 0.8; g.fillStyle = '#334155'; g.fillRect(lx, H - ROAD - 22, 1.5, 22); g.fillRect(lx - 2, H - ROAD - 31, 5.5, 11)
        ;[['r', '#ef4444'], ['a', '#f59e0b'], ['g', '#22c55e']].forEach(([k, col], j) => {
          g.fillStyle = col; g.globalAlpha = ls === k ? 1 : 0.18
          g.beginPath(); g.arc(lx + 0.75, H - ROAD - 28.3 + j * 2.8, 1.2, 0, 7); g.fill()
          if (ls === k && night > 0.05) { g.globalAlpha = night * 0.7; g.beginPath(); g.arc(lx + 0.75, H - ROAD - 28.3 + j * 2.8, 4, 0, 7); g.fill() }
        })
        g.restore()
      }
      if (wf > 0.01) {  // fog banks drifting slowly
        for (let i = 0; i < 5; i++) {
          const rx = 280 + rnd(i + 810) * 220, ry = 50 + rnd(i + 820) * 40
          const cx = ((rnd(i + 800) * (W + 700) + (still ? 0 : t / 1000) * (5 + i * 2.5)) % (W + 700)) - 350, cy = H * (0.5 + 0.1 * i)
          g.save(); g.translate(cx, cy); g.scale(1, ry / rx)
          const fg = g.createRadialGradient(0, 0, 0, 0, 0, rx)
          const fc = night > 0.5 ? '120,140,170' : '255,255,255'
          fg.addColorStop(0, `rgba(${fc},1)`); fg.addColorStop(1, `rgba(${fc},0)`)
          g.globalAlpha = 0.5 * wf; g.fillStyle = fg; g.beginPath(); g.arc(0, 0, rx, 0, 7); g.fill()
          g.restore()
        }
      }
      // ground fog, the road, and traffic that grows with progress
      const fog = g.createLinearGradient(0, H - 90, 0, H)
      fog.addColorStop(0, clear(c.haze)); fog.addColorStop(1, c.haze)
      g.globalAlpha = 0.45; g.fillStyle = fog; g.fillRect(0, H - 90, W, 90)
      g.globalAlpha = 0.6; g.fillStyle = c.road; g.fillRect(0, H - ROAD, W, ROAD)
      g.globalAlpha = 0.3; g.fillStyle = mix('#e5e7eb', '#9aa8bd', night); for (let rx = 6; rx < W; rx += 24) g.fillRect(rx, H - 5.5, 11, 1)  // the dashed line between the lanes
      if (wr > 0.02) {  // wet street: a sheen, puddles, and the street lamps reflected in them
        g.globalAlpha = 0.12 * wr; g.fillStyle = mix('#ffffff', '#9db8d8', night); g.fillRect(0, H - ROAD, W, ROAD)
        g.globalAlpha = 0.4 * wr; g.fillStyle = mix('#cfe3f7', '#2e5584', night)
        for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse(rnd(i + 2100) * W, H - 3 - rnd(i + 2150) * 7, 12 + rnd(i + 2200) * 16, 1.6, 0, 0, 7); g.fill() }
        if (lampAmt > 0.05) for (const lx of world.lamps) { g.globalAlpha = lampAmt * wr * 0.8; g.drawImage(glow.current.warm, lx + 4.5 - 9, H - ROAD + 1, 18, 13) }
      }
      if (!still) {
        for (const c2 of cars) {
          const i = c2.i, al = ss(3 + 14 * shown - i)
          if (al < 0.02) continue
          const { dir, bus, suv } = c2, len = c2.len / CAR_Z, yb = H - (dir > 0 ? 2 : 7)  // two lanes, one each way
          g.save(); g.translate(c2.x, yb); g.scale(dir * CAR_Z, CAR_Z)  // drawn facing right, flipped for the other lane
          g.globalAlpha = al
          // headlight beam, stronger at night
          g.fillStyle = '#fff4c2'; g.globalAlpha = al * (0.1 + 0.25 * night)
          g.beginPath(); g.moveTo(len, -2.6); g.lineTo(len + 16, -4.2); g.lineTo(len + 16, -0.4); g.closePath(); g.fill()
          g.globalAlpha = al * 0.28; g.fillStyle = '#000'; g.beginPath(); g.ellipse(len / 2, 0.4, len * 0.58, 1.2, 0, 0, 7); g.fill()  // shadow on the road
          g.globalAlpha = al * 0.95
          g.fillStyle = mix(CAR_COLORS[i % CAR_COLORS.length], '#0b1a2b', night * 0.45)
          if (bus) {
            g.fillRect(0, -7, len, 6.4)
            g.fillStyle = mix('#cfe3f7', '#27415f', night); g.fillRect(2, -6, len - 4, 2.2)  // window strip
          } else {
            g.fillRect(0, -3.8, len, 2.8)  // body
            g.beginPath(); g.moveTo(len * 0.2, -3.8); g.lineTo(len * (suv ? 0.28 : 0.32), -6.4); g.lineTo(len * (suv ? 0.82 : 0.7), -6.4); g.lineTo(len * (suv ? 0.9 : 0.8), -3.8); g.closePath(); g.fill()  // cabin
            g.fillStyle = mix('#cfe3f7', '#27415f', night); g.globalAlpha = al * 0.75
            g.beginPath(); g.moveTo(len * 0.27, -4.1); g.lineTo(len * (suv ? 0.32 : 0.36), -5.9); g.lineTo(len * (suv ? 0.8 : 0.67), -5.9); g.lineTo(len * (suv ? 0.86 : 0.76), -4.1); g.closePath(); g.fill()  // glass
          }
          g.globalAlpha = al; g.fillStyle = '#0f172a'  // wheels
          g.beginPath(); g.arc(len * 0.22, -0.9, 1.5, 0, 7); g.arc(len * 0.78, -0.9, 1.5, 0, 7); g.fill()
          g.fillStyle = '#94a3b8'; g.beginPath(); g.arc(len * 0.22, -0.9, 0.6, 0, 7); g.arc(len * 0.78, -0.9, 0.6, 0, 7); g.fill()  // wheel hubs
          if (!bus) { g.globalAlpha = al * 0.25; g.fillStyle = '#000'; g.fillRect(len * 0.5, -3.7, 0.5, 2.6) }  // door seam
          if (!bus && i % CAR_COLORS.length === 2) { g.globalAlpha = al; g.fillStyle = '#fef3c7'; g.fillRect(len * 0.44, -7.7, len * 0.16, 1.3) }  // taxi roof sign
          g.fillStyle = '#fff4c2'; g.fillRect(len - 1.2, -3, 1.2, 1.3)  // headlight
          g.fillStyle = '#f87171'; g.globalAlpha = al * ((c2.acc || 0) < -15 ? 1 : 0.7); g.fillRect(0, -3, 1.2, 1.3)  // tail light (brighter while braking)
          g.restore()
        }
      }
      if (wr > 0.02 && !still) for (const c2 of cars) {  // the cars' lights reflected in the wet road
        const al = ss(3 + 14 * shown - c2.i)
        if (al < 0.02) continue
        g.globalAlpha = al * wr * (0.25 + 0.5 * night); g.drawImage(sp('255,244,194'), c2.x + (c2.dir > 0 ? c2.len - 4 : -10), H - 5, 14, 8)
      }
      if (wr > 0.01) {  // rain: three depths of streaks, light haze round the lamps, splashes and ripples on the road, ground spray, and lightning
        const sec = Math.min(dt, 100) / 1000, lit = mix('#8fb3d9', '#c9defa', night)
        g.lineCap = 'round'
        for (let z = qlv < 2 ? 1 : 0; z < 3; z++) {  // far drops are short, faint and slow; near drops are long, bright and fast
          const spd = [0.9, 1.35, 2][z], slant = [0.4, 0.7, 1][z]
          g.strokeStyle = lit; g.lineWidth = [0.7, 1, 1.5][z]; g.globalAlpha = [0.2, 0.34, 0.5][z] * wr; g.beginPath()
          for (const d of drops) {
            if (d.z !== z) continue
            d.y += (0.75 + d.v * 0.5) * sec * spd; d.x -= d.v * sec * (0.07 + 0.25 * wn) * slant
            if (d.y > 1) { d.y -= 1.05; d.x = rnd(d.x * 999 + t) }
            if (d.x < 0) d.x += 1
            const px = d.x * W, py = d.y * H
            g.moveTo(px, py); g.lineTo(px - (2.5 + 9 * wn) * slant, py - d.l * [0.8, 1.3, 2][z])
          }
          g.stroke()
        }
        if (lampAmt > 0.2) for (const lx of world.lamps) { g.globalAlpha = 0.3 * wr * lampAmt; g.drawImage(glow.current.warm, lx + 7 - 38, H - ROAD - 24 - 38, 76, 76) }  // the lamp's light caught in the rain
        const mc = mix('#eaf0f8', '#96afcd', night), spray = g.createLinearGradient(0, H - 70, 0, H)
        spray.addColorStop(0, clear(mc)); spray.addColorStop(1, mc); g.globalAlpha = 0.22 * wr; g.fillStyle = spray; g.fillRect(0, H - 70, W, 70)  // spray rising off the street
        g.strokeStyle = '#dbeafe'; g.lineWidth = 0.9
        for (let i = 0; i < 26; i++) {  // splashes: tiny sprays thrown up by drops hitting the road
          const cyc = t / 1000 / (0.5 + rnd(i + 2300) * 0.4) + rnd(i + 2310), f = cyc - Math.floor(cyc), sd = Math.floor(cyc)
          const sx = rnd(i + 2320 + sd * 7) * W, sy = H - 2 - rnd(i + 2330 + sd * 3) * 9, r = 1.5 + f * 4
          g.globalAlpha = (1 - f) * 0.6 * wr
          for (const a of [-1.1, 0, 1.1]) { g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx + Math.sin(a) * r, sy - Math.cos(a) * r * (1 - f * 0.4)); g.stroke() }
        }
        g.lineWidth = 0.8; g.strokeStyle = '#cfe3f7'
        for (let i = 0; i < 14; i++) {
          const cyc = t / 1000 / (1.2 + rnd(i + 600) * 0.8) + rnd(i + 610), f = cyc - Math.floor(cyc)
          const rxp = 2 + f * 7
          g.globalAlpha = (1 - f) * 0.5 * wr
          g.beginPath(); g.ellipse(rnd(i + 300 + Math.floor(cyc) * 7) * W, H - 2 - rnd(i + 310 + Math.floor(cyc) * 3) * 8, rxp, rxp * 0.3, 0, 0, 7); g.stroke()
        }
        const lf = (t / 1000 / 17) % 1, lc = Math.floor(t / 17000)
        if (wr > 0.5 && lf < 0.02 && rnd(lc + 55) > 0.35) {  // lightning: a double flash and a forked bolt
          const u = lf / 0.02, fl = u < 0.25 ? 1 : u < 0.45 ? 0.15 : u < 0.6 ? 0.9 : Math.max(0, 1 - (u - 0.6) / 0.4)
          g.globalAlpha = 0.3 * fl * (0.35 + 0.65 * night) * wr; g.fillStyle = '#e8f0ff'; g.fillRect(0, 0, W, H)
          if (u < 0.6) {
            const x0 = W * (0.12 + 0.76 * rnd(lc + 60)), ty = H * (0.5 + 0.12 * rnd(lc + 61)), pts = [[x0, 0]]
            let px = x0
            for (let k = 1; k <= 11; k++) { px += (rnd(lc * 17 + k) - 0.5) * 46; pts.push([px, (ty * k) / 11]) }
            const dir = rnd(lc + 63) > 0.5 ? 1 : -1, br = [pts[5]]
            let bx = pts[5][0], by = pts[5][1]
            for (let k = 1; k <= 4; k++) { bx += dir * (10 + rnd(lc * 5 + k) * 12); by += 22 + rnd(lc * 9 + k) * 10; br.push([bx, by]) }
            const line = (arr) => { g.beginPath(); arr.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke() }
            g.lineJoin = 'round'
            g.strokeStyle = '#bcd2ff'; g.lineWidth = 6; g.globalAlpha = 0.25 * fl; line(pts)
            g.strokeStyle = '#ffffff'; g.lineWidth = 1.8; g.globalAlpha = 0.95 * fl; line(pts)
            g.lineWidth = 1.1; g.globalAlpha = 0.8 * fl; line(br)
          }
        }
      }
      if (wsn > 0.01) {  // snow: flakes drifting down with a gentle sway
        const sec = dt / 1000
        g.fillStyle = mix('#ffffff', '#e2e8f0', night); g.globalAlpha = 0.75 * wsn
        for (const f of flakes) {
          f.y += (0.03 + f.v * 0.04) * sec; f.x += (Math.sin(t / 1500 + f.ph) * 0.012 + wn * 0.05) * sec
          if (f.y > 1) { f.y -= 1.02; f.x = rnd(f.x * 777 + t) }
          f.x = (f.x + 1) % 1
          g.beginPath(); g.arc(f.x * W, f.y * H, f.r, 0, 7); g.fill()
        }
      }
      if (!still && sPart > 0.02 && sKind === 'summer') {  // fireflies on summer nights
        const sec = Math.min(dt, 100) / 1000
        if (sKind === 'summer') {
          if (night > 0.2) {
            g.globalCompositeOperation = 'lighter'
            for (let i = 0; i < 16; i++) {
              const fx = (((rnd(i + 3300) * W + Math.sin(t / 3000 + i * 1.7) * 40 + wph * 4 * (i % 3)) % W) + W) % W, fy = H - ROAD - 10 - rnd(i + 3350) * H * 0.12 + Math.sin(t / 1700 + i * 2.3) * 10
              g.globalAlpha = (0.35 + 0.65 * Math.max(0, Math.sin(t / 900 + i * 2.9))) * night * sPart; g.drawImage(sp('220,255,120'), fx - 8, fy - 8, 16, 16)
            }
            g.globalCompositeOperation = 'source-over'
          }
        }
      }
      // paper lanterns, lit, rising from the street while the fireworks go off (night)
      if (!still && (fw.lanterns.length || (t < fw.until && night > 0.35))) {
        const sec = Math.min(dt, 100) / 1000
        if (t < fw.until && night > 0.35 && t >= fw.nextL) {
          fw.lanterns.push({ x: W * (0.04 + 0.92 * Math.random()), y: H - ROAD - 4, vy: 0, vt: -(24 + Math.random() * 16), ph: Math.random() * 6.3, col: LANTERN[Math.floor(Math.random() * 4)], s: 0.85 + Math.random() * 0.5 })
          fw.nextL = t + 380 + Math.random() * 420
        }
        for (let i = fw.lanterns.length - 1; i >= 0; i--) {
          const l = fw.lanterns[i]
          l.vy += (l.vt - l.vy) * (1 - Math.exp(-sec / 1.6)); l.y += l.vy * sec; l.x += (4 + 22 * wn) * sec
          if (l.y < -40) { fw.lanterns.splice(i, 1); continue }
          const lx = l.x + Math.sin(t / 1300 + l.ph) * 14, fl = 0.85 + 0.15 * Math.sin(t / 130 + l.ph * 3)
          const al = night * ss((H - ROAD - l.y) / 60) * ss((l.y + 30) / (H * 0.2)), s = l.s
          g.globalCompositeOperation = 'lighter'
          g.globalAlpha = 0.6 * fl * al; g.drawImage(sp('253,186,116'), lx - 34 * s, l.y - 34 * s, 68 * s, 68 * s)
          g.globalCompositeOperation = 'source-over'
          g.globalAlpha = 0.95 * al; g.fillStyle = l.col
          g.beginPath(); g.moveTo(lx - 4.5 * s, l.y - 6.5 * s); g.lineTo(lx + 4.5 * s, l.y - 6.5 * s); g.lineTo(lx + 3.5 * s, l.y + 6.5 * s); g.lineTo(lx - 3.5 * s, l.y + 6.5 * s); g.closePath(); g.fill()
          g.globalAlpha = 0.75 * fl * al; g.fillStyle = '#fff2c2'; g.fillRect(lx - 2.5 * s, l.y - 4 * s, 5 * s, 8 * s)  // the lit inside
          g.globalAlpha = 0.9 * al; g.fillStyle = '#7c2d12'; g.fillRect(lx - 4.8 * s, l.y - 7.5 * s, 9.6 * s, 1.2 * s); g.fillRect(lx - 3.8 * s, l.y + 6.3 * s, 7.6 * s, 1.2 * s)  // top and bottom rims
        }
      }
      // daytime celebration in front: balloons rise from the roofs and confetti tumbles down
      const dayFest = 1 - night
      if (!still && dayFest > 0.02 && (t < fest.until || fest.conf.length || fest.balloons.length)) {
        const sec = Math.min(dt, 100) / 1000, on = t < fest.until
        if (on) {
          fest.acc += 90 * sec
          while (fest.acc >= 1) {
            fest.acc -= 1
            fest.conf.push({ x: Math.random() * W, y: -12, vy: 0, vt: 70 + Math.random() * 110, ph: Math.random() * 6.3, w: 4 + Math.random() * 4, h: 2 + Math.random() * 3, rot: Math.random() * 6.3, vr: (Math.random() - 0.5) * 8, col: Math.floor(Math.random() * 7) })
          }
          if (t >= fest.nextB && t < fest.until - 1200) {
            fest.balloons.push({ x: W * (0.05 + 0.9 * Math.random()), y: H - ROAD - 8, vy: 0, vt: -(45 + Math.random() * 35), ph: Math.random() * 6.3, r: 7 + Math.random() * 3.5, col: Math.floor(Math.random() * 7) })
            fest.nextB = t + 350 + Math.random() * 350
          }
        }
        for (let i = fest.balloons.length - 1; i >= 0; i--) {
          const b = fest.balloons[i]
          b.vy += (b.vt - b.vy) * (1 - Math.exp(-sec / 1.1)); b.y += b.vy * sec; b.x += (3 + 22 * wn) * sec  // buoyancy against drag: it accelerates to a steady climb
          if (b.y < -50) { fest.balloons.splice(i, 1); continue }
          const bx = b.x + Math.sin(t / 900 + b.ph) * 10, ky = b.y + b.r * 1.2
          g.globalAlpha = 0.45 * dayFest; g.strokeStyle = '#64748b'; g.lineWidth = 0.8
          g.beginPath(); g.moveTo(bx, ky); g.quadraticCurveTo(bx + Math.sin(t / 600 + b.ph) * 4, ky + 14, bx + Math.sin(t / 700 + b.ph) * 3, ky + 26); g.stroke()
          g.globalAlpha = 0.92 * dayFest; g.fillStyle = CONFETTI[b.col]
          g.beginPath(); g.ellipse(bx, b.y, b.r, b.r * 1.2, 0, 0, 7); g.fill()
          g.beginPath(); g.moveTo(bx, ky - 1); g.lineTo(bx - 2, ky + 2); g.lineTo(bx + 2, ky + 2); g.closePath(); g.fill()
          g.globalAlpha = 0.5 * dayFest; g.fillStyle = '#ffffff'
          g.beginPath(); g.ellipse(bx - b.r * 0.35, b.y - b.r * 0.45, b.r * 0.2, b.r * 0.34, -0.5, 0, 7); g.fill()
        }
        for (let i = fest.conf.length - 1; i >= 0; i--) {
          const q = fest.conf[i]
          q.vy += (q.vt - q.vy) * (1 - Math.exp(-sec / 0.5)); q.y += q.vy * sec; q.x += (Math.sin(t / 700 + q.ph) * 30 + 8 + 60 * wn) * sec; q.rot += q.vr * sec  // falls at terminal speed, flutters, drifts with the wind
          if (q.y > H + 20) { fest.conf.splice(i, 1); continue }
          g.save(); g.translate(q.x, q.y); g.rotate(q.rot); g.scale(1, Math.cos(t / 250 + q.ph))  // tumbling
          g.globalAlpha = 0.95 * dayFest; g.fillStyle = CONFETTI[q.col]; g.fillRect(-q.w / 2, -q.h / 2, q.w, q.h)
          g.restore()
        }
      }
      g.globalAlpha = 1
    }

    const frame = (t) => {
      raf = requestAnimationFrame(frame)
      if (document.hidden) { last = 0; return }  // nothing while the window is hidden
      // once faded out, stop drawing; it picks up again when shown
      if (!live.current.show) { offAt ||= t; if (t - offAt > 1000) { last = 0; return } } else offAt = 0
      if (last && t - last < 28) return  // about 30 frames a second is plenty for a background, and halves the work
      const dt = last ? Math.min(t - last, 100) : 16, iv = last ? t - last : 33
      last = t
      const t0 = performance.now(); draw(t, dt); const cost = performance.now() - t0
      ema += (cost - ema) * 0.1; ems += (Math.min(iv, 200) - ems) * 0.1
      lastQ ||= t
      if (t - lastQ > 3000) {
        if ((ema > 11 || ems > 48) && qlv > 0) { qlv--; lastQ = t; if (qlv === 0 && dprCap > 1) { dprCap = 1; size() } }
        else if (ema < 4.5 && ems < 38 && qlv < 2 && t - lastQ > 12000) { qlv++; lastQ = t }
      }
    }
    redraw.current = () => draw(0)
    size(); initWorld(); draw(0)
    if (!still) raf = requestAnimationFrame(frame)
    const onSize = () => { size(); draw(last, 0) }
    const onMove = (e) => { tx = (e.clientX / (innerWidth || 1) - 0.5) * 2 }
    addEventListener('resize', onSize)
    if (!still) addEventListener('pointermove', onMove, { passive: true })
    return () => { cancelAnimationFrame(raf); removeEventListener('resize', onSize); removeEventListener('pointermove', onMove) }
  }, [])

  // reduced motion draws one still frame, so redraw it when the values change
  useEffect(() => { if (matchMedia('(prefers-reduced-motion: reduce)').matches) redraw.current?.() }, [pct, dark])

  return <canvas ref={ref} aria-hidden="true" className={`pointer-events-none fixed inset-0 -z-10 h-full w-full transition-opacity duration-700 ease-out ${show ? 'opacity-100' : 'opacity-0'}`} />
}
