import { useEffect, type ReactNode } from 'react'

export const field = 'min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3'

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: [T, string][]; value: T; onChange: (t: T) => void }) {
  return (
    <div className="flex gap-1 overflow-x-auto rounded-2xl bg-slate-200/70 p-1">
      {tabs.map(([id, label]) => (
        <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}
          className={`min-h-11 flex-1 whitespace-nowrap rounded-xl px-3 text-sm font-semibold ${value === id ? 'bg-white text-emerald-900 shadow-sm' : 'text-slate-600'}`}>{label}</button>
      ))}
    </div>
  )
}

export function Kpi({ label, value }: { label: string; value: ReactNode }) {
  return <div className="rounded-2xl bg-white p-3 shadow-sm"><p className="text-xs text-slate-500">{label}</p><p className="text-lg font-bold">{value}</p></div>
}

export function StockBadge({ quantity, min }: { quantity: number; min: number }) {
  const [label, color] = quantity <= 0 ? ['Rupture', 'bg-red-100 text-red-800'] : quantity <= min ? ['Faible', 'bg-amber-100 text-amber-900'] : ['En stock', 'bg-emerald-100 text-emerald-900']
  return <span className={`whitespace-nowrap rounded-full px-2 py-1 text-xs font-semibold ${color}`}>{label}</span>
}

export function Drawer({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onClose])
  return (
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-40 !m-0 overflow-y-auto bg-slate-50">
      <header className="sticky top-0 z-10 flex items-center gap-2 border-b border-slate-200 bg-white px-3 py-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
        <button type="button" onClick={onClose} className="min-h-11 shrink-0 rounded-xl bg-slate-100 px-3 font-semibold">‹ Retour</button>
        <h2 className="min-w-0 truncate text-lg font-bold">{title}</h2>
      </header>
      <div className="mx-auto max-w-md space-y-3 p-4 pb-10">{children}</div>
    </div>
  )
}

export function Actions({ onCancel, label, onSave }: { onCancel: () => void; label: string; onSave?: () => void }) {
  return (
    <div className="grid grid-cols-2 gap-2 pt-2">
      <button type="button" onClick={onCancel} className="min-h-12 rounded-xl border border-slate-300 bg-white font-semibold">Annuler</button>
      <button type={onSave ? 'button' : 'submit'} onClick={onSave} className="min-h-12 rounded-xl bg-emerald-700 font-semibold text-white">{label}</button>
    </div>
  )
}

export function Row({ title, detail, onClick }: { title: ReactNode; detail?: ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex min-h-16 w-full items-center justify-between gap-3 rounded-2xl bg-white px-4 py-2 text-left shadow-sm">
      <span className="min-w-0"><b className="block truncate">{title}</b>{detail && <small className="block text-slate-500">{detail}</small>}</span>
      <span aria-hidden="true" className="text-2xl text-slate-400">›</span>
    </button>
  )
}
