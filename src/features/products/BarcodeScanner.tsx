import { useEffect, useRef, useState } from 'react'
import { barReader, digitReader } from './decode'

interface Props {
  onDetected: (code: string) => void
  onClose: () => void
}


/** Copie le carré central (celui affiché à l'écran) dans le canvas. */
function square(source: CanvasImageSource, width: number, height: number, canvas: HTMLCanvasElement) {
  const side = Math.min(width, height)
  if (!side) return false
  canvas.width = canvas.height = Math.min(side, 800)
  canvas.getContext('2d')!.drawImage(source, (width - side) / 2, (height - side) / 2, side, side, 0, 0, canvas.width, canvas.height)
  return true
}

export default function BarcodeScanner({ onDetected, onClose }: Props) {
  const video = useRef<HTMLVideoElement>(null)
  const callback = useRef(onDetected)
  const [error, setError] = useState('')
  const [manual, setManual] = useState('')

  useEffect(() => {
    callback.current = onDetected
  }, [onDetected])

  useEffect(() => {
    let stopped = false
    let stream: MediaStream | null = null
    let digits: Awaited<ReturnType<typeof digitReader>> | null = null
    const canvas = document.createElement('canvas')
    const pause = (ms: number) => new Promise((r) => setTimeout(r, ms))
    const found = (code: string) => {
      if (stopped) return
      stopped = true
      navigator.vibrate?.(80)
      callback.current(code)
    }

    async function start() {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } } })
      const view = video.current
      if (stopped || !view) return stream.getTracks().forEach((t) => t.stop())
      view.srcObject = stream
      await view.play()
      const bars = await barReader()
      const since = Date.now()
      let loading = false
      let reading = false
      let previous = ''
      while (!stopped) {
        if (square(view, view.videoWidth, view.videoHeight, canvas)) {
          const code = await bars(canvas).catch(() => null)
          if (code) return found(code)
          // Après 3 s sans résultat, on lit aussi les chiffres (deux lectures identiques exigées).
          if (Date.now() - since > 3000 && !loading) {
            loading = true
            void digitReader().then((d) => { if (stopped) d.stop(); else digits = d }).catch(() => {})
          }
          if (digits && !reading) {
            reading = true
            const shot = document.createElement('canvas')
            square(view, view.videoWidth, view.videoHeight, shot)
            void digits.read(shot).then((n) => {
              if (n && n === previous) found(n)
              if (n) previous = n
              reading = false
            }).catch(() => {})
          }
        }
        await pause(120)
      }
    }

    start().catch((e: Error) => setError(`Caméra inaccessible (${e.name}). Autorisez la caméra, ou utilisez la photo ou la saisie.`))

    return () => {
      stopped = true
      stream?.getTracks().forEach((t) => t.stop())
      digits?.stop()
    }
  }, [])

  async function fromPhoto(file: File | undefined) {
    if (!file) return
    setError('Lecture de la photo…')
    try {
      const image = await createImageBitmap(file)
      const canvas = document.createElement('canvas')
      const scale = Math.min(1, 1600 / Math.max(image.width, image.height))
      canvas.width = image.width * scale
      canvas.height = image.height * scale
      canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
      let code = await (await barReader())(canvas)
      if (!code) {
        const digits = await digitReader()
        code = await digits.read(canvas).finally(digits.stop)
      }
      if (!code) throw new Error('illisible')
      callback.current(code)
    } catch {
      setError('Code illisible sur la photo. Reprenez-la de plus près, bien éclairée.')
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col gap-2 bg-black p-4 text-white">
      <p className="text-center">Placez le code-barres et ses chiffres dans le carré</p>
      <div className="flex min-h-0 flex-1 items-center justify-center">
        <div className="relative aspect-square w-full max-w-[min(100%,50vh)] overflow-hidden rounded-2xl border-4 border-emerald-400">
          <video ref={video} muted playsInline autoPlay className="h-full w-full object-cover" />
          <div className="pointer-events-none absolute inset-x-6 top-1/2 h-0.5 bg-red-500" />
        </div>
      </div>
      {error && <p role="alert" className="text-center text-amber-300">{error}</p>}
      <label className="rounded-xl border border-white py-3 text-center">
        Prendre une photo du code
        <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => { void fromPhoto(e.target.files?.[0]); e.target.value = '' }} />
      </label>
      <div className="flex gap-2">
        <input inputMode="numeric" placeholder="Ou tapez le code" className="min-w-0 flex-1 rounded-xl bg-white px-3 py-3 text-slate-900" value={manual} onChange={(e) => setManual(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (manual.trim()) callback.current(manual.trim()) } }} />
        <button type="button" disabled={!manual.trim()} onClick={() => callback.current(manual.trim())} className="rounded-xl bg-emerald-600 px-5 disabled:opacity-50">OK</button>
      </div>
      <button type="button" onClick={onClose} className="rounded-xl bg-white py-3 font-semibold text-slate-900">Fermer</button>
    </div>
  )
}
