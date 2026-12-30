import { useScanner } from '../../lib/scanner'
import { useLiveQuery } from 'dexie-react-hooks'
import { MoreHorizontal, Package, Pencil, Plus, ScanBarcode, Trash2 } from 'lucide-react'
import { lazy, Suspense, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { EmptyState, Notice, Pager, Panel, RowsSkeleton, SearchInput, Segmented, StockBadge } from '../../components/shop/kit'
import { Button } from '../../components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../../components/ui/dropdown-menu'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../components/ui/table'
import { DIVERS, type EpicerieDB, type Product } from '../../db/db'
import { formatMoney, toInput } from '../../lib/money'
import { deleteProduct } from './actions'
import { listCatalog, type CatalogItem } from './catalog'
import { suggestPrice } from './estimate'
import ProductForm, { confirmDelete } from './ProductForm'

const BarcodeScanner = lazy(() => import('./BarcodeScanner'))
const SIZE = 25

const normalize = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

export default function ProductsPage({ db, intent }: { db: EpicerieDB; intent?: string | undefined }) {
  const all = useLiveQuery(() => db.products.toArray(), [db])
  const [search, setSearch] = useState('')
  const [scanning, setScanning] = useState(false)
  const [editing, setEditing] = useState<{ product: Product | null; barcode: string; item?: CatalogItem } | null>(intent === 'new' ? { product: null, barcode: '' } : null)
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

  const [view, setView] = useState<'shop' | 'catalog'>('shop')
  const [status, setStatus] = useState('all')
  const [sort, setSort] = useState('name')
  const [shopPage, setShopPage] = useState(0)

  const query = normalize(search.trim())
  const products = (all ?? [])
    .filter((p) => !p.deleted_at && p.name !== DIVERS && (normalize(p.name).includes(query) || (p.barcode ?? '').includes(query)))
    .filter((p) => status === 'all' || (status === 'out' ? p.quantity <= 0 : p.quantity <= p.min_stock))
    .sort((a, b) => sort === 'stock' ? a.quantity - b.quantity : sort === 'price' ? a.sale_price - b.sale_price : a.name.localeCompare(b.name, 'fr'))

  useScanner((code) => scanned(code))

  function scanned(code: string) {
    setScanning(false)
    const found = (all ?? []).find((p) => !p.deleted_at && p.name !== DIVERS && p.barcode === code)
    if (found) setEditing({ product: found, barcode: code })
    else setEditing({ product: null, barcode: code })
  }

  const unknownBarcode = /^\d{6,}$/.test(search.trim()) && products.length === 0 ? search.trim() : ''

  const pages = Math.max(1, Math.ceil(products.length / SIZE))
  const current = Math.min(shopPage, pages - 1)
  const offered = catalog.filter((c) => !(all ?? []).some((p) => !p.deleted_at && p.name !== DIVERS && p.barcode === c.code_barre))
  const create = () => setEditing({ product: null, barcode: unknownBarcode })

  async function remove(p: Product) {
    if (!(await confirmDelete(p.name))) return
    await deleteProduct(db, p.id)
    toast.success('Produit supprimé.')
  }

  return (
    <div className="space-y-4">
      {editing && <ProductForm db={db} product={editing.product} initialBarcode={editing.barcode} initialItem={editing.item} onClose={() => setEditing(null)} />}
      {scanning && <Suspense fallback={null}><BarcodeScanner onClose={() => setScanning(false)} onDetected={scanned} /></Suspense>}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented label="Liste affichée" className="w-full sm:w-auto" options={[['shop', 'Mon magasin'], ['catalog', 'Catalogue']] as const} value={view} onChange={setView} />
        <Button className="w-full sm:w-auto" onClick={create}><Plus />{unknownBarcode ? 'Créer ce produit' : 'Ajouter un produit'}</Button>
      </div>
      <div className="flex flex-wrap gap-2">
        <SearchInput label="Rechercher un produit" className="basis-36" placeholder="Nom ou code-barres" value={search} onChange={(e) => { setSearch(e.target.value); setPage(0); setCatalog([]); setShopPage(0) }} />
        <Button variant="outline" className="h-10" onClick={() => setScanning(true)}><ScanBarcode />Scanner</Button>
        {view === 'shop' && (
          <div className="grid w-full grid-cols-2 gap-2 sm:w-auto sm:grid-cols-[10rem_10rem]">
            <Select value={status} onValueChange={(v) => { setStatus(v); setShopPage(0) }}>
              <SelectTrigger aria-label="Statut"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="all">Tous les statuts</SelectItem><SelectItem value="low">Stock faible</SelectItem><SelectItem value="out">Rupture</SelectItem></SelectContent>
            </Select>
            <Select value={sort} onValueChange={setSort}>
              <SelectTrigger aria-label="Trier"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="name">Par nom</SelectItem><SelectItem value="stock">Par stock</SelectItem><SelectItem value="price">Par prix</SelectItem></SelectContent>
            </Select>
          </div>
        )}
      </div>

      {view === 'shop' ? (
        <Panel flush>
          {!all ? <RowsSkeleton /> : !products.length ? (
            <EmptyState icon={Package} title={query || status !== 'all' ? 'Aucun produit ne correspond' : 'Aucun produit pour l’instant'}
              description={query && offered.length ? 'Ce produit existe peut-être dans le catalogue.' : 'Ajoutez un produit ou scannez son code-barres.'}
              action={query && offered.length ? <Button variant="outline" size="sm" onClick={() => setView('catalog')}>Voir dans le catalogue</Button> : <Button variant="outline" size="sm" onClick={create}>Ajouter un produit</Button>} />
          ) : (
            <Table>
              <TableHeader><TableRow className="hover:bg-transparent">
                <TableHead>Produit</TableHead><TableHead className="text-right">Stock</TableHead><TableHead className="hidden sm:table-cell">Statut</TableHead>
                <TableHead className="hidden text-right lg:table-cell">Achat</TableHead><TableHead className="text-right">Vente</TableHead><TableHead className="hidden text-right lg:table-cell">Marge</TableHead><TableHead className="w-10"><span className="sr-only">Actions</span></TableHead>
              </TableRow></TableHeader>
              <TableBody>
                {products.slice(current * SIZE, current * SIZE + SIZE).map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="w-full max-w-0">
                      <button type="button" className="block max-w-full truncate text-left font-medium underline-offset-4 hover:underline" onClick={() => setEditing({ product: p, barcode: '' })}>{p.name}</button>
                      <span className="num block truncate text-xs text-muted-foreground">{p.barcode ?? 'Sans code-barres'}</span>
                    </TableCell>
                    <TableCell className={`num text-right ${p.quantity <= p.min_stock ? 'max-sm:font-medium max-sm:text-warning' : ''}`}>{toInput(p.quantity)}</TableCell>
                    <TableCell className="hidden sm:table-cell"><StockBadge quantity={p.quantity} min={p.min_stock} /></TableCell>
                    <TableCell className="num hidden text-right whitespace-nowrap text-muted-foreground lg:table-cell">{formatMoney(p.purchase_price)}</TableCell>
                    <TableCell className="num text-right font-medium whitespace-nowrap">{formatMoney(p.sale_price)}</TableCell>
                    <TableCell className="num hidden text-right whitespace-nowrap text-muted-foreground lg:table-cell">{formatMoney(p.sale_price - p.purchase_price)}</TableCell>
                    <TableCell className="pl-0">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label={`Actions pour ${p.name}`}><MoreHorizontal /></Button></DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onSelect={() => setEditing({ product: p, barcode: '' })}><Pencil />Modifier</DropdownMenuItem>
                          <DropdownMenuItem className="text-danger focus:bg-danger-soft focus:text-danger" onSelect={() => void remove(p)}><Trash2 />Supprimer</DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          <Pager page={current} pages={pages} total={products.length} onChange={setShopPage} />
        </Panel>
      ) : (
        <Panel flush title="Catalogue commun" description="Produits absents de votre magasin, avec un prix conseillé.">
          {catalogError ? <div className="p-4"><Notice tone="danger">{catalogError}</Notice></div> : !offered.length ? <EmptyState icon={Package} title="Aucun résultat dans le catalogue" /> : (
            <ul className="divide-y">
              {offered.map((c) => (
                <li key={c.code_barre} className="flex items-center gap-3 px-4 py-2.5">
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{c.designation}</span><span className="num block text-xs text-muted-foreground">{c.code_barre}</span></span>
                  <span className="num shrink-0 text-sm">{suggestPrice(c).sale} DA</span>
                  <Button variant="outline" size="sm" onClick={() => setEditing({ product: null, barcode: c.code_barre, item: c })}>Ajouter</Button>
                </li>
              ))}
            </ul>
          )}
          {more && <div className="border-t p-3 text-center"><Button variant="ghost" size="sm" onClick={() => setPage(page + 1)}>Voir plus</Button></div>}
        </Panel>
      )}
    </div>
  )
}
