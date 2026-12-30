import { useScanner } from '../../lib/scanner'
import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronRight, PackagePlus, Plus, ScanBarcode, Truck, X } from 'lucide-react'
import { lazy, Suspense, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { EmptyState, Field, Notice, Panel, RowsSkeleton, Segmented, TextField } from '../../components/shop/kit'
import ProductPicker from '../../components/shop/ProductPicker'
import { Button } from '../../components/ui/button'
import { DIVERS, type EpicerieDB, type Product } from '../../db/db'
import { formatMoney, parseMoney, parseQuantity, toInput } from '../../lib/money'
import ProductForm from '../products/ProductForm'
import { savePurchase, type PurchaseLine } from './actions'

const BarcodeScanner = lazy(() => import('../products/BarcodeScanner'))

export default function PurchasePage({ db }: { db: EpicerieDB }) {
  const [tab, setTab] = useState<'new' | 'history'>('new')
  const history = useLiveQuery(async () => ({
    purchases: (await db.purchases.toArray()).sort((a, b) => b.purchased_at.localeCompare(a.purchased_at)),
    names: new Map((await db.products.toArray()).map((p) => [p.id, p.name])),
  }), [db])
  return (
    <div className="space-y-4">
      <Segmented label="Achats" className="sm:w-fit" options={[['new', 'Nouvel achat'], ['history', 'Historique']] as const} value={tab} onChange={setTab} />
      {/* masqué plutôt que démonté : la saisie en cours est conservée */}
      <div hidden={tab !== 'new'}><NewPurchase db={db} /></div>
      {tab === 'history' && (
        <Panel flush>
          {!history ? <RowsSkeleton /> : !history.purchases.length ? <EmptyState icon={Truck} title="Aucun achat enregistré" description="Chaque livraison saisie apparaît ici avec son détail." /> : (
            <div className="divide-y">
              {history.purchases.map((a) => (
                <details key={a.id} className="group">
                  <summary className="flex min-h-12 list-none items-center gap-3 px-4 py-2.5 text-sm hover:bg-muted/60 [&::-webkit-details-marker]:hidden">
                    <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" />
                    <span className="num">{new Date(a.purchased_at).toLocaleString('fr', { dateStyle: 'medium', timeStyle: 'short' })}</span>
                    <span className="hidden text-muted-foreground sm:inline">{a.purchase_items.length} produit{a.purchase_items.length > 1 ? 's' : ''}</span>
                    <b className="num ml-auto font-medium">{formatMoney(a.total)}</b>
                  </summary>
                  <ul className="space-y-1 bg-muted/40 py-3 pr-4 pl-11 text-sm">
                    {a.purchase_items.map((i, n) => <li key={n} className="flex justify-between gap-3"><span className="min-w-0">{history.names.get(i.product_id) ?? 'Produit supprimé'}</span><span className="num">× {toInput(i.quantity)}</span></li>)}
                  </ul>
                </details>
              ))}
            </div>
          )}
        </Panel>
      )}
    </div>
  )
}

function NewPurchase({ db }: { db: EpicerieDB }) {
  const products = useLiveQuery(() => db.products.filter((p) => !p.deleted_at && p.name !== DIVERS).toArray(), [db]) ?? []
  const [lines, setLines] = useState<PurchaseLine[]>([])
  const [productId, setProductId] = useState('')
  const [quantity, setQuantity] = useState('1')
  const [cost, setCost] = useState('')
  const [expiry, setExpiry] = useState('')
  const [scanning, setScanning] = useState(false)
  const [creating, setCreating] = useState<string | null>(null) // code-barres du nouveau produit
  const [message, setMessage] = useState('')

  function choose(product: Product | undefined) {
    setProductId(product?.id ?? '')
    setCost(product ? toInput(product.purchase_price / 100) : '')
    setMessage('')
  }

  useScanner((code) => scanned(code))

  function scanned(code: string) {
    setScanning(false)
    const found = products.find((p) => p.barcode === code)
    if (found) choose(found)
    else setCreating(code)
  }

  function addLine(event: FormEvent) {
    event.preventDefault()
    if (!current) return setMessage('Choisissez un produit, une quantité et un prix d’achat.')
    setLines([...lines, current])
    choose(undefined)
    setQuantity('1')
    setExpiry('')
  }

  const amount = parseQuantity(quantity)
  const price = parseMoney(cost)
  const current: PurchaseLine | null = productId && amount && price !== null ? { productId, quantity: amount, unitCost: price, expiry: expiry || null } : null
  const all = current ? [...lines, current] : lines

  async function validate() {
    try {
      // Un seul produit : inutile de l'ajouter d'abord à la liste.
      if (productId && !current) return setMessage('Vérifiez la quantité et le prix d’achat.')
      await savePurchase(db, current ? [...lines, current] : lines, null)
      setLines([])
      choose(undefined)
      setQuantity('1')
      setExpiry('')
      setMessage('')
      toast.success('Achat enregistré, stock mis à jour.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Enregistrement impossible.')
    }
  }

  const sum = all.reduce((s, l) => s + Math.round(l.quantity * l.unitCost), 0)
  const row = (l: PurchaseLine, key: number, draft: boolean) => (
    <li key={key} className="flex items-center gap-3 px-4 py-2.5 text-sm">
      <span className="min-w-0 flex-1">
        <span className="block font-medium break-words">{products.find((p) => p.id === l.productId)?.name}</span>
        <span className="num block text-[13px] text-muted-foreground">{toInput(l.quantity)} × {formatMoney(l.unitCost)}{l.expiry && `, expire le ${new Date(`${l.expiry}T00:00`).toLocaleDateString('fr')}`}</span>
      </span>
      <span className="num font-medium">{formatMoney(Math.round(l.quantity * l.unitCost))}</span>
      <Button variant="ghost" size="icon-sm" aria-label="Retirer" className="-mr-1.5 text-muted-foreground" onClick={() => { if (draft) choose(undefined); else setLines(lines.filter((_, j) => j !== key)) }}><X /></Button>
    </li>
  )

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
      {creating !== null && (
        <ProductForm db={db} product={null} initialBarcode={creating}
          onClose={(id) => { setCreating(null); if (id) void db.products.get(id).then(choose) }} />
      )}
      {scanning && <Suspense fallback={null}><BarcodeScanner onClose={() => setScanning(false)} onDetected={scanned} /></Suspense>}

      <Panel title="Produit reçu" action={<Button variant="outline" size="sm" onClick={() => setScanning(true)}><ScanBarcode />Scanner</Button>}>
        <form onSubmit={addLine} noValidate className="space-y-4">
          <div>
            <Field label="Produit" required>{(ids) => <ProductPicker {...ids} products={products} value={productId} onChange={(id) => choose(products.find((p) => p.id === id))} />}</Field>
            <Button type="button" variant="link" size="sm" className="mt-1 px-0" onClick={() => setCreating('')}><PackagePlus />Le produit n’existe pas encore</Button>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <TextField label="Quantité" required inputMode="decimal" value={quantity} error={quantity && !amount ? 'Quantité invalide' : undefined} onChange={(e) => setQuantity(e.target.value)} />
            <TextField label="Prix d’achat unitaire" required suffix="DA" inputMode="decimal" value={cost} error={cost && price === null ? 'Prix invalide' : undefined} onChange={(e) => setCost(e.target.value)} />
            <TextField label="Date d’expiration" type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} />
            {expiry && <Button type="button" variant="ghost" onClick={() => setExpiry('')}>✕ Retirer la date</Button>}
          </div>
          {message && <Notice tone="danger">{message}</Notice>}
          <Button type="submit" variant="outline"><Plus />Ajouter un autre produit</Button>
        </form>
      </Panel>

      <Panel flush title={`Livraison${all.length ? ` (${all.length})` : ''}`} className="lg:sticky lg:top-20">
        {!all.length ? <EmptyState icon={Truck} title="Aucun produit" description="Choisissez les produits reçus, puis enregistrez l’achat." /> : (
          <>
            <ul className="divide-y">{lines.map((l, i) => row(l, i, false))}{current && row(current, lines.length, true)}</ul>
            <div className="space-y-3 border-t p-4">
              <p className="flex items-baseline justify-between"><span className="text-sm text-muted-foreground">Total de l’achat</span><b className="num text-xl font-semibold">{formatMoney(sum)}</b></p>
              <Button size="lg" className="w-full" onClick={() => void validate()}>Enregistrer l’achat</Button>
            </div>
          </>
        )}
      </Panel>
    </div>
  )
}
