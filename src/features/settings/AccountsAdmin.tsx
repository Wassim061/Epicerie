import { createClient } from '@supabase/supabase-js'
import { useServerFn } from '@tanstack/react-start'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { ShieldCheck, UserPlus } from 'lucide-react'
import { toast } from 'sonner'
import { confirmAction } from '../../components/shop/confirm'
import { BusyButton, DefinitionList, EmptyState, Notice, Panel, RowsSkeleton, SearchInput, SidePanel, TextField, type Tone } from '../../components/shop/kit'
import { Badge } from '../../components/ui/badge'
import { Button } from '../../components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../components/ui/table'
import { adminDeleteAccount, adminResetPassword } from '../../lib/accounts.functions'
import { supabase } from '../../lib/supabase'

interface Row { id: string; email: string; store_name: string | null; verified: boolean; blocked: boolean; approved: boolean; trial_ends_at: string; created_at?: string; last_sign_in_at?: string | null }

function state(r: Row): [string, Tone] {
  if (r.blocked) return ['Bloqué', 'danger']
  if (r.approved) return ['À vie', 'success']
  if (new Date(r.trial_ends_at) > new Date()) return [`Essai jusqu’au ${new Date(r.trial_ends_at).toLocaleDateString('fr')}`, 'neutral']
  return ['Essai expiré', 'warning']
}
const StateBadge = ({ row }: { row: Row }) => { const [label, tone] = state(row); return <Badge variant={tone}>{label}</Badge> }

