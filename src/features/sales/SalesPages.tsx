import { DIVERS } from '../../db/db'
import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, lazy, Suspense, useRef, useState } from 'react'
import type { EpicerieDB, Product } from '../../db/db'
import { Flip, gsap, useGSAP } from '../../app/gsap'
import Button from '../../components/ui/Button'
import { formatMoney, parseMoney, parseQuantity, toInput } from '../../lib/money'
import { saveSale, subtotal } from './actions'
import TodaySales from './TodaySales'
import ProductForm from '../products/ProductForm'
import { saveProduct } from '../products/actions'
import { suggestPrice } from '../products/estimate'
import { findInCatalog, searchCatalog, type CatalogItem } from '../products/catalog'
import { beep, unlockSound } from '../../lib/beep'

const BarcodeScanner = lazy(() => import('../products/BarcodeScanner'))

const box = 'min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3'
const card = 'rounded-2xl bg-white p-3 shadow-sm'

export function SalePage({ db }: { db: EpicerieDB }) {
  const products = useLiveQuery(() => db.products.filter((p) => !p.deleted_at && p.name !== DIVERS).toArray(), [db]) ?? []
  const [search, setSearch] = useState('')
  const [cart, setCart] = useState<Record<string, string>>({})
  const [discount, setDiscount] = useState('')
  const [received, setReceived] = useState('')
  const [method, setMethod] = useState('Espèces')
  const [unknown, setUnknown] = useState('') // code scanné absent du magasin
  const [creating, setCreating] = useState<{ barcode: string; item?: CatalogItem } | null>(null)
  const [hits, setHits] = useState<CatalogItem[]>([])
  const [error, setError] = useState('')
  const [done, setDone] = useState('')
  const [scanning, setScanning] = useState(false)
  const saleId = useRef(crypto.randomUUID())

  const customers = useLiveQuery(() => db.customers.filter((c) => !c.deleted_at).toArray(), [db]) ?? []
  const [customer, setCustomer] = useState('')
  const [scanInfo, setScanInfo] = useState<{ text: string; tone?: 'ok' | 'error' }>({ text: '' })
  const [free, setFree] = useState<{ name: string; price: number }[]>([])
  const [freeAmount, setFreeAmount] = useState('')
  const root = useRef<HTMLDivElement>(null)
  const flip = useRef<ReturnType<typeof Flip.getState> | null>(null)

  // Mémorise les positions avant de modifier le panier, pour que Flip anime le déplacement.
  function updateCart(update: (c: Record<string, string>) => Record<string, string>) {
    const items = root.current?.querySelectorAll('[data-flip-id]')
    if (items && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) flip.current = Flip.getState(items)
    setCart(update)
  }

  const add = (id: string) => updateCart((c) => ({ ...c, [id]: toInput((parseQuantity(c[id] ?? '0') ?? 0) + 1) }))

  useGSAP(() => {
    if (!flip.current || !root.current) return
    Flip.from(flip.current, {
      targets: root.current.querySelectorAll('[data-flip-id]'),
      duration: 0.25,
      onEnter: (els) => gsap.fromTo(els, { autoAlpha: 0, scale: 0.95 }, { autoAlpha: 1, scale: 1, duration: 0.25 }),
    })
    flip.current = null
  }, { dependencies: [Object.keys(cart).join()], scope: root })

  const q = search.trim().toLowerCase()
  const found = q ? products.filter((p) => p.name.toLowerCase().includes(q) || p.barcode === q).slice(0, 8) : []
  const lines = Object.entries(cart).map(([id, text]) => ({ product: products.find((p) => p.id === id), id, text, quantity: parseQuantity(text) ?? 0 }))
  const reduction = discount ? (parseMoney(discount) ?? -1) : 0
  const total = lines.reduce((s, l) => s + subtotal(l.quantity, l.product?.sale_price ?? 0), 0) + free.reduce((s, f) => s + f.price, 0) - Math.max(reduction, 0)
  const paid = parseMoney(received) ?? 0
  const count = lines.length + free.length

  // Accepte « 80 » ou « 20*4 ».
  function addFree() {
    const parts = freeAmount.split(/[*x×]/).map((v) => v.trim())
    const price = parseMoney(parts[0])
    const times = parts.length === 2 ? Number(parts[1].replace(',', '.')) : 1
    if (!price || !(times > 0) || parts.length > 2) return setError('Saisissez un prix, par exemple 80 ou 20*4.')
    setFree([...free, { name: `Montant libre${times !== 1 ? ` (${parts[0]} × ${times})` : ''}`, price: Math.round(price * times) }])
    setFreeAmount('')
    setError('')
    setDone('')
  }

  const pending = useRef(new Set<string>()) // évite de créer deux fois le même produit

  // Produit du catalogue jamais vendu ici : enregistré avec stock 0, puis mis au panier.
  async function addFromCatalog(item: CatalogItem, code: string) {
    if (pending.current.has(code)) return
    pending.current.add(code)
    try {
      const price = suggestPrice(item)
      const existing = await db.products.filter((p) => !p.deleted_at && p.barcode === code).first()
      const id = existing?.id ?? await saveProduct(db, {
        name: item.designation, barcode: code, category_id: null,
        purchase_price: parseMoney(price.purchase) ?? 0, sale_price: parseMoney(price.sale) ?? 0,
        quantity: 0, min_stock: 0, expiry_date: '',
      }, null)
      add(id)
      setSearch('')
      beep(true)
      setScanInfo({ text: `✓ ${item.designation} · ${price.sale} DA`, tone: 'ok' })
    } catch (e) {
      beep(false)
      setError(e instanceof Error ? e.message : 'Ajout impossible.')
    } finally {
      pending.current.delete(code)
    }
  }

  async function changePrice(product: Product) {
    const text = window.prompt(`Prix de vente (DA) : ${product.name}`, toInput(product.sale_price / 100))
    if (text === null) return
    const price = parseMoney(text)
    if (price === null) return window.alert('Prix invalide.')
    await saveProduct(db, { ...product, barcode: product.barcode ?? '', sale_price: price, expiry_date: '' }, product)
  }

  function scanned(code: string) {
    setDone('')
    const p = products.find((x) => x.barcode === code)
    setUnknown('')
    if (!p) {
      setScanInfo({ text: `Recherche : ${code}…` })
      void findInCatalog(code).then((item) => {
        if (item) return addFromCatalog(item, code)
        beep(false)
        setUnknown(code)
        setScanInfo({ text: `✕ Code inconnu (ou pas d’Internet) : ${code}`, tone: 'error' })
      }).catch(() => { beep(false); setUnknown(code); setScanInfo({ text: '✕ Catalogue inaccessible', tone: 'error' }) })
      return
    }
    beep(true)
    setError('')
    add(p.id)
    setScanInfo({ text: `✓ ${p.name} · ${formatMoney(p.sale_price)}`, tone: 'ok' })
  }

  async function validate() {
    setError('')
    try {
      const sale = await saveSale(db, saleId.current, [...lines.map((l) => ({ product_id: l.id, quantity: l.quantity })), ...free.map((f) => ({ product_id: '', quantity: 1, ...f }))], reduction, method, received.trim() ? paid : total, method === 'Crédit' ? customer : null)
      saleId.current = crypto.randomUUID()
      setCart({}); setFree([]); setCustomer(''); setMethod('Espèces'); setDiscount(''); setReceived(''); setSearch('')
      setDone(`Vente enregistrée : ${formatMoney(sale.total)}${method === 'Espèces' ? ` · Monnaie : ${formatMoney(sale.paid - sale.total)}` : ''}`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Enregistrement impossible.')
    }
  }

  // Recherche aussi dans le catalogue commun (après une courte pause de frappe).
  useEffect(() => {
    setHits([])
    if (q.length < 3) return
    let active = true
    const timer = setTimeout(() => {
      searchCatalog(q).then((list) => { if (active) setHits(list) }).catch(() => {})
    }, 400)
    return () => { active = false; clearTimeout(timer) }
  }, [q])
  const newHits = hits.filter((h) => !products.some((p) => p.barcode === h.code_barre)).slice(0, 8)

  if (creating) {
    return <ProductForm db={db} product={null} initialBarcode={creating.barcode} initialItem={creating.item}
      onClose={(id) => { setCreating(null); if (id) { add(id); setSearch('') } }} />
  }

  return (
    <div ref={root} className="space-y-3">
      {done && !count && <p role="status" className="rounded-xl bg-emerald-100 p-4 font-semibold text-emerald-900">✓ {done}</p>}
      <div className="flex gap-2">
        <input type="search" aria-label="Rechercher" placeholder="Nom ou code-barres" className={`${box} min-w-0 flex-1`} value={search} onChange={(e) => setSearch(e.target.value)} />
        <Button onClick={() => { unlockSound(); setUnknown(''); setScanInfo({ text: '' }); setScanning(true) }}>Scanner</Button>
      </div>
      {q.length >= 3 && (
        <div className="space-y-1">
          {newHits.map((h) => (
            <button type="button" key={h.code_barre} className="block w-full rounded-xl border border-dashed border-emerald-700 bg-white p-3 text-left text-sm"
              onClick={() => void addFromCatalog(h, h.code_barre)}>+ {h.designation} <span className="text-slate-500">(catalogue)</span></button>
          ))}
          <button type="button" className="py-2 text-sm text-emerald-800 underline"
            onClick={() => setCreating({ barcode: '', item: { code_barre: '', designation: search.trim(), prix_achat: null, prix_vente: null } })}>
            + Créer « {search.trim()} » sans code-barres
          </button>
        </div>
      )}
      {scanning && (
        <Suspense fallback={null}>
          <BarcodeScanner onClose={() => setScanning(false)} onDetected={scanned} continuous status={scanInfo.text} tone={scanInfo.tone}>
            {unknown && (
              <button type="button" className="rounded-xl bg-white py-3 font-semibold text-emerald-800"
                onClick={() => { setCreating({ barcode: unknown }); setUnknown(''); setScanning(false) }}>+ Ajouter ce produit</button>
            )}
            <div className="min-h-0 flex-1 divide-y divide-slate-100 overflow-y-auto rounded-2xl bg-white px-3 text-slate-900">
              {!count && <p className="py-6 text-center text-slate-500">Scannez un produit pour commencer.</p>}
              {[...lines].reverse().map((l) => (
                <div key={l.id} className="space-y-1 py-2">
                  <div className="flex items-center gap-2">
                    <span className="min-w-0 flex-1 truncate font-semibold">{l.product?.name}</span>
                    <button type="button" aria-label="Retirer" className="h-9 w-9 text-red-700"
                      onClick={() => setCart((c) => Object.fromEntries(Object.entries(c).filter(([id]) => id !== l.id)))}>✕</button>
                  </div>
                  <div className="flex items-center gap-2">
                    <button type="button" aria-label="Diminuer" disabled={l.quantity <= 1} className="h-11 w-11 rounded-xl border border-slate-300 text-xl disabled:opacity-40"
                      onClick={() => setCart((c) => ({ ...c, [l.id]: toInput(l.quantity - 1) }))}>−</button>
                    <input aria-label={`Quantité de ${l.product?.name}`} inputMode="decimal" className="h-11 w-14 rounded-xl border border-slate-300 text-center font-semibold"
                      value={l.text} onFocus={(e) => e.target.select()} onChange={(e) => setCart((c) => ({ ...c, [l.id]: e.target.value }))} />
                    <button type="button" aria-label="Augmenter" className="h-11 w-11 rounded-xl bg-emerald-700 text-xl text-white"
                      onClick={() => setCart((c) => ({ ...c, [l.id]: toInput(l.quantity + 1) }))}>+</button>
                    <span className="flex-1 text-right">
                      <b className="block">{formatMoney(subtotal(l.quantity, l.product?.sale_price ?? 0))}</b>
                      {l.product && <button type="button" className="text-xs text-emerald-800 underline" onClick={() => void changePrice(l.product!)}>Modifier le prix</button>}
                    </span>
                  </div>
                </div>
              ))}
              {free.map((f, i) => (
                <p key={i} className="flex justify-between py-2"><span>{f.name}</span><b>{formatMoney(f.price)}</b></p>
              ))}
            </div>
            <p className="flex items-baseline justify-between px-1"><span>Total</span><span className="text-2xl font-bold">{formatMoney(total)}</span></p>
          </BarcodeScanner>
        </Suspense>
      )}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {found.map((p) => (
          <button type="button" key={p.id} onClick={() => { add(p.id); setSearch(''); setDone('') }}
            className="flex min-h-28 flex-col justify-between rounded-2xl bg-white p-3 text-left shadow-sm transition active:scale-95">
            <span className="line-clamp-2 font-semibold">{p.name}</span>
            <span className="text-xs text-slate-500">{p.quantity <= 0 ? 'Stock à mettre à jour' : `Stock ${toInput(p.quantity)}`}</span>
            <span className="font-bold text-emerald-800">{formatMoney(p.sale_price)}</span>
          </button>
        ))}
      </div>

      <details className="rounded-2xl bg-white p-3 shadow-sm">
        <summary className="cursor-pointer font-semibold text-emerald-800">+ Montant libre</summary>
        <form className="mt-3 grid grid-cols-2 gap-2" onSubmit={(e) => { e.preventDefault(); addFree() }}>
          <input aria-label="Prix" inputMode="tel" placeholder="80 ou 20*4" className={`${box} col-span-2`} value={freeAmount} onChange={(e) => setFreeAmount(e.target.value)} />
          <Button type="submit" className="col-span-2">Ajouter au panier</Button>
        </form>
      </details>
      {free.map((f, i) => (
        <div key={i} className={`${card} flex items-center justify-between gap-2`}>
          <span className="font-semibold">{f.name}</span>
          <span className="ml-auto font-bold">{formatMoney(f.price)}</span>
          <button type="button" aria-label="Retirer" className="h-11 w-11 text-red-700" onClick={() => setFree(free.filter((_, j) => j !== i))}>✕</button>
        </div>
      ))}
      {!count && <p className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-slate-500">Panier vide. Scannez ou cherchez un produit.</p>}

      {lines.map((l) => (
        <div key={l.id} data-flip-id={l.id} className={card}>
          <div className="flex items-center justify-between gap-2">
            <span className="min-w-0 truncate font-semibold">{l.product?.name}</span>
            <button type="button" aria-label="Retirer" className="h-11 w-11 shrink-0 rounded-lg text-red-700 hover:bg-red-50"
              onClick={() => updateCart((c) => Object.fromEntries(Object.entries(c).filter(([id]) => id !== l.id)))}>✕</button>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="secondary" aria-label="Diminuer" className="w-12" disabled={l.quantity <= 1}
              onClick={() => setCart({ ...cart, [l.id]: toInput(l.quantity - 1) })}>−</Button>
            <input aria-label="Quantité" inputMode="decimal" className="min-h-12 w-16 rounded-xl border border-slate-300 text-center" value={l.text} onChange={(e) => setCart({ ...cart, [l.id]: e.target.value })} />
            <Button variant="secondary" aria-label="Augmenter" className="w-12" onClick={() => add(l.id)}>+</Button>
            <span className="flex-1 text-right font-bold">{formatMoney(subtotal(l.quantity, l.product?.sale_price ?? 0))}</span>
          </div>
        </div>
      ))}

      {count > 0 && (
        <div data-flip-id="payment" className={`${card} space-y-3`}>
          <div className="grid grid-cols-3 gap-2">
            {['Espèces', 'Carte', 'Crédit'].map((m) => (
              <Button key={m} variant={method === m ? 'primary' : 'secondary'} aria-pressed={method === m} onClick={() => setMethod(m)}>{m}</Button>
            ))}
          </div>
          {method === 'Crédit' && (
            <select aria-label="Client" className={box} value={customer} onChange={(e) => setCustomer(e.target.value)}>
              <option value="">{customers.length ? 'Choisir le client' : 'Ajoutez d’abord un client dans Crédit'}</option>
              {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          )}
          <input aria-label="Remise" inputMode="decimal" placeholder="Remise (DA) - facultatif" className={box} value={discount} onChange={(e) => setDiscount(e.target.value)} />
          {method === 'Espèces' && <input aria-label="Montant reçu" inputMode="decimal" placeholder="Montant reçu (DA) - facultatif" className={box} value={received} onChange={(e) => setReceived(e.target.value)} />}
          {method === 'Espèces' && received && paid >= total && <p className="text-lg font-semibold">Monnaie : {formatMoney(paid - total)}</p>}
        </div>
      )}

      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-red-800">{error}</p>}

      {!count && <TodaySales db={db} />}

      <div className="sticky bottom-20 space-y-2 rounded-2xl bg-slate-900 p-3 text-white shadow-lg md:bottom-3">
        <p className="flex items-baseline justify-between"><span>Total</span><span className="text-2xl font-bold">{formatMoney(total)}</span></p>
        <Button className="w-full" disabled={!count} onClick={() => void validate()}>Valider la vente</Button>
      </div>
    </div>
  )
}
