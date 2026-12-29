import { useId, type ComponentProps, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, Loader2, Search, type LucideIcon } from 'lucide-react'
import { Badge } from '../ui/badge'
import { Button, type ButtonProps } from '../ui/button'
import { Input } from '../ui/input'
import { Label } from '../ui/label'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '../ui/sheet'
import { Skeleton } from '../ui/skeleton'
import { cn } from '../../lib/utils'

export type Tone = 'success' | 'warning' | 'danger' | 'neutral'

const INK: Record<Tone, string> = { success: 'text-success', warning: 'text-warning', danger: 'text-danger', neutral: 'text-foreground' }
const FILL: Record<Tone, string> = {
  success: 'bg-success-soft text-success', warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger', neutral: 'bg-muted text-foreground',
}

export function Panel({ title, description, action, className, flush, children }: {
  title?: ReactNode; description?: ReactNode; action?: ReactNode; className?: string; flush?: boolean; children: ReactNode
}) {
  return (
    <section className={cn('min-w-0 rounded-lg border bg-card shadow-xs', className)}>
      {title && (
        <header className="flex items-center justify-between gap-3 border-b px-4 py-3">
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold">{title}</h2>
            {description && <p className="text-[13px] text-muted-foreground">{description}</p>}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </header>
      )}
      <div className={flush ? '' : 'p-4'}>{children}</div>
    </section>
  )
}

/** Indicateurs alignés sur une seule bande, séparés par des filets. */
export function StatBand({ children }: { children: ReactNode }) {
  return <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border shadow-xs lg:grid-flow-col lg:auto-cols-fr lg:grid-cols-none">{children}</dl>
}

export function Stat({ label, value, hint, tone = 'neutral' }: { label: string; value: ReactNode; hint?: ReactNode; tone?: Tone }) {
  return (
    <div className="min-w-0 bg-card px-4 py-3.5 last:odd:col-span-2 lg:last:odd:col-span-1">
      <dt className="text-[13px] text-muted-foreground">{label}</dt>
      <dd className={cn('num mt-1 text-lg font-semibold tracking-tight break-words max-[360px]:text-base sm:text-xl', INK[tone])}>{value}</dd>
      {hint && <dd className="num mt-0.5 text-xs text-muted-foreground">{hint}</dd>}
    </div>
  )
}

export function StockBadge({ quantity, min }: { quantity: number; min: number }) {
  if (quantity <= 0) return <Badge variant="danger">Rupture</Badge>
  if (quantity <= min) return <Badge variant="warning">Stock faible</Badge>
  return <Badge variant="success">En stock</Badge>
}

