import { useLiveQuery } from 'dexie-react-hooks'
import { Bell, ChevronsUpDown, CircleUser, Menu, PanelLeft, ShieldCheck, ShoppingCart, Store as StoreIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { ITEMS, MOBILE_TABS, NAV, type Go, type NavItem, type Tab } from '../app/navigation'
import Logo from '../components/shop/Logo'
import UpdateBanner from '../components/UpdateBanner'
import { Button } from '../components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '../components/ui/dropdown-menu'
import { Sheet, SheetContent, SheetTitle } from '../components/ui/sheet'
import { getDb } from '../db/db'
import { readCache, writeCache } from '../lib/localCache'
import { cn } from '../lib/utils'
import { SyncAlert, SyncPill, useSync } from '../sync/SyncStatus'
import Shortages from './alerts/Shortages'
import ExpensesPage from './expenses/ExpensesPage'
import { IdleLock } from './security/PinLock'
import AlertsPage from './alerts/AlertsPage'
import { useAlerts } from './alerts/useAlerts'
import type { Identity } from './auth/useAuth'
import type { Store } from './auth/useStore'
import CreditPage from './credit/CreditPage'
import DashboardPage from './dashboard/DashboardPage'
import { StockPage } from './manage/ManagePages'
import ProductsPage from './products/ProductsPage'
import PurchasePage from './purchases/PurchasePage'
import { SalePage } from './sales/SalesPages'
import SettingsPage from './settings/SettingsPage'
import BilanPage from './stats/BilanPage'

const COLLAPSED = 'epicerie-sidebar-collapsed'
// Au téléphone on ouvre pour vendre ; sur grand écran, sur la vue d'ensemble.
const firstTab = (): Tab => (window.matchMedia('(min-width: 1024px)').matches ? 'dashboard' : 'sale')

const Count = ({ value, className }: { value: number; className?: string }) => value > 0
  ? <span className={cn('num grid h-4.5 min-w-4.5 place-items-center rounded-full bg-destructive px-1 text-[11px] leading-none font-medium text-destructive-foreground', className)}>{value > 99 ? '99+' : value}</span> : null

export default function Workspace({ identity, store, isAdmin }: { identity: Identity; store: Store; isAdmin: boolean }) {
  const db = getDb(identity.userId, store.id)
  const pending = useLiveQuery(() => db.outbox.count(), [db]) ?? 0
  const alerts = useAlerts(db)
  const sync = useSync(db)
  const shortages = useLiveQuery(() => db.shortages.count(), [db]) ?? 0
  const [view, setView] = useState<{ tab: Tab; intent: string | undefined; visit: number }>(() => ({ tab: firstTab(), intent: undefined, visit: 0 }))
  const [name, setName] = useState(store.name)
  const [collapsed, setCollapsed] = useState(() => readCache<boolean>(COLLAPSED) ?? false)
  const [more, setMore] = useState(false)
  const { tab, intent } = view

  const go: Go = (next, nextIntent) => {
    setView((v) => (v.tab === next && !nextIntent ? v : { tab: next, intent: nextIntent, visit: v.visit + 1 }))
    setMore(false)
    window.scrollTo(0, 0)
  }

  useEffect(() => {
    // Demande à Chrome de ne pas effacer les données quand l'espace manque.
    void navigator.storage?.persist?.()
  }, [])

  const wide = collapsed ? 'hidden' : 'hidden lg:block'
  const sideItem = (item: NavItem) => (
    <li key={item.id}>
      <button type="button" title={item.label} aria-label={item.label} aria-current={tab === item.id ? 'page' : undefined} onClick={() => go(item.id)}
        className={cn('relative flex h-9 w-full items-center gap-2.5 rounded-md px-2.5 text-sm transition-colors pointer-coarse:h-11', !collapsed ? 'max-lg:justify-center' : 'justify-center',
          tab === item.id ? 'bg-sidebar-accent font-medium text-sidebar-accent-foreground' : 'text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground')}>
        <item.icon aria-hidden="true" className="size-4.5 shrink-0" strokeWidth={1.75} />
        <span className={cn('truncate', wide)}>{item.label}</span>
        {item.id === 'alerts' && <Count value={alerts.count} className={collapsed ? 'absolute top-0 right-0' : 'max-lg:absolute max-lg:top-0 max-lg:right-0 lg:ml-auto'} />}
      </button>
    </li>
  )

  const tabItem = (id: Tab) => {
    const item = ITEMS.find((i) => i.id === id)!
    return <BottomTab key={id} item={{ ...item, label: id === 'dashboard' ? 'Accueil' : item.label }} active={tab === id} onClick={() => go(id)} />
  }

  return (
    <div className="flex min-h-dvh">
      <aside className={cn('sticky top-0 hidden h-dvh w-16 shrink-0 flex-col border-r bg-sidebar md:flex', !collapsed && 'lg:w-60')}>
        <p className={cn('flex h-14 shrink-0 items-center gap-2.5 px-4 font-semibold', !collapsed ? 'max-lg:justify-center' : 'justify-center')}><Logo className="size-7" /><span className={wide}>Épicerie</span></p>
        <nav aria-label="Navigation principale" className="min-h-0 flex-1 space-y-5 overflow-y-auto px-2.5 py-2">
          {NAV.map((group) => (
            <div key={group.title}>
              <p className={cn('mb-1 px-2.5 text-xs text-muted-foreground', wide)}>{group.title}</p>
              <ul className="space-y-0.5">{group.items.map(sideItem)}</ul>
            </div>
          ))}
        </nav>
        <div className="border-t p-2.5">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" aria-label="Menu du compte" className="flex w-full items-center gap-2.5 rounded-md p-1.5 text-left hover:bg-sidebar-accent/60">
                <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-md bg-brand text-sm font-semibold text-brand-foreground">{name.charAt(0).toUpperCase()}</span>
                <span className={cn('min-w-0 flex-1', wide)}><span className="block truncate text-sm font-medium">{name}</span><span className="block truncate text-xs text-muted-foreground">{identity.email}</span></span>
                <ChevronsUpDown aria-hidden="true" className={cn('size-4 text-muted-foreground', wide)} />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="start" className="w-56">
              <DropdownMenuLabel className="truncate font-normal text-muted-foreground">{identity.email}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => go('settings', 'account')}><CircleUser />Mon compte</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => go('settings', 'store')}><StoreIcon />Mon magasin</DropdownMenuItem>
              {isAdmin && <DropdownMenuItem onSelect={() => go('settings', 'admin')}><ShieldCheck />Comptes clients</DropdownMenuItem>}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b bg-background px-4 sm:px-6">
          <Button variant="ghost" size="icon-sm" className="-ml-2 hidden text-muted-foreground lg:inline-flex" aria-label={collapsed ? 'Agrandir le menu' : 'Réduire le menu'} aria-expanded={!collapsed}
            onClick={() => { setCollapsed(!collapsed); writeCache(COLLAPSED, !collapsed) }}><PanelLeft /></Button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-base font-semibold tracking-tight">{ITEMS.find((t) => t.id === tab)?.label}</h1>
            <p className="truncate text-xs text-muted-foreground md:hidden">{name}</p>
          </div>
          <SyncPill sync={sync} />
          <Button variant="ghost" size="icon" className="relative" aria-label={`Alertes${alerts.count ? ` (${alerts.count})` : ''}`} onClick={() => go('alerts')}><Bell /><Count value={alerts.count} className="absolute top-0.5 right-0" /></Button>
          {tab !== 'sale' && tab !== 'dashboard' && <Button className="hidden sm:inline-flex" onClick={() => go('sale')}><ShoppingCart />Vendre</Button>}
        </header>

        <main key={`${tab}-${view.visit}`} className="mx-auto w-full max-w-6xl flex-1 animate-in space-y-4 px-4 py-5 duration-150 fade-in sm:px-6">
          <SyncAlert sync={sync} />
          {shortages > 0 && tab !== 'alerts' && <Button variant="destructive" className="w-full" onClick={() => go('alerts')}>Stock insuffisant : {shortages} survente(s) à vérifier</Button>}
          {tab === 'alerts' && <Shortages db={db} />}
          {tab === 'expenses' && <ExpensesPage db={db} />}
          {tab === 'dashboard' && <DashboardPage db={db} go={go} alerts={alerts} />}
          {tab === 'sale' && <SalePage db={db} />}
          {tab === 'purchase' && <PurchasePage db={db} />}
          {tab === 'products' && <ProductsPage db={db} intent={intent} />}
          {tab === 'stock' && <StockPage db={db} />}
          {tab === 'customers' && <CreditPage db={db} />}
          {tab === 'stats' && <BilanPage db={db} />}
          {tab === 'alerts' && <AlertsPage db={db} go={go} alerts={alerts} />}
          {tab === 'settings' && (
            <SettingsPage db={db} email={identity.email} pending={pending} name={name} isAdmin={isAdmin} intent={intent}
              onRenamed={(n) => { setName(n); writeCache(`epicerie-store:${identity.userId}`, { ...store, name: n }) }} />
          )}
        </main>

        <nav aria-label="Navigation principale" className="sticky bottom-0 z-20 grid grid-cols-5 border-t bg-card px-1 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] md:hidden">
          {MOBILE_TABS.map(tabItem)}
          <BottomTab item={{ label: 'Plus', icon: Menu }} active={!MOBILE_TABS.includes(tab)} onClick={() => setMore(true)} />
        </nav>
      </div>

      <Sheet open={more} onOpenChange={setMore}>
        <SheetContent side="bottom" aria-describedby={undefined} className="rounded-t-xl p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <SheetTitle className="mb-3 text-base">Autres écrans</SheetTitle>
          <ul className="divide-y">
            {ITEMS.filter((i) => !MOBILE_TABS.includes(i.id)).map((i) => (
              <li key={i.id}><button type="button" onClick={() => go(i.id)} className={cn('flex h-13 w-full items-center gap-3 px-1 text-left', tab === i.id && 'font-medium text-primary')}>
                <i.icon aria-hidden="true" className="size-5 text-muted-foreground" strokeWidth={1.75} />{i.label}{i.id === 'alerts' && <Count value={alerts.count} className="ml-auto" />}
              </button></li>
            ))}
          </ul>
        </SheetContent>
      </Sheet>
      <UpdateBanner />
      <IdleLock />
    </div>
  )
}

function BottomTab({ item, active, onClick }: { item: Pick<NavItem, 'label' | 'icon'>; active: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-current={active ? 'page' : undefined} onClick={onClick}
      className={cn('flex h-13 min-w-0 flex-col items-center justify-center gap-1 rounded-md text-[11px] font-medium transition-colors', active ? 'text-primary' : 'text-muted-foreground')}>
      <item.icon aria-hidden="true" className="size-5.5" strokeWidth={active ? 2.25 : 1.75} />{item.label}
    </button>
  )
}
