import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Notice } from '../../components/shop/kit'
import { Button } from '../../components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../../components/ui/dialog'
import { Input } from '../../components/ui/input'
import { cn } from '../../lib/utils'
import { barReader, digitReader } from './decode'

interface Props {
  onDetected: (code: string) => void
  onClose: () => void
  continuous?: boolean // la caméra reste ouverte après une lecture
  status?: string
  tone?: 'ok' | 'error' | undefined // couleur du dernier scan
  children?: ReactNode // panier et total, visibles pendant le scan
}


/** Copie le carré central (celui affiché à l'écran) dans le canvas. */
function square(source: CanvasImageSource, width: number, height: number, canvas: HTMLCanvasElement) {
  const side = Math.min(width, height)
  if (!side) return false
  canvas.width = canvas.height = Math.min(side, 800)
  canvas.getContext('2d')!.drawImage(source, (width - side) / 2, (height - side) / 2, side, side, 0, 0, canvas.width, canvas.height)
  return true
}

export default function BarcodeScanner({ onDetected, onClose, continuous, status, tone, children }: Props) {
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
    let last = ''
    let seen = 0
    const found = (code: string) => {
      if (stopped) return
      // Un code resté devant la caméra n'est compté qu'une fois.
      const same = code === last && Date.now() - seen < 1500
      last = code
      seen = Date.now()
      if (same) return
      if (!continuous) stopped = true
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
          if (code) { found(code); if (!continuous) return }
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

    start().catch((e: Error) => setError(`Caméra inaccessible (${e.name}). Autorisez la caméra, ou tapez le code.`))

    return () => {
      stopped = true
      stream?.getTracks().forEach((t) => t.stop())
      digits?.stop()
    }
  }, [])

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent aria-describedby={undefined}
        className="flex h-dvh max-w-none flex-col gap-3 p-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] sm:h-[min(46rem,92dvh)] sm:max-w-md">
        <DialogHeader className="text-left">
          <DialogTitle>Scanner</DialogTitle>
          <p className="text-[13px] text-muted-foreground">Placez le code-barres sur la ligne rouge.</p>
        </DialogHeader>
        {/* hauteur fixe : la caméra ne peut plus recouvrir le reste */}
        <div className={cn('relative w-full shrink-0 overflow-hidden rounded-lg border-2 bg-brand transition-colors', children ? 'h-[26dvh]' : 'h-[45dvh]', tone === 'error' ? 'border-danger' : tone === 'ok' ? 'border-primary' : 'border-transparent')}>
          <video ref={video} muted playsInline autoPlay className="absolute inset-0 h-full w-full object-cover" />
          <div className="pointer-events-none absolute inset-x-8 top-1/2 h-0.5 bg-destructive" />
        </div>
        {error && <Notice tone="warning">{error}</Notice>}
        {status && <Notice tone={tone === 'ok' ? 'success' : tone === 'error' ? 'danger' : 'neutral'}><span className="font-medium">{status}</span></Notice>}
        {children ?? <div className="flex-1" />}
        <div className="flex gap-2">
          <Input inputMode="numeric" aria-label="Code-barres" placeholder="Ou tapez le code" value={manual} onChange={(e) => setManual(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (manual.trim()) callback.current(manual.trim()) } }} />
          <Button variant="outline" className="h-10" disabled={!manual.trim()} onClick={() => callback.current(manual.trim())}>OK</Button>
          <Button className="h-10" onClick={onClose}>{continuous ? 'Terminer' : 'Fermer'}</Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
