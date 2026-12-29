import SettingsMenu from './settings/SettingsMenu'
import AccountsAdmin from './settings/AccountsAdmin'
import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { gsap, useGSAP } from '../app/gsap'
import { TABS, type Tab } from '../app/navigation'
import ConnectionBadge from '../components/ConnectionBadge'
import InstallButton from '../components/InstallButton'
import UpdateBanner from '../components/UpdateBanner'
import { writeCache } from '../lib/localCache'
import { getDb } from '../db/db'
import SyncBar from '../sync/SyncBar'
import type { Identity } from './auth/useAuth'
import type { Store } from './auth/useStore'
import AlertsPage from './alerts/AlertsPage'
import { useAlerts } from './alerts/useAlerts'
import ProductsPage from './products/ProductsPage'
import CreditPage from './credit/CreditPage'
import { StockPage } from './manage/ManagePages'
import PurchasePage from './purchases/PurchasePage'
import { SalePage } from './sales/SalesPages'
import AccountPanel from './settings/AccountPanel'
import AdminPanel from './settings/AdminPanel'
import PasswordPanel from './settings/PasswordPanel'
import StoreSettings from './settings/StoreSettings'
import BilanPage from './stats/BilanPage'

export default function Workspace({ identity, store }: { identity: Identity; store: Store }) {
  const db = getDb(identity.userId, store.id)
  const pending = useLiveQuery(() => db.outbox.count(), [db]) ?? 0
  const { count } = useAlerts(db)
  const [tab, setTab] = useState<Tab>('sale')
  const page = useRef<HTMLElement>(null)
  const [name, setName] = useState(store.name)

  useGSAP(() => {
    gsap.matchMedia().add('(prefers-reduced-motion: no-preference)', () => {
      gsap.from(page.current, { autoAlpha: 0, y: 12, duration: 0.25, clearProps: 'all' })
    })
  }, { dependencies: [tab], revertOnUpdate: true })

  useEffect(() => {
    // Demande à Chrome de ne pas effacer les données quand l'espace manque.
    void navigator.storage?.persist?.()
  }, [])

  const nav = (className: string) => (
    <nav aria-label="Navigation principale" className={className}>
      {TABS.filter((item) => item.id !== 'alerts' && item.id !== 'settings').map((item) => (
        <button
          key={item.id}
          type="button"
          aria-current={tab === item.id ? 'page' : undefined}
          onClick={() => { setTab(item.id); window.scrollTo(0, 0) }}
          className={`relative flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl px-1 text-[11px] font-medium md:flex-row md:justify-start md:gap-3 md:px-4 md:text-sm ${
            tab === item.id ? 'bg-emerald-100 text-emerald-900' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6 fill-none stroke-current stroke-2">
            <path d={item.icon} strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {item.label}
        </button>
      ))}
    </nav>
  )

  return (
    <div className="mx-auto flex min-h-dvh max-w-4xl">
      <aside className="sticky top-0 hidden h-dvh w-56 shrink-0 border-r border-slate-200 bg-white p-3 md:block">
        {nav('grid gap-1')}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-2 border-b border-slate-200 bg-white px-4 py-3">
          <span aria-hidden="true" className="hidden h-11 w-11 shrink-0 place-items-center rounded-2xl bg-emerald-700 min-[400px]:grid text-lg font-bold text-white">{name.charAt(0).toUpperCase()}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs text-slate-500">{name}</p>
            <h1 className="truncate text-lg font-bold">{TABS.find((t) => t.id === tab)?.label}</h1>
          </div>
          {TABS.filter((t) => t.id === 'alerts' || t.id === 'settings').map((t) => (
            <button key={t.id} type="button" aria-label={t.label} onClick={() => setTab(t.id)} className={`relative grid h-11 w-11 shrink-0 place-items-center rounded-xl ${tab === t.id ? 'bg-emerald-100' : 'hover:bg-slate-100'}`}>
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6 fill-none stroke-current stroke-2"><path d={t.icon} strokeLinecap="round" /></svg>
              {t.id === 'alerts' && count > 0 && <span className="absolute top-0 right-0 rounded-full bg-red-600 px-1.5 text-xs text-white">{count}</span>}
            </button>
          ))}
          <div className="rounded-full bg-emerald-700 px-2 py-1 text-white"><ConnectionBadge /></div>
        </header>
        <SyncBar db={db} />
        <main ref={page} className="flex-1 space-y-4 p-4">
          {tab === 'sale' && <SalePage db={db} />}
          {tab === 'purchase' && <PurchasePage db={db} />}
          {tab === 'products' && <ProductsPage db={db} />}
          {tab === 'stock' && <StockPage db={db} />}
          {tab === 'customers' && <CreditPage db={db} />}
          {tab === 'stats' && <BilanPage db={db} />}
          {tab === 'alerts' && <AlertsPage db={db} />}
          {tab === 'settings' && (
            <>
              <SettingsMenu sections={[
                { title: 'Paramètres du compte', detail: identity.email, content: <><PasswordPanel email={identity.email} /><AccountPanel email={identity.email} pending={pending} /></> },
                { title: 'Mon magasin', detail: 'Nom, alertes, catégories', content: <StoreSettings db={db} name={name} onSaved={(n) => { setName(n); writeCache(`epicerie-store:${identity.userId}`, { ...store, name: n }) }} /> },
                { title: 'Comptes clients', detail: 'Réservé à l’administrateur', content: <><AccountsAdmin /><AdminPanel /><p className="text-sm text-slate-500">Vide si vous n’êtes pas administrateur.</p></> },
              ]} />
              <InstallButton />
            </>
          )}
        </main>
        <div className="sticky bottom-0 z-20">
          <UpdateBanner />
          {nav('flex overflow-x-auto [&>button]:min-w-0 [&>button]:flex-1 border-t border-slate-200 bg-white p-1 md:hidden')}
        </div>
      </div>
    </div>
  )
}
