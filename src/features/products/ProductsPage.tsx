import { DIVERS } from '../../db/db'
import { useLiveQuery } from 'dexie-react-hooks'
import { lazy, Suspense, useEffect, useState } from 'react'
import type { EpicerieDB, Product } from '../../db/db'
import Button from '../../components/ui/Button'
import { formatMoney, toInput } from '../../lib/money'
import ProductForm from './ProductForm'
import { deleteProduct } from './actions'
import { listCatalog, type CatalogItem } from './catalog'
import { suggestPrice } from './estimate'

const BarcodeScanner = lazy(() => import('./BarcodeScanner'))

const normalize = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

export default function ProductsPage({ db }: { db: EpicerieDB }) {
  const all = useLiveQuery(() => db.products.toArray(), [db])
  const [search, setSearch] = useState('')
  const [scanning, setScanning] = useState(false)
  const [editing, setEditing] = useState<{ product: Product | null; barcode: string; item?: CatalogItem } | null>(null)
  const [catalog, setCatalog] = useState<CatalogItem[]>([])
  const [page, setPage] = useState(0)
  const [more, setMore] = useState(false)
  const [catalogError, setCatalogError] = useState('')
  const text = search.trim()

  // Produits du catalogue pas encore dans le magasin : affichés avec un stock à 0.
  useEffect(() => {
    let active = true
    const timer = setTimeout(() => {
      listCatalog(text, page).then((list) => {
        if (!active) return
        setCatalog((old) => (page ? [...old, ...list] : list))
        setMore(list.length === 30)
        setCatalogError('')
      }).catch((e: Error) => { if (active) setCatalogError(e.message) })
    }, 300)
    return () => { active = false; clearTimeout(timer) }
  }, [text, page])

  const [category, setCategory] = useState('')
  const [sort, setSort] = useState('name')

  if (editing) {
    return <ProductForm db={db} product={editing.product} initialBarcode={editing.barcode} initialItem={editing.item} onClose={() => setEditing(null)} />
  }

  const query = normalize(search.trim())
  const products = (all ?? [])
    .filter((p) => !p.deleted_at && p.name !== DIVERS && (normalize(p.name).includes(query) || (p.barcode ?? '').includes(query)))
    .filter((p) => !category || p.quantity <= p.min_stock)
    .sort((a, b) => sort === 'stock' ? a.quantity - b.quantity : sort === 'price' ? a.sale_price - b.sale_price : a.name.localeCompare(b.name, 'fr'))

  function scanned(code: string) {
    setScanning(false)
    const found = (all ?? []).find((p) => !p.deleted_at && p.name !== DIVERS && p.barcode === code)
    if (found) setEditing({ product: found, barcode: code })
    else setEditing({ product: null, barcode: code })
  }

  const unknownBarcode = /^\d{6,}$/.test(search.trim()) && products.length === 0 ? search.trim() : ''

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <input
          type="search"
          aria-label="Rechercher un produit"
          placeholder="Nom ou code-barres"
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(0); setCatalog([]) }}
          className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-3"
        />
        <Button variant="secondary" onClick={() => setScanning(true)}>Scanner</Button>
      </div>
      <div className="flex gap-2 overflow-x-auto pb-1">
        {[{ id: '', name: 'Tous' }, { id: 'low', name: 'Stock faible' }].map((c) => (
          <button key={c.id} type="button" aria-pressed={category === c.id} onClick={() => setCategory(c.id)}
            className={`min-h-11 shrink-0 rounded-full px-4 text-sm font-semibold ${category === c.id ? 'bg-emerald-700 text-white' : 'border border-slate-200 bg-white text-slate-700'}`}>
            {c.name}
          </button>
        ))}
      </div>
      <select aria-label="Trier" className="min-h-11 w-full rounded-xl border border-slate-200 px-3" value={sort} onChange={(e) => setSort(e.target.value)}>
        <option value="name">Par nom</option><option value="stock">Par stock</option><option value="price">Par prix</option>
      </select>
      <Button className="w-full" onClick={() => setEditing({ product: null, barcode: unknownBarcode })}>
        {unknownBarcode ? 'Créer ce produit' : '+ Ajouter un produit'}
      </Button>

      {all && products.length === 0 && <p className="py-6 text-center text-sm text-slate-600">Aucun produit.</p>}

      <ul className="space-y-2">
        {products.map((p) => (
          <li key={p.id}>
            <button
              type="button"
              onClick={() => setEditing({ product: p, barcode: '' })}
              className="flex w-full items-center justify-between gap-3 rounded-2xl bg-white p-4 text-left shadow-sm"
            >
              <span aria-hidden="true" className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-emerald-100 text-lg font-bold text-emerald-900">{p.name.charAt(0).toUpperCase()}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{p.name}</span>
                <span className="block text-sm text-slate-600">Stock : {toInput(p.quantity)} · Marge : {formatMoney(p.sale_price - p.purchase_price)}</span>
                {p.quantity <= p.min_stock && <span className="text-sm font-semibold text-amber-700">Stock faible</span>}
              </span>
              <span className="shrink-0 font-semibold text-emerald-800">{formatMoney(p.sale_price)}</span>
            </button>
            <div className="flex justify-end gap-4 px-4 text-sm">
              <button type="button" className="py-2 text-emerald-800 underline" onClick={() => setEditing({ product: p, barcode: '' })}>Modifier</button>
              <button type="button" className="py-2 text-red-700 underline" onClick={() => { if (window.confirm(`Supprimer « ${p.name} » ?`)) void deleteProduct(db, p.id) }}>Supprimer</button>
            </div>
          </li>
        ))}
      </ul>

      {!category && (
        <>
          <h2 className="pt-2 font-semibold">Catalogue (stock 0)</h2>
          {catalogError && <p role="alert" className="text-sm text-red-700">{catalogError}</p>}
          {!catalogError && !catalog.length && <p className="text-sm text-slate-600">Aucun résultat.</p>}
          <ul className="space-y-2">
            {catalog.filter((c) => !(all ?? []).some((p) => !p.deleted_at && p.name !== DIVERS && p.barcode === c.code_barre)).map((c) => (
              <li key={c.code_barre} className="flex items-center justify-between gap-3 rounded-2xl bg-white p-4 shadow-sm">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{c.designation}</span>
                  <span className="block text-sm text-slate-600">Stock : 0 · {suggestPrice(c).sale} DA</span>
                </span>
                <button type="button" className="py-2 text-sm text-emerald-800 underline" onClick={() => setEditing({ product: null, barcode: c.code_barre, item: c })}>Modifier</button>
              </li>
            ))}
          </ul>
          {more && <Button variant="secondary" className="w-full" onClick={() => setPage(page + 1)}>Voir plus</Button>}
        </>
      )}

      {scanning && (
        <Suspense fallback={null}>
          <BarcodeScanner onClose={() => setScanning(false)} onDetected={scanned} />
        </Suspense>
      )}
    </div>
  )
}
