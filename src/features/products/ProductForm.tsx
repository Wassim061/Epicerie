import { ScanBarcode, Trash2 } from 'lucide-react'
import { lazy, Suspense, useEffect, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { confirmAction } from '../../components/shop/confirm'
import { BusyButton, Notice, Segmented, SidePanel, TextField } from '../../components/shop/kit'
import { Button } from '../../components/ui/button'
import type { EpicerieDB, Product } from '../../db/db'
import { formatMoney, parseMoney, parseQuantity, toInput } from '../../lib/money'
import { deleteProduct, saveProduct } from './actions'
import { findInCatalog, searchCatalog, type CatalogItem } from './catalog'
import { suggestPrice } from './estimate'
import { declareLoss, type LossType } from '../stock/actions'

const BarcodeScanner = lazy(() => import('./BarcodeScanner'))

export const confirmDelete = (name: string) => confirmAction({
  title: `Supprimer « ${name} » ?`, description: 'Il disparaît des listes. Les anciennes ventes restent inchangées.', action: 'Supprimer', destructive: true,
})

const ERRORS = { name: 'Le nom est obligatoire.', price: 'Prix invalide. Exemple : 125,50' }

interface Props {
  db: EpicerieDB
  product: Product | null
  initialBarcode: string
  initialItem?: CatalogItem | undefined // choisi à la caisse dans le catalogue, ou nom tapé
  onClose: (savedId?: string) => void
}

export default function ProductForm({ db, product, initialBarcode, initialItem, onClose }: Props) {
  const initial = initialItem ? suggestPrice(initialItem) : null
  const [name, setName] = useState(product?.name ?? initialItem?.designation ?? '')
  const [barcode, setBarcode] = useState(product?.barcode ?? initialBarcode)
  const [purchase, setPurchase] = useState(product ? toInput(product.purchase_price / 100) : initial?.purchase ?? '')
  const [sale, setSale] = useState(product ? toInput(product.sale_price / 100) : initial?.sale ?? '')
  const [quantity, setQuantity] = useState(product ? toInput(product.quantity) : '')
  const [minStock, setMinStock] = useState(product ? toInput(product.min_stock) : '')
  const [lossQuantity, setLossQuantity] = useState('')
  const [lossType, setLossType] = useState<LossType>('damaged')
  const [scanning, setScanning] = useState(false)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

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

    if (!name.trim()) return setMessage(ERRORS.name)
    if (purchasePrice === null || salePrice === null) return setMessage(ERRORS.price)
    if (amount === null || minimum === null) return setMessage('Quantité invalide. Exemple : 2 ou 0,5')

    setBusy(true)
    try {
      const id = await saveProduct(
        db,
        {
          name,
          barcode,
          category_id: product?.category_id ?? null,
          purchase_price: purchasePrice,
          sale_price: salePrice,
          quantity: amount,
          min_stock: minimum,
          expiry_date: '',
        },
        product,
      )
      toast.success(product ? 'Produit enregistré.' : 'Produit ajouté.')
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
      toast.success('Perte enregistrée.')
      onClose()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Enregistrement impossible.')
    }
  }

  async function remove() {
    if (!product || !(await confirmDelete(product.name))) return
    await deleteProduct(db, product.id)
    toast.success('Produit supprimé.')
    onClose()
  }

  const cost = parseMoney(purchase || '0')
  const price = parseMoney(sale)
  const formId = 'product-form'

  return (
    <SidePanel title={product ? 'Modifier le produit' : 'Nouveau produit'} description={product?.name} onClose={() => onClose()}
      footer={<><Button variant="outline" onClick={() => onClose()}>Annuler</Button><BusyButton type="submit" form={formId} busy={busy}>Enregistrer</BusyButton></>}>
      <form id={formId} noValidate onSubmit={(e) => { e.stopPropagation(); void submit(e) }} className="space-y-6">
        {!product && (
          <div className="space-y-2 rounded-lg bg-muted p-3">
            <div className="flex items-end gap-2">
              <TextField label="Chercher dans le catalogue" className="flex-1" placeholder="Nom du produit" value={query} onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void search() } }} />
              <Button type="button" variant="outline" className="h-10" onClick={() => void search()}>Chercher</Button>
            </div>
            {results.length > 0 && (
              <ul className="max-h-56 divide-y overflow-y-auto rounded-md border bg-card">
                {results.map((r) => (
                  <li key={r.code_barre}><button type="button" className="min-h-11 w-full px-3 py-2 text-left text-sm hover:bg-accent"
                    onClick={() => {
                      const price = suggestPrice(r)
                      setName(r.designation); setBarcode(r.code_barre); setPurchase(price.purchase); setSale(price.sale); setResults([])
                    }}>
                    {r.designation}<span className="num block text-xs text-muted-foreground">{r.code_barre}</span>
                  </button></li>
                ))}
              </ul>
            )}
          </div>
        )}
        <div className="space-y-4">
          <TextField label="Nom" required maxLength={120} value={name} error={message === ERRORS.name ? message : undefined} onChange={(e) => { setName(e.target.value); setMessage('') }} />
          <div className="flex items-end gap-2">
            <TextField label="Code-barres" data-barcode className="flex-1" inputMode="numeric" value={barcode} onChange={(e) => setBarcode(e.target.value)} />
            <Button type="button" variant="outline" className="h-10" onClick={() => setScanning(true)}><ScanBarcode />Scanner</Button>
          </div>
        </div>
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-3">
            <TextField label="Prix d’achat" suffix="DA" inputMode="decimal" placeholder="0" value={purchase} error={message === ERRORS.price && cost === null ? 'Prix invalide' : undefined} onChange={(e) => { setPurchase(e.target.value); setMessage('') }} />
            <TextField label="Prix de vente" required suffix="DA" inputMode="decimal" placeholder="125,50" value={sale} error={message === ERRORS.price && price === null ? 'Prix invalide' : undefined} onChange={(e) => { setSale(e.target.value); setMessage('') }} />
          </div>
          {cost !== null && price !== null && <p className="num text-[13px] text-muted-foreground">Marge par unité : <span className={price < cost ? 'text-danger' : 'text-foreground'}>{formatMoney(price - cost)}</span></p>}
        </div>
        <div className="grid grid-cols-2 items-start gap-3">
          <TextField label={product ? 'Stock' : 'Quantité en stock'} inputMode="decimal" placeholder="0" hint={product ? 'Un changement compte comme une correction.' : undefined} value={quantity} onChange={(e) => setQuantity(e.target.value)} />
          <TextField label="Seuil d’alerte" inputMode="decimal" placeholder="0" hint="Alerte quand le stock atteint ce nombre." value={minStock} onChange={(e) => setMinStock(e.target.value)} />
        </div>
        {message && message !== ERRORS.name && <Notice tone="danger">{message}</Notice>}
        {product && (
          <fieldset className="space-y-3 border-t pt-5">
            <legend className="sr-only">Déclarer une perte</legend>
            <h3 className="text-sm font-semibold">Déclarer une perte</h3>
            <Segmented label="Type de perte" options={[['damaged', 'Abîmé'], ['lost', 'Perdu'], ['expired', 'Périmé']] as const} value={lossType} onChange={setLossType} />
            <div className="flex items-end gap-2">
              <TextField label="Quantité perdue" className="flex-1" inputMode="decimal" value={lossQuantity} onChange={(e) => setLossQuantity(e.target.value)} />
              <Button type="button" variant="outline" className="h-10" onClick={() => void declare()}>Enregistrer la perte</Button>
            </div>
          </fieldset>
        )}
        {product && <Button type="button" variant="ghost" className="w-full text-danger hover:bg-danger-soft hover:text-danger" onClick={() => void remove()}><Trash2 />Supprimer le produit</Button>}
      </form>
      {scanning && (
        <Suspense fallback={null}>
          <BarcodeScanner onClose={() => setScanning(false)} onDetected={(code) => { setBarcode(code); setScanning(false) }} />
        </Suspense>
      )}
    </SidePanel>
  )
}