export function Segmented<T extends string>({ label, options, value, onChange, className }: {
  label: string; options: readonly (readonly [T, string])[]; value: T; onChange: (value: T) => void; className?: string
}) {
  return (
    <div role="group" aria-label={label} className={cn('flex max-w-full gap-0.5 overflow-x-auto rounded-md bg-muted p-0.5', className)}>
      {options.map(([id, text]) => (
        <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}
          className={cn('h-9 flex-1 whitespace-nowrap rounded-[6px] px-3 text-sm font-medium transition-colors pointer-coarse:h-10',
            value === id ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground')}>
          {text}
        </button>
      ))}
    </div>
  )
}

interface FieldProps { label: ReactNode; required?: boolean | undefined; hint?: ReactNode; error?: string | undefined; className?: string }

/** Étiquette, aide et erreur autour d'un champ. */
export function Field({ label, required, hint, error, className, children }: FieldProps & {
  children: (ids: { id: string; 'aria-describedby': string | undefined; 'aria-invalid': boolean }) => ReactNode
}) {
  const id = useId()
  const note = error ?? hint
  return (
    <div className={cn('space-y-1.5', className)}>
      <Label htmlFor={id}>{label}{required && <span aria-hidden="true" className="text-danger"> *</span>}</Label>
      {children({ id, 'aria-describedby': note ? `${id}-note` : undefined, 'aria-invalid': Boolean(error) })}
      {note && <p id={`${id}-note`} role={error ? 'alert' : undefined} className={cn('text-[13px]', error ? 'text-danger' : 'text-muted-foreground')}>{note}</p>}
    </div>
  )
}

export function TextField({ label, required, hint, error, className, suffix, ...input }: FieldProps & { suffix?: string } & Omit<ComponentProps<'input'>, 'className'>) {
  return (
    <Field label={label} required={required} hint={hint} error={error} {...(className ? { className } : {})}>
      {(ids) => (
        <div className="relative">
          <Input {...input} {...ids} required={required} className={cn(suffix && 'num pr-11')} />
          {suffix && <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground">{suffix}</span>}
        </div>
      )}
    </Field>
  )
}

export function SearchInput({ label, className, ...props }: { label: string } & ComponentProps<'input'>) {
  return (
    <div className={cn('relative min-w-0 flex-1', className)}>
      <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input type="search" aria-label={label} className="pl-9" {...props} />
    </div>
  )
}

export function EmptyState({ icon: Icon, title, description, action }: { icon: LucideIcon; title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <Icon aria-hidden="true" className="size-6 text-muted-foreground" strokeWidth={1.5} />
      <p className="mt-3 text-sm font-medium">{title}</p>
      {description && <p className="mt-1 max-w-sm text-sm text-pretty text-muted-foreground">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function Notice({ tone, children, action }: { tone: Tone; children: ReactNode; action?: ReactNode }) {
  return (
    <div role={tone === 'danger' ? 'alert' : 'status'} className={cn('flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-md px-3 py-2.5 text-sm', FILL[tone])}>
      <div className="min-w-0">{children}</div>
      {action}
    </div>
  )
}

export function RowsSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div role="status" aria-label="Chargement" className="divide-y">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center justify-between gap-6 px-4 py-3.5"><Skeleton className="h-4 w-2/5" /><Skeleton className="h-4 w-20" /></div>
      ))}
    </div>
  )
}

export function Pager({ page, pages, total, onChange }: { page: number; pages: number; total: number; onChange: (page: number) => void }) {
  if (pages <= 1) return null
  return (
    <div className="flex items-center justify-between gap-3 border-t px-3 py-2 text-[13px] text-muted-foreground">
      <span className="num">{total} résultats</span>
      <div className="flex items-center gap-1">
        <Button variant="ghost" size="icon-sm" aria-label="Page précédente" disabled={page === 0} onClick={() => onChange(page - 1)}><ChevronLeft /></Button>
        <span className="num px-1">Page {page + 1} sur {pages}</span>
        <Button variant="ghost" size="icon-sm" aria-label="Page suivante" disabled={page >= pages - 1} onClick={() => onChange(page + 1)}><ChevronRight /></Button>
      </div>
    </div>
  )
}

/** Panneau latéral : plein écran sur téléphone, à droite sur ordinateur. */
export function SidePanel({ title, description, onClose, footer, children }: {
  title: string; description?: ReactNode; onClose: () => void; footer?: ReactNode; children: ReactNode
}) {
  return (
    <Sheet open onOpenChange={(open) => { if (!open) onClose() }}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-md" {...(description ? {} : { 'aria-describedby': undefined })}>
        <header className="border-b px-5 pt-[max(1rem,env(safe-area-inset-top))] pr-14 pb-4">
          <SheetTitle className="truncate text-base">{title}</SheetTitle>
          {description && <SheetDescription className="break-words">{description}</SheetDescription>}
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto p-5">{children}</div>
        {footer && <footer className="flex gap-2 border-t bg-card px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] [&>*]:flex-1">{footer}</footer>}
      </SheetContent>
    </Sheet>
  )
}

export function BusyButton({ busy, children, disabled, ...props }: ButtonProps & { busy: boolean }) {
  return <Button {...props} disabled={busy || disabled} aria-busy={busy}>{busy && <Loader2 aria-hidden="true" className="animate-spin" />}{children}</Button>
}

export function DefinitionList({ rows }: { rows: readonly (readonly [string, ReactNode])[] }) {
  return (
    <dl className="divide-y rounded-lg border">
      {rows.map(([label, value]) => (
        <div key={label} className="flex items-baseline justify-between gap-4 px-3 py-2.5 text-sm">
          <dt className="shrink-0 text-muted-foreground">{label}</dt><dd className="num min-w-0 text-right font-medium break-words">{value}</dd>
        </div>
      ))}
    </dl>
  )
}
