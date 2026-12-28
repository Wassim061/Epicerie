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
    <div className="fixed inset-0 z-40 flex justify-end bg-black/40" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} className="h-full w-full max-w-md space-y-3 overflow-y-auto bg-slate-50 p-4" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">{title}</h2>
          <button type="button" aria-label="Fermer" className="h-11 w-11" onClick={onClose}>✕</button>
        </div>
        {children}
      </div>
    </div>
  )
}
