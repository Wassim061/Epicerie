import { useLiveQuery } from 'dexie-react-hooks'
import { lazy, Suspense, useEffect, useState, type FormEvent, type InputHTMLAttributes } from 'react'
import type { EpicerieDB, Product } from '../../db/db'
import { parseMoney, parseQuantity, toInput } from '../../lib/money'
import { addCategory, deleteProduct, saveProduct } from './actions'
import { findInCatalog, searchCatalog, type CatalogItem } from './catalog'
import { suggestPrice } from './estimate'
import { declareLoss, type LossType } from '../stock/actions'

const BarcodeScanner = lazy(() => import('./BarcodeScanner'))

const inputClass = 'mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-base'

function Field({ label, ...props }: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block text-sm font-medium">
      {label}
      <input {...props} className={inputClass} />
    </label>
  )
}

interface Props {
  db: EpicerieDB
  product: Product | null
  initialBarcode: string
  initialItem?: CatalogItem // choisi à la caisse dans le catalogue, ou nom tapé
  onClose: (savedId?: string) => void
}

export default function ProductForm({ db, product, initialBarcode, initialItem, onClose }: Props) {
  const initial = initialItem ? suggestPrice(initialItem) : null
  const categories = useLiveQuery(() => db.categories.toArray(), [db]) ?? []
  const [name, setName] = useState(product?.name ?? initialItem?.designation ?? '')
  const [barcode, setBarcode] = useState(product?.barcode ?? initialBarcode)
  const [categoryId, setCategoryId] = useState(product?.category_id ?? '')
  const [newCategory, setNewCategory] = useState('')
  const [purchase, setPurchase] = useState(product ? toInput(product.purchase_price / 100) : initial?.purchase ?? '')
  const [sale, setSale] = useState(product ? toInput(product.sale_price / 100) : initial?.sale ?? '')
  const [quantity, setQuantity] = useState(product ? toInput(product.quantity) : '')
  const [minStock, setMinStock] = useState(product ? toInput(product.min_stock) : '')
  const [lossQuantity, setLossQuantity] = useState('')
  const [lossType, setLossType] = useState<LossType>('damaged')
  const [scanning, setScanning] = useState(false)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  const [estimated, setEstimated] = useState(initial?.estimated ?? false)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<CatalogItem[]>([])

  // Nouveau produit : le nom vient du catalogue dès que le code-barres est connu.
  useEffect(() => {
    if (product || barcode.trim().length < 6) return
    let active = true
    void findInCatalog(barcode.trim()).then((item) => {
      if (!active || !item) return
      setName((old) => old || item.designation)
      // Prix proposés : ne remplacent jamais un prix déjà saisi.
      const price = suggestPrice(item)
      setPurchase((old) => old || price.purchase)
      setSale((old) => old || price.sale)
      setEstimated(price.estimated)
    })
    return () => { active = false }
  }, [barcode, product])

  async function search() {
    if (query.trim().length < 3) return setMessage('Tapez au moins 3 lettres.')
    try {
      const found = await searchCatalog(query.trim())
      setResults(found)
      setMessage(found.length ? '' : 'Rien trouvé dans le catalogue.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Erreur.')
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    const purchasePrice = parseMoney(purchase || '0')
    const salePrice = parseMoney(sale)
    // Un stock négatif existant peut rester tel quel.
    const amount =
      product && quantity === toInput(product.quantity) ? product.quantity : parseQuantity(quantity || '0')
    const minimum = parseQuantity(minStock || '0')

    if (!name.trim()) return setMessage('Le nom est obligatoire.')
    if (purchasePrice === null || salePrice === null) return setMessage('Prix invalide. Exemple : 125,50')
    if (amount === null || minimum === null) return setMessage('Quantité invalide. Exemple : 2 ou 0,5')

    setBusy(true)
    try {
      const id = await saveProduct(
        db,
        {
          name,
          barcode,
          category_id: categoryId || null,
          purchase_price: purchasePrice,
          sale_price: salePrice,
          quantity: amount,
          min_stock: minimum,
          expiry_date: '',
        },
        product,
      )
      onClose(id)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Enregistrement impossible.')
      setBusy(false)
    }
  }

  async function declare() {
    const amount = parseQuantity(lossQuantity)
    if (!product || !amount) return setMessage('Quantité perdue invalide.')
    try {
      await declareLoss(db, product.id, lossType, amount)
      onClose()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Enregistrement impossible.')
    }
  }

  async function createCategory() {
    if (!newCategory.trim()) return
    setCategoryId(await addCategory(db, newCategory))
    setNewCategory('')
  }

  async function remove() {
    if (!product || !window.confirm(`Supprimer « ${product.name} » ?`)) return
    await deleteProduct(db, product.id)
    onClose()
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="space-y-3">
      <h2 className="text-lg font-semibold">{product ? 'Modifier le produit' : 'Nouveau produit'}</h2>
      {!product && (
        <div className="space-y-2 rounded-xl bg-emerald-50 p-3">
          <div className="flex items-end gap-2">
            <div className="flex-1"><Field label="Chercher dans le catalogue" value={query} onChange={(e) => setQuery(e.target.value)} /></div>
            <button type="button" onClick={() => void search()} className="rounded-xl bg-emerald-700 px-4 py-3 text-white">Chercher</button>
          </div>
          {results.map((r) => (
            <button type="button" key={r.code_barre} className="block w-full rounded-lg bg-white p-2 text-left text-sm"
              onClick={() => {
                const price = suggestPrice(r)
                setName(r.designation); setBarcode(r.code_barre); setPurchase(price.purchase); setSale(price.sale); setEstimated(price.estimated); setResults([])
              }}>
              {r.designation} <span className="text-slate-500">· {r.code_barre}</span>
            </button>
          ))}
        </div>
      )}
      <Field label="Nom" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
      <Field label="Code-barres" inputMode="numeric" value={barcode} onChange={(e) => setBarcode(e.target.value)} />
      <button type="button" onClick={() => setScanning(true)} className="w-full rounded-xl border border-emerald-700 py-3 text-emerald-800">
        Scanner le code-barres
      </button>
      <label className="block text-sm font-medium">
        Catégorie
        <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={inputClass}>
          <option value="">Sans catégorie</option>
          {categories
            .filter((c) => !c.deleted_at)
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
        </select>
      </label>
      <div className="flex items-end gap-2">
        <div className="flex-1">
          <Field label="Nouvelle catégorie" maxLength={80} value={newCategory} onChange={(e) => setNewCategory(e.target.value)} />
        </div>
        <button type="button" onClick={() => void createCategory()} disabled={!newCategory.trim()} className="rounded-xl bg-slate-200 px-4 py-3 disabled:opacity-50">
          Ajouter
        </button>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Prix d'achat (facultatif)" inputMode="decimal" value={purchase} onChange={(e) => setPurchase(e.target.value)} />
        <Field label="Prix de vente (DA)" required inputMode="decimal" value={sale} onChange={(e) => setSale(e.target.value)} />
        {product && <Field label="Stock (correction)" inputMode="decimal" value={quantity} onChange={(e) => setQuantity(e.target.value)} />}
        <Field label="Alerte stock ≤ (facultatif)" inputMode="decimal" value={minStock} onChange={(e) => setMinStock(e.target.value)} />
      </div>
      {estimated && <p className="rounded-xl bg-amber-100 p-3 text-sm font-semibold text-amber-900">⚠ Prix estimés, pas réels : corrigez-les avant d’enregistrer.</p>}
      {!product && <p className="text-sm text-slate-600">La quantité et la date d’expiration se saisissent ensuite dans « Achat ».</p>}
      {message && (
        <p role="alert" className="text-sm text-red-700">
          {message}
        </p>
      )}
      <button type="submit" disabled={busy} className="w-full rounded-xl bg-emerald-700 py-3 font-semibold text-white disabled:opacity-50">
        Enregistrer
      </button>
      <button type="button" onClick={() => onClose()} className="w-full rounded-xl bg-slate-200 py-3">
        Annuler
      </button>
      {product && (
        <fieldset className="space-y-2 rounded-xl border border-slate-300 p-3">
          <legend className="px-1 text-sm font-semibold">Déclarer une perte</legend>
          <select aria-label="Type de perte" value={lossType} onChange={(e) => setLossType(e.target.value as LossType)} className={inputClass}>
            <option value="damaged">Abîmé</option>
            <option value="lost">Perdu</option>
            <option value="expired">Périmé</option>
          </select>
          <Field label="Quantité perdue" inputMode="decimal" value={lossQuantity} onChange={(e) => setLossQuantity(e.target.value)} />
          <button type="button" onClick={() => void declare()} className="w-full rounded-xl border border-red-300 py-3 text-red-700">
            Enregistrer la perte
          </button>
        </fieldset>
      )}
      {product && (
        <button type="button" onClick={() => void remove()} className="w-full py-3 text-red-700 underline">
          Supprimer le produit
        </button>
      )}
      {scanning && (
        <Suspense fallback={null}>
          <BarcodeScanner
            onClose={() => setScanning(false)}
            onDetected={(code) => {
              setBarcode(code)
              setScanning(false)
            }}
          />
        </Suspense>
      )}
    </form>
  )
}
