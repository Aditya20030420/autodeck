// A QR picture of the sync code, and a camera scanner that reads one. The QR holds just the code text.
import { useEffect, useRef, useState } from 'react'
import QRCode from 'qrcode'
import jsQR from 'jsqr'
import { cleanCode } from './sync.js'

/** The QR as SVG text (black on white, with a quiet border so scanners can find it). */
export const qrSvg = (text) => QRCode.toString(text, { type: 'svg', margin: 2, errorCorrectionLevel: 'M' }).then((s) => s.replace(/^<\?xml[^>]*\?>\s*/, ''))
/** The text in a QR found in an RGBA picture, or null. */
export const readQr = (data, w, h) => jsQR(data, w, h, { inversionAttempts: 'attemptBoth' })?.data ?? null

export function QrShow({ text, size = 148 }) {
  const [svg, setSvg] = useState('')
  useEffect(() => { let on = true; qrSvg(text).then((s) => on && setSvg(s)).catch(() => on && setSvg('')); return () => { on = false } }, [text])
  // the SVG is made by the library from our own code text (nothing the user typed), so it is safe to place as it is
  return <div role="img" aria-label="QR code of your sync code" style={{ width: size, height: size }}
    className="shrink-0 overflow-hidden rounded-xl bg-white p-0 shadow-sm [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />
}

/** Opens the camera and calls onCode(code) as soon as it sees a QR holding a sync code. */
export function QrScan({ onCode, onClose }) {
  const video = useRef(null)
  const [err, setErr] = useState('')
  const [seen, setSeen] = useState(false)  // a QR was found, but it isn't a sync code
  useEffect(() => {
    let stream, timer, stopped = false
    const canvas = document.createElement('canvas'), g = canvas.getContext('2d', { willReadFrequently: true })
    ;(async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('This device has no camera access here.')
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
        if (stopped) { stream.getTracks().forEach((t) => t.stop()); return }
        const v = video.current; v.srcObject = stream; await v.play()
        timer = setInterval(() => {
          if (!v.videoWidth) return
          const k = Math.min(1, 640 / v.videoWidth); canvas.width = Math.round(v.videoWidth * k); canvas.height = Math.round(v.videoHeight * k)
          g.drawImage(v, 0, 0, canvas.width, canvas.height)
          const text = readQr(g.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height)
          if (!text) return
          const c = cleanCode(text)
          if (c) { clearInterval(timer); onCode(c) } else setSeen(true)
        }, 250)
      } catch (e) {
        setErr(e?.name === 'NotAllowedError' ? 'Camera permission was refused. Allow the camera for AutoDeck, or type the code instead.'
          : e?.name === 'NotFoundError' ? 'No camera was found. Type the code instead.' : (e?.message || 'The camera could not be opened.'))
      }
    })()
    return () => { stopped = true; clearInterval(timer); stream?.getTracks().forEach((t) => t.stop()) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-black dark:border-slate-700">
      {err ? <div className="p-4 text-center text-xs text-rose-300">{err}</div> : (
        <div className="relative">
          <video ref={video} muted playsInline className="aspect-[4/3] w-full object-cover" />
          <div className="pointer-events-none absolute inset-0 m-auto h-3/5 w-3/5 rounded-2xl border-2 border-white/80" />
          <div className="absolute inset-x-0 bottom-0 bg-black/55 px-3 py-1.5 text-center text-xs text-white">
            {seen ? 'That QR code is not an AutoDeck sync code.' : 'Point the camera at the QR code on your other device'}
          </div>
        </div>
      )}
      <button type="button" onClick={onClose} className="w-full bg-slate-800 py-2 text-xs font-semibold text-slate-100 transition hover:bg-slate-700">Cancel</button>
    </div>
  )
}
