import { useLiveQuery } from 'dexie-react-hooks'
import { lazy, Suspense, useState, type FormEvent } from 'react'
import type { EpicerieDB, Product } from '../../db/db'
import { formatMoney, parseMoney, parseQuantity, toInput } from '../../lib/money'
import ProductForm from '../products/ProductForm'
import { savePurchase, type PurchaseLine } from './actions'

const BarcodeScanner = lazy(() => import('../products/BarcodeScanner'))
const box = 'w-full rounded-xl border border-slate-300 bg-white px-3 py-3'

export default function PurchasePage({ db }: { db: EpicerieDB }) {
  const products = useLiveQuery(() => db.products.filter((p) => !p.deleted_at).toArray(), [db]) ?? []
  const suppliers = useLiveQuery(() => db.suppliers.filter((s) => !s.deleted_at).toArray(), [db]) ?? []
  const [supplier, setSupplier] = useState('')
  const [lines, setLines] = useState<PurchaseLine[]>([])
  const [productId, setProductId] = useState('')
  const [quantity, setQuantity] = useState('')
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

  function scanned(code: string) {
    setScanning(false)
    const found = products.find((p) => p.barcode === code)
    if (found) choose(found)
    else setCreating(code)
  }

  function addLine(event: FormEvent) {
    event.preventDefault()
    const amount = parseQuantity(quantity)
    const price = parseMoney(cost)
    if (!productId || !amount || price === null) return setMessage('Choisissez un produit, une quantité et un prix d’achat.')
    setLines([...lines, { productId, quantity: amount, unitCost: price, expiry: expiry || null }])
    choose(undefined)
    setQuantity('')
    setExpiry('')
  }

  async function validate() {
    try {
      await savePurchase(db, lines, supplier || null)
      setLines([])
      setSupplier('')
      setMessage('Livraison enregistrée.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Enregistrement impossible.')
    }
  }

  if (creating !== null) {
    return (
      <ProductForm
        db={db}
        product={null}
        initialBarcode={creating}
        onClose={(id) => {
          setCreating(null)
          if (id) void db.products.get(id).then(choose)
        }}
      />
    )
  }

  return (
    <form onSubmit={addLine} className="space-y-3">
      <select aria-label="Fournisseur" className={box} value={supplier} onChange={(e) => setSupplier(e.target.value)}>
        <option value="">Sans fournisseur</option>
        {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
      </select>
      <button type="button" className={`${box} font-semibold text-emerald-800`} onClick={() => setScanning(true)}>Scanner un code-barres</button>
      <select aria-label="Produit" className={box} value={productId} onChange={(e) => choose(products.find((p) => p.id === e.target.value))}>
        <option value="">Choisir un produit</option>
        {[...products].sort((a, b) => a.name.localeCompare(b.name, 'fr')).map((p) => (
          <option key={p.id} value={p.id}>{p.name} (stock {toInput(p.quantity)})</option>
        ))}
      </select>
      <button type="button" className="py-1 text-emerald-800 underline" onClick={() => setCreating('')}>Le produit n’existe pas encore</button>
      <label className="block text-sm font-medium">Quantité
        <input inputMode="decimal" className={box} value={quantity} onChange={(e) => setQuantity(e.target.value)} />
      </label>
      <label className="block text-sm font-medium">Prix d’achat unitaire (DA)
        <input inputMode="decimal" className={box} value={cost} onChange={(e) => setCost(e.target.value)} />
      </label>
      <label className="block text-sm font-medium">Date d’expiration (facultatif)
        <input type="date" className={box} value={expiry} onChange={(e) => setExpiry(e.target.value)} />
      </label>
      {message && <p role="status" className="text-sm font-semibold">{message}</p>}
      <button type="submit" className="w-full rounded-xl border border-emerald-700 bg-white py-3 font-semibold text-emerald-800">+ Ajouter à la livraison</button>
      {lines.map((l, i) => (
        <div key={i} className="flex items-center justify-between gap-2 rounded-2xl bg-white p-3 shadow-sm">
          <span>{products.find((p) => p.id === l.productId)?.name} × {toInput(l.quantity)}{l.expiry && <small className="block text-slate-500">expire le {l.expiry}</small>}</span>
          <span className="ml-auto font-semibold">{formatMoney(Math.round(l.quantity * l.unitCost))}</span>
          <button type="button" aria-label="Retirer" className="h-11 w-11 text-red-700" onClick={() => setLines(lines.filter((_, j) => j !== i))}>✕</button>
        </div>
      ))}
      {lines.length > 0 && (
        <button type="button" onClick={() => void validate()} className="w-full rounded-xl bg-emerald-700 py-3 font-semibold text-white">
          Valider la livraison · {formatMoney(lines.reduce((s, l) => s + Math.round(l.quantity * l.unitCost), 0))}
        </button>
      )}
      {scanning && (
        <Suspense fallback={null}>
          <BarcodeScanner onClose={() => setScanning(false)} onDetected={scanned} />
        </Suspense>
      )}
    </form>
  )
}
