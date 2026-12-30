import { CircleUser, ShieldCheck, Store as StoreIcon } from 'lucide-react'
import { useState } from 'react'
import InstallButton from '../../components/InstallButton'
import type { EpicerieDB } from '../../db/db'
import { cn } from '../../lib/utils'
import { PinPanel } from '../security/PinLock'
import AccountPanel from './AccountPanel'
import AccountsAdmin from './AccountsAdmin'
import PasswordPanel from './PasswordPanel'
import StoreSettings from './StoreSettings'

type Section = 'account' | 'store' | 'admin'

export default function SettingsPage({ db, email, pending, name, onRenamed, isAdmin, intent }: {
  db: EpicerieDB; email: string; pending: number; name: string; onRenamed: (name: string) => void; isAdmin: boolean; intent?: string | undefined
}) {
  const sections = [
    { id: 'account' as const, label: 'Compte', icon: CircleUser },
    { id: 'store' as const, label: 'Magasin', icon: StoreIcon },
    ...(isAdmin ? [{ id: 'admin' as const, label: 'Comptes clients', icon: ShieldCheck }] : []),
  ]
  const [picked, setPicked] = useState<Section>(intent === 'store' || intent === 'admin' ? intent : 'account')
  const section = sections.some((s) => s.id === picked) ? picked : 'account'
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[12rem_minmax(0,1fr)]">
      <nav aria-label="Paramètres" className="flex gap-1 overflow-x-auto lg:sticky lg:top-20 lg:flex-col">
        {sections.map((s) => (
          <button key={s.id} type="button" aria-current={section === s.id ? 'page' : undefined} onClick={() => setPicked(s.id)}
            className={cn('flex h-9 items-center gap-2 rounded-md px-3 text-sm whitespace-nowrap transition-colors pointer-coarse:h-11', section === s.id ? 'bg-sidebar-accent font-medium text-sidebar-accent-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}>
            <s.icon aria-hidden="true" className="size-4" />{s.label}
          </button>
        ))}
      </nav>
      <div className="min-w-0 space-y-5">
        {section === 'account' && <><AccountPanel email={email} pending={pending} /><PinPanel /><PasswordPanel email={email} /><InstallButton /></>}
        {section === 'store' && <StoreSettings db={db} name={name} onSaved={onRenamed} />}
        {section === 'admin' && <AccountsAdmin />}
      </div>
    </div>
  )
}