/** Visible uniquement pour l'administrateur (vérifié par le serveur). */
export default function AccountsAdmin() {
  const deleteAccount = useServerFn(adminDeleteAccount)
  const resetPassword = useServerFn(adminResetPassword)
  const [creating, setCreating] = useState(false)
  const [busy, setBusy] = useState(false)
  const [rows, setRows] = useState<Row[] | null>(null)
  const [search, setSearch] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [openId, setOpenId] = useState('')

  const load = useCallback(async () => {
    const res = await supabase.rpc('admin_list_accounts')
    setRows(!res || res.error ? null : (res.data as Row[]))
  }, [])
  useEffect(() => { void load() }, [load])
  if (!rows) return <Panel flush><RowsSkeleton rows={4} /></Panel>

  async function act(row: Row, action: 'approve' | 'block' | 'unblock' | 'delete') {
    const texts = {
      approve: ['Valider à vie ?', 'Le compte n’aura plus de limite d’essai.', 'Valider'],
      block: ['Bloquer ce compte ?', 'La personne n’aura plus accès à l’application. Ses données sont conservées.', 'Bloquer'],
      unblock: ['Débloquer ce compte ?', 'La personne retrouve l’accès à son magasin.', 'Débloquer'],
      delete: ['Supprimer définitivement ce compte ?', 'Le magasin et toutes ses données sont supprimés. Cette action est irréversible.', 'Supprimer'],
    } as const
    const [title, detail, label] = texts[action]
    if (!(await confirmAction({ title, description: `${row.email}. ${detail}`, action: label, destructive: action === 'block' || action === 'delete' }))) return
    setBusy(true)
    try {
      const error = action === 'delete'
        ? (await deleteAccount({ data: { userId: row.id } })).error
        : (await supabase.rpc('admin_set_account', { p_user: row.id, p_action: action })).error?.message
      if (error) setMessage(`Erreur : ${error}`)
      else { setMessage(''); toast.success(action === 'delete' ? 'Compte supprimé.' : 'Compte mis à jour.') }
    } catch (e) {
      setMessage(`Erreur : ${e instanceof Error ? e.message : 'action impossible'}`)
    }
    setBusy(false)
    await load()
  }

  async function create(event: FormEvent) {
    event.preventDefault()
    // Client séparé : la session de l'administrateur n'est pas remplacée.
    const other = createClient(import.meta.env['VITE_SUPABASE_URL'] as string, import.meta.env['VITE_SUPABASE_PUBLISHABLE_KEY'] as string, { auth: { persistSession: false, storageKey: 'creation' } })
    const { data, error } = await other.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: window.location.origin } })
    if (error) return setMessage(`Erreur : ${error.message}`)
    if (!data.user?.identities?.length) return setMessage('Cet e-mail a déjà un compte.')
    setMessage('')
    setCreating(false)
    toast.success('Compte créé. La personne doit confirmer son e-mail.')
    setEmail('')
    setPassword('')
    await load()
  }

  async function reset(row: Row) {
    if (password.length < 8) return setMessage('Le mot de passe provisoire doit avoir au moins 8 caractères.')
    if (!(await confirmAction({ title: 'Changer le mot de passe ?', description: `${row.email} sera déconnecté de tous ses appareils.`, action: 'Changer' }))) return
    setBusy(true)
    const error = await resetPassword({ data: { userId: row.id, password } }).then((r) => r.error, (e: Error) => e.message)
    setBusy(false)
    if (error) return setMessage(`Erreur : ${error}`)
    setPassword('')
    setMessage('')
    toast.success('Mot de passe changé. Donnez-le à la personne, qui le modifiera ensuite dans Paramètres.')
  }

  const when = (d?: string | null) => (d ? new Date(d).toLocaleString('fr', { dateStyle: 'medium', timeStyle: 'short' }) : 'Jamais')
  const open = rows.find((r) => r.id === openId)
  const show = (id: string) => { setMessage(''); setPassword(''); setOpenId(id) }
  const shown = rows.filter((r) => `${r.email} ${r.store_name ?? ''}`.toLowerCase().includes(search.toLowerCase()))
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <SearchInput label="Rechercher un compte" className="basis-56" placeholder="E-mail ou magasin" value={search} onChange={(e) => setSearch(e.target.value)} />
        <Button className="h-10 w-full sm:w-auto" onClick={() => { setMessage(''); setPassword(''); setCreating(true) }}><UserPlus />Créer un compte</Button>
      </div>
      <Panel flush title={`Comptes clients (${rows.length})`}>
        {!shown.length ? <EmptyState icon={ShieldCheck} title={search ? 'Aucun compte ne correspond' : 'Aucun compte client'} /> : (
          <Table>
            <TableHeader><TableRow className="hover:bg-transparent"><TableHead>Magasin</TableHead><TableHead>État</TableHead><TableHead className="hidden text-right md:table-cell">Dernière connexion</TableHead></TableRow></TableHeader>
            <TableBody>
              {shown.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="w-full max-w-0"><button type="button" className="block max-w-full truncate text-left font-medium underline-offset-4 hover:underline" onClick={() => show(r.id)}>{r.store_name ?? 'Sans magasin'}</button><span className="block truncate text-xs text-muted-foreground">{r.email}</span></TableCell>
                  <TableCell><StateBadge row={r} /></TableCell>
                  <TableCell className="num hidden text-right whitespace-nowrap text-muted-foreground md:table-cell">{when(r.last_sign_in_at)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Panel>
      {creating && (
        <SidePanel title="Créer un compte" description="La personne reçoit un e-mail pour confirmer son adresse." onClose={() => setCreating(false)}
          footer={<><Button variant="outline" onClick={() => setCreating(false)}>Annuler</Button><Button type="submit" form="account-form">Créer</Button></>}>
          <form id="account-form" className="space-y-4" onSubmit={(e) => void create(e)}>
            <TextField label="E-mail" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            <TextField label="Mot de passe provisoire" required minLength={8} autoComplete="off" hint="8 caractères au minimum." value={password} onChange={(e) => setPassword(e.target.value)} />
            {message && <Notice tone="danger">{message}</Notice>}
          </form>
        </SidePanel>
      )}
      {open && (
        <SidePanel title={open.store_name ?? 'Compte'} description={open.email} onClose={() => setOpenId('')}>
          <div className="space-y-6">
            <DefinitionList rows={[['État', <StateBadge key="s" row={open} />], ['E-mail confirmé', open.verified ? 'Oui' : 'Non'], ['Compte créé le', when(open.created_at)], ['Dernière connexion', when(open.last_sign_in_at)]]} />
            {message && <Notice tone="danger">{message}</Notice>}
            <div className="grid grid-cols-2 gap-2">
              {!open.approved && <BusyButton busy={busy} onClick={() => void act(open, 'approve')}>Valider à vie</BusyButton>}
              <Button variant="outline" disabled={busy} onClick={() => void act(open, open.blocked ? 'unblock' : 'block')}>{open.blocked ? 'Débloquer' : 'Bloquer'}</Button>
            </div>
            <form className="space-y-3 border-t pt-5" onSubmit={(e) => { e.preventDefault(); void reset(open) }}>
              <TextField label="Mot de passe provisoire" autoComplete="off" hint="Pour une personne qui a perdu l’accès à son compte." value={password} onChange={(e) => setPassword(e.target.value)} />
              <Button type="submit" variant="outline" disabled={busy}>Réinitialiser le mot de passe</Button>
            </form>
            <div className="border-t pt-5"><Button variant="ghost" className="w-full text-danger hover:bg-danger-soft hover:text-danger" disabled={busy} onClick={() => void act(open, 'delete')}>Supprimer le compte</Button></div>
          </div>
        </SidePanel>
      )}
    </div>
  )
}
