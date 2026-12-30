import { useLiveQuery } from 'dexie-react-hooks'
import { ChartNoAxesColumn } from 'lucide-react'
import { useState } from 'react'
import BarChart from '../../components/shop/BarChart'
import { EmptyState, Notice, Panel, RowsSkeleton, Segmented, Stat, StatBand, TextField } from '../../components/shop/kit'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../components/ui/table'
import type { EpicerieDB } from '../../db/db'
import { isoDay } from '../../lib/date'
import { formatMoney, toInput } from '../../lib/money'
import { addDays, salesBars, summarize, topProducts } from './summary'

type Preset = 'today' | 'week' | 'month' | 'last' | 'custom'

function range(preset: Preset, today: string): [string, string] {
  if (preset === 'today') return [today, today]
  if (preset === 'week') return [addDays(today, -6), today]
  const start = `${today.slice(0, 8)}01`
  if (preset === 'last') { const end = addDays(start, -1); return [`${end.slice(0, 8)}01`, end] }
  return [start, today]
}

export default function BilanPage({ db }: { db: EpicerieDB }) {
  const data = useLiveQuery(async () => ({ sales: await db.sales.toArray(), purchases: await db.purchases.toArray(), movements: await db.movements.toArray(), expenses: await db.expenses.toArray() }), [db])
  const today = isoDay(new Date())
  const [from, setFrom] = useState(today.slice(0, 8) + '01')
  const [to, setTo] = useState(today)
  const presets = [['today', 'Aujourd’hui'], ['week', '7 jours'], ['month', 'Ce mois'], ['last', 'Mois dernier']] as const
  const [picked, setPicked] = useState<Preset>('month')

  if (!data) return <Panel flush><RowsSkeleton /></Panel>
  const t = summarize(data.sales, data.purchases, data.movements, from, to, data.expenses)
  const top = topProducts(t.sold, 8)
  const methods = ['Espèces', 'Carte', 'Crédit'].map((m) => ({ m, amount: t.sold.filter((s) => s.payment_method === m).reduce((n, s) => n + s.total, 0) }))
  const invalid = !from || !to || from > to

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Segmented label="Période" className="w-full sm:w-auto" options={presets} value={picked as (typeof presets)[number][0]} onChange={(p) => { setPicked(p); const [a, b] = range(p, today); setFrom(a); setTo(b) }} />
        <div className="grid w-full grid-cols-2 gap-3 sm:w-auto">
          <TextField label="Du" type="date" value={from} max={to} onChange={(e) => { setFrom(e.target.value); setPicked('custom') }} />
          <TextField label="Au" type="date" value={to} min={from} onChange={(e) => { setTo(e.target.value); setPicked('custom') }} />
        </div>
      </div>
      {invalid && <Notice tone="warning">Choisissez une date de début avant la date de fin.</Notice>}

      <StatBand>
        <Stat label="Total des ventes" value={formatMoney(t.revenue)} hint={`${t.sold.length} ticket${t.sold.length > 1 ? 's' : ''}`} />
        <Stat label="Total des achats" value={formatMoney(t.bought)} />
        <Stat label="Total des pertes" value={formatMoney(t.losses)} tone={t.losses > 0 ? 'warning' : 'neutral'} />
        <Stat label="Total des dépenses" value={formatMoney(t.spent)} />
        <Stat label="Bénéfice net" value={formatMoney(t.profit)} tone={t.profit < 0 ? 'danger' : 'success'} hint="Ventes − coût des produits vendus − pertes − dépenses" />
      </StatBand>

      <Panel title="Évolution des ventes">
        {t.sold.length ? <BarChart bars={salesBars(data.sales, from, to)} caption="Ventes sur la période" /> : <EmptyState icon={ChartNoAxesColumn} title="Aucune vente sur cette période" />}
      </Panel>

      {t.sold.length > 0 && (
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <Panel flush title="Produits les plus vendus">
            <Table>
              <TableHeader><TableRow><TableHead>Produit</TableHead><TableHead className="text-right">Quantité</TableHead><TableHead className="text-right">Montant</TableHead></TableRow></TableHeader>
              <TableBody>
                {top.map((p) => <TableRow key={p.id}><TableCell className="font-medium">{p.name}</TableCell><TableCell className="num text-right">{toInput(p.quantity)}</TableCell><TableCell className="num text-right whitespace-nowrap">{formatMoney(p.amount)}</TableCell></TableRow>)}
              </TableBody>
            </Table>
          </Panel>
          <Panel title="Modes de paiement">
            <ul className="space-y-4">
              {methods.map(({ m, amount }) => (
                <li key={m} className="text-sm">
                  <p className="flex justify-between gap-3"><span>{m}</span><span className="num font-medium">{formatMoney(amount)}</span></p>
                  <div aria-hidden="true" className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary" style={{ width: `${t.revenue > 0 ? (amount / t.revenue) * 100 : 0}%` }} /></div>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      )}
    </div>
  )
}
