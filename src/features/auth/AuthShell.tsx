import { Eye, EyeOff } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import InstallButton from '../../components/InstallButton'
import { Field } from '../../components/shop/kit'
import Logo from '../../components/shop/Logo'
import UpdateBanner from '../../components/UpdateBanner'
import { Button } from '../../components/ui/button'
import { Input } from '../../components/ui/input'

/** Cadre commun aux écrans de connexion. */
export default function AuthShell({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <aside className="hidden flex-col justify-between bg-brand p-10 text-brand-foreground lg:flex">
        <p className="flex items-center gap-3 font-semibold"><Logo />Épicerie</p>
        <div className="max-w-sm">
          <p className="text-3xl leading-tight font-semibold tracking-tight text-balance">Votre caisse, votre stock et votre carnet de crédit au même endroit.</p>
          <p className="mt-4 text-brand-muted">Les ventes continuent sans Internet et se synchronisent dès le retour de la connexion.</p>
        </div>
        <p className="text-sm text-brand-muted">Gestion de magasin</p>
      </aside>
      <main className="flex flex-col px-5 py-6 sm:px-10">
        <p className="flex items-center gap-2.5 font-semibold lg:hidden"><Logo className="size-7" />Épicerie</p>
        <div className="m-auto w-full max-w-sm py-10">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          {description && <p className="mt-2 text-sm text-pretty text-muted-foreground">{description}</p>}
          <div className="mt-7">{children}</div>
          <div className="mt-6 empty:hidden"><InstallButton /></div>
        </div>
      </main>
      <UpdateBanner />
    </div>
  )
}

export function PasswordField({ label, value, onChange, isNew, error }: { label: string; value: string; onChange: (value: string) => void; isNew?: boolean; error?: string | undefined }) {
  const [visible, setVisible] = useState(false)
  return (
    <Field label={label} required error={error} {...(isNew ? { hint: '8 caractères au minimum.' } : {})}>
      {(ids) => (
        <div className="relative">
          <Input {...ids} type={visible ? 'text' : 'password'} required minLength={isNew ? 8 : undefined} autoComplete={isNew ? 'new-password' : 'current-password'} className="pr-11" value={value} onChange={(e) => onChange(e.target.value)} />
          <Button type="button" variant="ghost" size="icon-sm" className="absolute inset-y-0 right-1 my-auto text-muted-foreground" aria-label={visible ? 'Masquer la saisie' : 'Afficher la saisie'} aria-pressed={visible} onClick={() => setVisible(!visible)}>{visible ? <EyeOff /> : <Eye />}</Button>
        </div>
      )}
    </Field>
  )
}
