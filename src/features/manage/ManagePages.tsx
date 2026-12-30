import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowDownUp, Boxes, Plus } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { EmptyState, Field, Notice, Pager, Panel, RowsSkeleton, SearchInput, Segmented, SidePanel, Stat, StatBand, StockBadge, TextField } from '../../components/shop/kit'
import ProductPicker from '../../components/shop/ProductPicker'
import { Button } from '../../components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../components/ui/table'
import { DIVERS, type EpicerieDB } from '../../db/db'
import { formatMoney, parseMoney, parseQuantity, toInput } from '../../lib/money'
import { moveStock } from './actions'

const TYPES: Record<string, string> = { initial: 'Stock initial', purchase: 'Entrée', sale: 'Vente', damaged: 'Abîmé', lost: 'Perdu', expired: 'Périmé', adjustment: 'Correction' }

export function StockPage({ db }: { db: EpicerieDB }) {
  const loaded = useLiveQuery(() => db.products.filter((p) => !p.deleted_at && p.name !== DIVERS).toArray(), [db])
  const products = loaded ?? []
  const suppliers = useLiveQuery(() => db.suppliers.filter((s) => !s.deleted_at).toArray(), [db]) ?? []
  const moves = useLiveQuery(() => db.movements.orderBy('occurred_at').reverse().limit(100).toArray(), [db]) ?? []
  const [f, setF] = useState({ product: '', type: 'purchase', quantity: '', cost: '', supplier: '', reason: '' })
  const [message, setMessage] = useState('')
  const set = (key: keyof typeof f, value: string) => { setF({ ...f, [key]: value }); setMessage('') }

  async function submit() {
    const negative = f.type === 'adjustment' && /^[-−]/.test(f.quantity.trim())
    const quantity = parseQuantity(f.quantity.trim().replace(/^[-−]/, ''))
    const cost = f.cost ? parseMoney(f.cost) : null
    if (!f.product || !quantity || (f.cost && cost === null)) return setMessage('Vérifiez le produit, la quantité et le coût.')
    try {
      await moveStock(db, f.product, f.type, negative ? -quantity : quantity, cost, f.supplier || null, f.reason)
      setF({ ...f, quantity: '', cost: '', reason: '' })
      setMessage('')
      setOpen(false)
      toast.success('Mouvement enregistré.')
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Erreur.')
    }
  }

  const [view, setView] = useState<'overview' | 'moves'>('overview')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [page, setPage] = useState(0)
  const [open, setOpen] = useState(false)

  const list = products
    .filter((p) => p.name.toLowerCase().includes(search.trim().toLowerCase()) || (p.barcode ?? '').includes(search.trim()))
    .filter((p) => status === 'all' || (status === 'out' ? p.quantity <= 0 : p.quantity > 0 && p.quantity <= p.min_stock))
    .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
  const pages = Math.max(1, Math.ceil(list.length / 20))
  const current = Math.min(page, pages - 1)

  function adjust(product: string) {
    setF({ ...f, product, quantity: '', cost: '', reason: '' })
    setMessage('')
    setOpen(true)
  }

  const low = products.filter((p) => p.quantity > 0 && p.quantity <= p.min_stock).length
  const out = products.filter((p) => p.quantity <= 0).length

  return (
    <div className="space-y-5">
      <StatBand>
        <Stat label="Valeur du stock" value={formatMoney(products.reduce((n, p) => n + Math.round(Math.max(p.quantity, 0) * p.purchase_price), 0))} hint="Au prix d’achat" />
        <Stat label="Stock faible" value={low} tone={low ? 'warning' : 'neutral'} />
        <Stat label="Ruptures" value={out} tone={out ? 'danger' : 'neutral'} />
      </StatBand>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented label="Vue du stock" className="w-full sm:w-auto" options={[['overview', 'Vue globale'], ['moves', 'Mouvements']] as const} value={view} onChange={setView} />
        <Button className="w-full sm:w-auto" onClick={() => adjust('')}><Plus />Nouveau mouvement</Button>
      </div>

      {view === 'overview' ? (
        <>
          <div className="flex flex-wrap gap-2">
            <SearchInput label="Rechercher" className="basis-56" placeholder="Nom ou code-barres" value={search} onChange={(e) => { setSearch(e.target.value); setPage(0) }} />
            <Select value={status} onValueChange={(v) => { setStatus(v); setPage(0) }}>
              <SelectTrigger aria-label="Statut" className="w-full sm:w-44"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="all">Tous les statuts</SelectItem><SelectItem value="low">Stock faible</SelectItem><SelectItem value="out">Rupture</SelectItem></SelectContent>
            </Select>
          </div>
          <Panel flush>
            {!loaded ? <RowsSkeleton /> : !list.length ? <EmptyState icon={Boxes} title="Aucun produit ne correspond" description="Modifiez la recherche ou ajoutez un produit dans Produits." /> : (
              <Table>
                <TableHeader><TableRow className="hover:bg-transparent">
                  <TableHead>Produit</TableHead><TableHead className="text-right">Quantité</TableHead><TableHead className="hidden text-right md:table-cell">Seuil</TableHead><TableHead>Statut</TableHead><TableHead className="hidden text-right lg:table-cell">Valeur</TableHead><TableHead className="hidden sm:table-cell"><span className="sr-only">Actions</span></TableHead>
                </TableRow></TableHeader>
                <TableBody>
                  {list.slice(current * 20, current * 20 + 20).map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="w-full max-w-0"><button type="button" className="block max-w-full truncate py-1 text-left font-medium underline-offset-4 hover:underline" aria-label={`Ajuster ${p.name}`} onClick={() => adjust(p.id)}>{p.name}</button></TableCell>
                      <TableCell className="num text-right">{toInput(p.quantity)}</TableCell>
                      <TableCell className="num hidden text-right text-muted-foreground md:table-cell">{toInput(p.min_stock)}</TableCell>
                      <TableCell><StockBadge quantity={p.quantity} min={p.min_stock} /></TableCell>
                      <TableCell className="num hidden text-right whitespace-nowrap text-muted-foreground lg:table-cell">{formatMoney(Math.round(Math.max(p.quantity, 0) * p.purchase_price))}</TableCell>
                      <TableCell className="hidden text-right sm:table-cell"><Button variant="ghost" size="sm" onClick={() => adjust(p.id)}>Ajuster</Button></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            <Pager page={current} pages={pages} total={list.length} onChange={setPage} />
          </Panel>
        </>
      ) : (
        <Panel flush>
          {!moves.length ? <EmptyState icon={ArrowDownUp} title="Aucun mouvement pour le moment" /> : (
            <Table>
              <TableHeader><TableRow className="hover:bg-transparent"><TableHead>Produit</TableHead><TableHead className="hidden sm:table-cell">Type</TableHead><TableHead className="hidden md:table-cell">Motif</TableHead><TableHead className="hidden text-right sm:table-cell">Date</TableHead><TableHead className="text-right">Quantité</TableHead></TableRow></TableHeader>
              <TableBody>
                {moves.map((m) => {
                  const when = new Date(m.occurred_at).toLocaleString('fr', { dateStyle: 'short', timeStyle: 'short' })
                  return (
                    <TableRow key={m.id}>
                      <TableCell className="w-full max-w-0"><span className="block truncate font-medium">{products.find((p) => p.id === m.product_id)?.name ?? 'Produit supprimé'}</span><span className="num block text-xs text-muted-foreground sm:hidden">{TYPES[m.type]}, {when}</span></TableCell>
                      <TableCell className="hidden whitespace-nowrap sm:table-cell">{TYPES[m.type]}</TableCell>
                      <TableCell className="hidden max-w-48 truncate text-muted-foreground md:table-cell">{m.reason}</TableCell>
                      <TableCell className="num hidden text-right whitespace-nowrap text-muted-foreground sm:table-cell">{when}</TableCell>
                      <TableCell className={`num text-right font-medium ${m.quantity > 0 ? 'text-success' : 'text-danger'}`}>{m.quantity > 0 && '+'}{toInput(m.quantity)}</TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}
        </Panel>
      )}

      {open && (
        <SidePanel title="Mouvement de stock" onClose={() => setOpen(false)}
          footer={<><Button variant="outline" onClick={() => setOpen(false)}>Annuler</Button><Button type="submit" form="move-form">Enregistrer</Button></>}>
          <form id="move-form" noValidate className="space-y-5" onSubmit={(e) => { e.preventDefault(); void submit() }}>
            <Field label="Produit" required {...(f.product ? { hint: `Stock actuel : ${toInput(products.find((p) => p.id === f.product)?.quantity ?? 0)}` } : {})}>
              {(ids) => <ProductPicker {...ids} products={products} value={f.product} onChange={(id) => set('product', id)} />}
            </Field>
            <fieldset>
              <legend className="mb-1.5 text-sm leading-none font-medium">Type de mouvement</legend>
              <div className="grid grid-cols-2 gap-2">
                {([['purchase', 'Entrée'], ['adjustment', 'Correction (+/−)'], ['damaged', 'Abîmé'], ['lost', 'Perdu'], ['expired', 'Périmé']] as const).map(([id, label]) => (
                  <Button type="button" key={id} variant="outline" aria-pressed={f.type === id} className={f.type === id ? 'border-primary bg-accent text-accent-foreground ring-1 ring-primary' : 'font-normal'} onClick={() => set('type', id)}>{label}</Button>
                ))}
              </div>
            </fieldset>
            <TextField label="Quantité" required value={f.quantity} hint={f.type === 'adjustment' ? 'Mettez − devant pour retirer, par exemple −2.' : undefined} onChange={(e) => set('quantity', e.target.value)} />
            {f.type === 'purchase' ? (
              <>
                <TextField label="Coût unitaire" suffix="DA" inputMode="decimal" hint="Vide : dernier prix d’achat." value={f.cost} onChange={(e) => set('cost', e.target.value)} />
                {suppliers.length > 0 && (
                  <Field label="Fournisseur">
                    {(ids) => (
                      <Select value={f.supplier || 'none'} onValueChange={(v) => set('supplier', v === 'none' ? '' : v)}>
                        <SelectTrigger {...ids}><SelectValue /></SelectTrigger>
                        <SelectContent><SelectItem value="none">Sans fournisseur</SelectItem>{suppliers.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
                      </Select>
                    )}
                  </Field>
                )}
              </>
            ) : <TextField label="Motif" value={f.reason} onChange={(e) => set('reason', e.target.value)} />}
            {message && <Notice tone="danger">{message}</Notice>}
          </form>
        </SidePanel>
      )}
    </div>
  )
}
