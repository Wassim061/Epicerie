import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { SidePanel, TextField } from '../../components/shop/kit'
import { Button } from '../../components/ui/button'
import { supabase } from '../../lib/supabase'

/** Numéro WhatsApp de l'administrateur, format international sans « + » (ex. 213550000000). */
const WHATSAPP = import.meta.env['VITE_ADMIN_WHATSAPP'] as string | undefined
type Message = { id: number; user_id: string; from_admin: boolean; body: string; created_at: string }
type Contact = { id: string; name: string; email: string; phone: string | null }

export default function Help({ userId }: { userId: string }) {
  const [open, setOpen] = useState(false)
  const [admin, setAdmin] = useState(false)
  const [messages, setMessages] = useState<Message[]>([])
  const [contacts, setContacts] = useState<Contact[]>([])
  const [selected, setSelected] = useState('')
  const [body, setBody] = useState('')
  const [error, setError] = useState('')
  const thread = admin ? selected : userId

  const load = useCallback(async () => {
    // « as never » : table ajoutée après la génération des types.
    const isAdmin = (await supabase.rpc('is_admin' as never)).data === true
    setAdmin(isAdmin)
    if (isAdmin) setContacts(((await supabase.rpc('support_contacts' as never)).data ?? []) as Contact[])
    const res = await supabase.from('support_messages' as never).select('*').order('created_at', { ascending: false }).limit(500)
    setError(res.error ? 'Messagerie indisponible. Vérifiez la connexion.' : '')
    setMessages(((res.data ?? []) as Message[]).reverse())
  }, [])
  useEffect(() => {
    if (!open) return
    void load()
    const timer = setInterval(() => void load(), 10_000)
    return () => clearInterval(timer)
  }, [open, load])

  async function send(event: FormEvent) {
    event.preventDefault()
    if (!body.trim()) return
    const res = await supabase.from('support_messages' as never).insert({ user_id: thread, from_admin: admin, body: body.trim() } as never)
    if (res.error) return setError('Message non envoyé.')
    setBody('')
    await load()
  }

  return (
    <>
      <Button className="fixed right-3 bottom-24 z-30 rounded-full shadow-lg md:bottom-4" onClick={() => setOpen(true)}>Aide</Button>
      {open && (
        <SidePanel title={admin ? 'Messages des clients' : 'Contacter l’administrateur'} onClose={() => setOpen(false)}>
          <div className="space-y-3">
            {!admin && WHATSAPP && <Button asChild variant="outline" className="w-full"><a href={`https://wa.me/${WHATSAPP}`} target="_blank" rel="noreferrer">Écrire sur WhatsApp</a></Button>}
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            {admin && !selected ? (
              contacts.length ? contacts.map((c) => (
                <Button key={c.id} variant="outline" className="h-auto w-full justify-start py-2 text-left" onClick={() => setSelected(c.id)}>
                  <span><b className="block">{c.name || c.email}</b><span className="text-muted-foreground">{c.phone}</span></span>
                </Button>
              )) : <p className="text-sm text-muted-foreground">Aucun message.</p>
            ) : (
              <>
                {admin && <Button variant="ghost" onClick={() => setSelected('')}>‹ Retour</Button>}
                {messages.filter((m) => m.user_id === thread).map((m) => (
                  <p key={m.id} className={`max-w-[85%] rounded-xl px-3 py-2 text-sm break-words ${m.from_admin === admin ? 'ml-auto bg-primary text-primary-foreground' : 'bg-muted'}`}>
                    {m.body}<span className="block text-[11px] opacity-70">{new Date(m.created_at).toLocaleString('fr', { dateStyle: 'short', timeStyle: 'short' })}</span>
                  </p>
                ))}
                <form className="space-y-2" onSubmit={(e) => void send(e)}>
                  <TextField label="Votre message" maxLength={1000} value={body} onChange={(e) => setBody(e.target.value)} />
                  <Button type="submit" className="w-full">Envoyer</Button>
                </form>
              </>
            )}
          </div>
        </SidePanel>
      )}
    </>
  )
}
