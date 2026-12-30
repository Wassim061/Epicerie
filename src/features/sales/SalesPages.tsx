import { readCache, writeCache } from '../../lib/localCache'
import { useScanner } from '../../lib/scanner'
import { useLiveQuery } from 'dexie-react-hooks'
import { CircleCheck, Minus, PackagePlus, Plus, ScanBarcode, ShoppingCart, X } from 'lucide-react'
import { useEffect, lazy, Suspense, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { askText } from '../../components/shop/confirm'
import { EmptyState, Field, Notice, Panel, SearchInput, Segmented, TextField } from '../../components/shop/kit'
import { Button } from '../../components/ui/button'
import { Input } from '../../components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../components/ui/select'
import { DIVERS, type EpicerieDB, type Product } from '../../db/db'
import { beep, unlockSound } from '../../lib/beep'
import { formatMoney, parseMoney, parseQuantity, toInput } from '../../lib/money'
import ProductForm from '../products/ProductForm'
import { saveProduct } from '../products/actions'
import { findInCatalog, searchCatalog, type CatalogItem } from '../products/catalog'
import { suggestPrice } from '../products/estimate'
import { topProducts } from '../stats/summary'
import { saveSale, subtotal } from './actions'
import TodaySales from './TodaySales'

const BarcodeScanner = lazy(() => import('../products/BarcodeScanner'))
const METHODS = [['Espèces', 'Espèces'], ['Carte', 'Carte'], ['Crédit', 'Crédit']] as const

export function SalePage({ db }: { db: EpicerieDB }) {
  const products = useLiveQuery(() => db.products.filter((p) => !p.deleted_at && p.name !== DIVERS).toArray(), [db]) ?? []
  const [search, setSearch] = useState('')
  // Panier en cours, conservé (et chiffré si le coffre est actif) après verrouillage ou fermeture.
  const draftKey = `epicerie-cart:${db.name}`
  const [draft] = useState(() => readCache<{ id: string; cart: Record<string, string>; free: { name: string; price: number }[]; discount: string }>(draftKey))
  const [cart, setCart] = useState<Record<string, string>>(draft?.cart ?? {})
  const [discount, setDiscount] = useState(draft?.discount ?? '')
  const [received, setReceived] = useState('')
  const [method, setMethod] = useState<(typeof METHODS)[number][0]>('Espèces')
  const [unknown, setUnknown] = useState('') // code scanné absent du magasin
  const [creating, setCreating] = useState<{ barcode: string; item?: CatalogItem } | null>(null)
  const [hits, setHits] = useState<CatalogItem[]>([])
  const [error, setError] = useState('')
  const [done, setDone] = useState('')
  const [scanning, setScanning] = useState(false)
  const saleId = useRef(draft?.id ?? crypto.randomUUID())

  const customers = useLiveQuery(() => db.customers.filter((c) => !c.deleted_at).toArray(), [db]) ?? []
  const [customer, setCustomer] = useState('')
  const [scanInfo, setScanInfo] = useState<{ text: string; tone?: 'ok' | 'error' }>({ text: '' })
  const [free, setFree] = useState<{ name: string; price: number }[]>(draft?.free ?? [])
  useEffect(() => {
    const empty = !Object.keys(cart).length && !free.length
    writeCache(draftKey, empty ? null : { id: saleId.current, cart, free, discount })
  }, [draftKey, cart, free, discount])
  const [freeAmount, setFreeAmount] = useState('')
  const add = (id: string) => setCart((c) => ({ ...c, [id]: toInput((parseQuantity(c[id] ?? '0') ?? 0) + 1) }))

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
    const price = parseMoney(parts[0] ?? '')
    const times = parts.length === 2 ? Number((parts[1] ?? '').replace(',', '.')) : 1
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
    const text = await askText({
      title: 'Modifier le prix de vente', description: product.name, action: 'Enregistrer',
      input: { label: 'Prix de vente', suffix: 'DA', value: toInput(product.sale_price / 100), validate: (v) => parseMoney(v) === null ? 'Prix invalide. Exemple : 125,50' : null },
    })
    const price = text === null ? null : parseMoney(text)
    if (price === null) return
    await saveProduct(db, { ...product, barcode: product.barcode ?? '', sale_price: price, expiry_date: '' }, product)
    toast.success('Prix mis à jour.')
  }

  function scanned(code: string) {
    setDone('')
    const p = products.find((x) => x.barcode === code)
    setUnknown('')
    if (!p) {
      setScanInfo({ text: `Recherche : ${code}…` })
      void findInCatalog(code).then((item) => {
        if (item) { void addFromCatalog(item, code); return }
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

  useScanner((code) => { unlockSound(); setSearch(''); scanned(code) })

  async function validate() {
    setError('')
    try {
      const sale = await saveSale(db, saleId.current, [...lines.map((l) => ({ product_id: l.id, quantity: l.quantity })), ...free.map((f) => ({ product_id: '', quantity: 1, ...f }))], reduction, method, received.trim() ? paid : total, method === 'Crédit' ? customer : null)
      saleId.current = crypto.randomUUID()
      const short = lines.flatMap((l) => l.product && l.quantity > l.product.quantity ? [`${l.product.name} : il manque ${Math.round((l.quantity - l.product.quantity) * 1000) / 1000}`] : [])
      if (short.length) toast.warning(`Stock insuffisant. ${short.join(' · ')}`, { duration: 10_000 })
      setCart({}); setFree([]); setCustomer(''); setMethod('Espèces'); setDiscount(''); setReceived(''); setSearch('')
      window.scrollTo({ top: 0, behavior: 'smooth' })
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
  // Raccourcis : ce qui se vend le plus depuis 30 jours, sinon les premiers produits.
  const sales = useLiveQuery(() => db.sales.where('sold_at').above(new Date(Date.now() - 30 * 86_400_000).toISOString()).toArray(), [db])
  const best = useMemo(() => topProducts(sales ?? [], 200).sort((a, b) => b.times - a.times).map((r) => r.id), [sales])
  const shortcuts = [...products].sort((a, b) => {
    const rank = (p: Product) => { const i = best.indexOf(p.id); return i < 0 ? best.length : i }
    return rank(a) - rank(b) || a.name.localeCompare(b.name, 'fr')
  }).slice(0, 12)

  function enter() {
    const only = found.find((p) => p.barcode === q) ?? (found.length === 1 ? found[0] : undefined)
    if (only) { add(only.id); setSearch(''); setDone('') }
    else if (/^\d{6,}$/.test(q)) { scanned(q); setSearch('') }
  }
  const setQuantity = (id: string, text: string) => setCart((c) => ({ ...c, [id]: text }))
  const drop = (id: string) => setCart((c) => Object.fromEntries(Object.entries(c).filter(([key]) => key !== id)))
  const newHits = hits.filter((h) => !products.some((p) => p.barcode === h.code_barre)).slice(0, 8)


  const tile = (p: Product) => (
    <button type="button" key={p.id} onClick={() => { add(p.id); setSearch(''); setDone('') }}
      className="flex min-h-24 flex-col justify-between rounded-lg border bg-card p-3 text-left shadow-xs transition-colors hover:border-primary/50 hover:bg-accent/50 active:bg-accent">
      <span className="line-clamp-2 text-sm font-medium">{p.name}</span>
      <span className="mt-2">
        <span className="num block font-semibold">{formatMoney(p.sale_price)}</span>
        <span className={`num block text-xs ${p.quantity <= 0 ? 'text-warning' : 'text-muted-foreground'}`}>{p.quantity <= 0 ? 'Stock à saisir' : `Stock ${toInput(p.quantity)}`}</span>
      </span>
    </button>
  )

  const cartRows = (
    <ul className="divide-y">
      {lines.map((l) => (
        <li key={l.id} className="animate-in px-4 py-3 duration-150 fade-in">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-sm font-medium break-words">{l.product?.name}</p>
              {l.product && <button type="button" className="num text-[13px] text-muted-foreground underline decoration-border underline-offset-4 hover:text-foreground" onClick={() => void changePrice(l.product!)}><span className="sr-only">Modifier le prix : </span>{formatMoney(l.product.sale_price)}</button>}
            </div>
            <Button variant="ghost" size="icon-sm" aria-label={`Retirer ${l.product?.name}`} className="-mr-1.5 text-muted-foreground" onClick={() => drop(l.id)}><X /></Button>
          </div>
          <div className="mt-2 flex items-center gap-1.5">
            <Button variant="outline" size="icon" aria-label="Diminuer" disabled={l.quantity <= 1} onClick={() => setQuantity(l.id, toInput(l.quantity - 1))}><Minus /></Button>
            <Input aria-label={`Quantité de ${l.product?.name}`} aria-invalid={!l.quantity} inputMode="decimal" className="num h-9 w-16 px-1 text-center" value={l.text} onFocus={(e) => e.target.select()} onChange={(e) => setQuantity(l.id, e.target.value)} />
            <Button variant="outline" size="icon" aria-label="Augmenter" onClick={() => add(l.id)}><Plus /></Button>
            <span className="num ml-auto font-semibold">{formatMoney(subtotal(l.quantity, l.product?.sale_price ?? 0))}</span>
          </div>
        </li>
      ))}
      {free.map((f, i) => (
        <li key={i} className="flex items-center justify-between gap-2 px-4 py-2 text-sm">
          <span className="min-w-0 flex-1 font-medium">{f.name}</span><span className="num font-semibold">{formatMoney(f.price)}</span>
          <Button variant="ghost" size="icon-sm" aria-label="Retirer" className="-mr-1.5 text-muted-foreground" onClick={() => setFree(free.filter((_, j) => j !== i))}><X /></Button>
        </li>
      ))}
    </ul>
  )

  return (
    <div className="flex flex-col gap-4 lg:grid lg:items-start lg:gap-5 lg:grid-cols-[minmax(0,1fr)_22rem] xl:grid-cols-[minmax(0,1fr)_25rem]">
      {unknown && !scanning && (
        <Notice tone="danger" action={<Button size="sm" onClick={() => { setCreating({ barcode: unknown }); setUnknown('') }}><PackagePlus />Ajouter ce produit</Button>}>Code inconnu : {unknown}</Notice>
      )}
      {creating && (
        <ProductForm db={db} product={null} initialBarcode={creating.barcode} initialItem={creating.item}
          onClose={(id) => { setCreating(null); if (id) { add(id); setSearch('') } }} />
      )}
      {scanning && (
        <Suspense fallback={null}>
          <BarcodeScanner onClose={() => setScanning(false)} onDetected={scanned} continuous status={scanInfo.text} tone={scanInfo.tone}>
            {unknown && <Button size="lg" onClick={() => { setCreating({ barcode: unknown }); setUnknown(''); setScanning(false) }}><PackagePlus />Ajouter ce produit</Button>}
            <div className="min-h-0 flex-1 overflow-y-auto rounded-lg border bg-card text-card-foreground">
              {count ? cartRows : <p className="px-4 py-8 text-center text-sm text-muted-foreground">Scannez un produit pour commencer.</p>}
            </div>
            <p className="flex items-baseline justify-between"><span>Total</span><span className="num text-2xl font-semibold">{formatMoney(total)}</span></p>
          </BarcodeScanner>
        </Suspense>
      )}

      <div className="contents min-w-0 lg:block lg:space-y-4">
        {done && !count && (
          <Notice tone="success"><span className="num flex items-center gap-2 font-medium"><CircleCheck aria-hidden="true" className="size-4 shrink-0" />{done}</span></Notice>
        )}
        <div className="flex gap-2">
          <SearchInput label="Rechercher" placeholder="Nom ou code-barres" value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); enter() } }} />
          <Button variant="outline" className="h-10" onClick={() => { unlockSound(); setUnknown(''); setScanInfo({ text: '' }); setScanning(true) }}><ScanBarcode />Scanner</Button>
        </div>

        {q ? (
          <>
            {found.length > 0 && <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">{found.map(tile)}</div>}
            {!found.length && <p className="text-sm text-muted-foreground">Aucun produit du magasin ne correspond.</p>}
            {q.length >= 3 && (
              <Panel flush title="Ajouter un nouveau produit">
                <ul className="divide-y">
                  {newHits.map((h) => (
                    <li key={h.code_barre}><button type="button" className="flex min-h-11 w-full items-center gap-2 px-4 py-2 text-left text-sm hover:bg-muted/60" onClick={() => void addFromCatalog(h, h.code_barre)}>
                      <Plus aria-hidden="true" className="size-4 shrink-0 text-primary" /><span className="min-w-0 flex-1 truncate">{h.designation}</span><span className="text-xs text-muted-foreground">Catalogue</span>
                    </button></li>
                  ))}
                  <li><button type="button" className="flex min-h-11 w-full items-center gap-2 px-4 py-2 text-left text-sm hover:bg-muted/60"
                    onClick={() => setCreating({ barcode: '', item: { code_barre: '', designation: search.trim(), prix_achat: null, prix_vente: null } })}>
                    <Plus aria-hidden="true" className="size-4 shrink-0 text-primary" />Créer « {search.trim()} » sans code-barres
                  </button></li>
                </ul>
              </Panel>
            )}
          </>
        ) : shortcuts.length > 0 && (
          <section className={count ? 'hidden lg:block' : ''}>
            <h2 className="mb-2 text-sm font-semibold">{best.length ? 'Les plus vendus' : 'Vos produits'}</h2>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">{shortcuts.map(tile)}</div>
          </section>
        )}
        {!count && <div className="hidden lg:block"><TodaySales db={db} /></div>}
      </div>

      <div className="contents min-w-0 lg:sticky lg:top-20 lg:block lg:space-y-4">
        <section aria-label="Panier" className="rounded-lg border bg-card shadow-xs">
          <header className="flex items-center justify-between border-b px-4 py-3">
            <h2 className="text-sm font-semibold">Panier{count > 0 && <span className="num font-normal text-muted-foreground"> · {count} article{count > 1 ? 's' : ''}</span>}</h2>
            {count > 0 && <button type="button" className="text-[13px] text-muted-foreground hover:text-foreground" onClick={() => { setCart({}); setFree([]) }}>Vider</button>}
          </header>
          {count ? <div className="lg:max-h-[38dvh] lg:overflow-y-auto">{cartRows}</div>
            : <EmptyState icon={ShoppingCart} title="Panier vide" description="Scannez ou cherchez un produit pour commencer." />}
          <form className="flex items-end gap-2 border-t px-4 py-3" onSubmit={(e) => { e.preventDefault(); addFree() }}>
            <TextField label="Montant libre" inputMode="tel" placeholder="80 ou 20*4" className="flex-1" value={freeAmount} onChange={(e) => setFreeAmount(e.target.value)} />
            <Button type="submit" variant="outline" className="h-10">Ajouter</Button>
          </form>
          {count > 0 && (
            <div className="space-y-3 border-t p-4">
              <Segmented label="Mode de paiement" options={METHODS} value={method} onChange={setMethod} />
              {method === 'Crédit' && (
                <Field label="Client" required {...(customers.length ? {} : { hint: 'Ajoutez d’abord un client dans Crédit.' })}>
                  {(ids) => (
                    <Select value={customer} onValueChange={setCustomer}>
                      <SelectTrigger {...ids}><SelectValue placeholder="Choisir le client" /></SelectTrigger>
                      <SelectContent>{customers.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
                    </Select>
                  )}
                </Field>
              )}
              <div className="grid grid-cols-2 gap-3">
                <TextField label="Remise" suffix="DA" inputMode="decimal" placeholder="0" value={discount} onChange={(e) => setDiscount(e.target.value)} error={reduction < 0 ? 'Montant invalide' : undefined} />
                {method === 'Espèces' && <TextField label="Montant reçu" suffix="DA" inputMode="decimal" placeholder={toInput(total / 100)} value={received} onChange={(e) => setReceived(e.target.value)} />}
              </div>
              {method === 'Espèces' && received && paid >= total && <p className="num flex justify-between text-sm"><span className="text-muted-foreground">Monnaie à rendre</span><b className="font-semibold">{formatMoney(paid - total)}</b></p>}
            </div>
          )}
        </section>
        {error && <Notice tone="danger">{error}</Notice>}
        <div className={`${count ? '' : 'hidden'} sticky bottom-[calc(4.75rem_+_env(safe-area-inset-bottom))] z-10 rounded-lg bg-brand p-3 text-brand-foreground shadow-md md:bottom-3 lg:static lg:block`}>
          <p className="mb-2.5 flex items-baseline justify-between px-1"><span className="text-sm text-brand-muted">Total à payer</span><span className="num text-2xl font-semibold tracking-tight">{formatMoney(total)}</span></p>
          <Button size="lg" className="w-full bg-brand-foreground text-brand hover:bg-brand-foreground/90 disabled:opacity-60" disabled={!count} onClick={() => void validate()}>Valider la vente</Button>
        </div>
        {!count && <div className="lg:hidden"><TodaySales db={db} /></div>}
      </div>
    </div>
  )
}
