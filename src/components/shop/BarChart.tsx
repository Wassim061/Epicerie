import { formatMoney } from '../../lib/money'
import { cn } from '../../lib/utils'

export interface Bar { key: string; label: string; title: string; value: number }

/** Barres simples, dessinées sans bibliothèque : le graphique marche hors ligne. */
export default function BarChart({ bars, caption }: { bars: Bar[]; caption: string }) {
  const max = Math.max(1, ...bars.map((b) => b.value))
  const every = Math.ceil(bars.length / 7)
  return (
    <figure>
      <figcaption className="sr-only">{caption}</figcaption>
      <div className="num mb-2 text-xs text-muted-foreground">Maximum {formatMoney(max === 1 ? 0 : max)}</div>
      <ul className="flex h-48 xl:h-56 items-end gap-0.5 border-b bg-[linear-gradient(var(--color-border)_1px,transparent_1px)] bg-size-[100%_50%] sm:gap-1.5">
        {bars.map((b, i) => (
          <li key={b.key} tabIndex={0} aria-label={`${b.title} : ${formatMoney(b.value)}`} className="group relative flex h-full min-w-0 flex-1 items-end justify-center rounded-t-sm">
            <span className={cn('w-full max-w-10 rounded-t-sm transition-colors', b.value ? 'min-h-0.5 bg-primary/75 group-hover:bg-primary group-focus:bg-primary' : 'h-0')} style={{ height: `${(b.value / max) * 100}%` }} />
            <span aria-hidden="true" className={cn('num pointer-events-none absolute top-0 z-10 hidden rounded-md bg-foreground px-2 py-1 text-xs whitespace-nowrap text-background shadow-md group-hover:block group-focus:block',
              i < bars.length / 3 ? 'left-0' : i > (bars.length * 2) / 3 ? 'right-0' : 'left-1/2 -translate-x-1/2')}>
              {b.title}<b className="block font-semibold">{formatMoney(b.value)}</b>
            </span>
          </li>
        ))}
      </ul>
      <div aria-hidden="true" className="num mt-2 flex gap-0.5 text-[11px] text-muted-foreground sm:gap-1.5">
        {bars.map((b, i) => <span key={b.key} className="flex min-w-0 flex-1 justify-center overflow-visible whitespace-nowrap">{i % every === 0 ? b.label : ''}</span>)}
      </div>
    </figure>
  )
}
