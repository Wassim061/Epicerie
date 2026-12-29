import { useEffect, useState } from 'react'
import { Button } from '../../components/ui/button'
import { supabase } from '../../lib/supabase'
import AuthShell from './AuthShell'
import NewPassword from './NewPassword'

/** Page ouverte par l'e-mail « Mot de passe oublié ». */
export default function ResetPassword({ onDone }: { onDone: () => void }) {
  const [ready, setReady] = useState<boolean | null>(null)
  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setReady(data.session !== null))
  }, [])
  if (ready === null) return <p role="status" className="p-6 text-center text-sm text-muted-foreground">Vérification du lien…</p>
  if (ready) return <NewPassword onDone={onDone} />
  return (
    <AuthShell title="Lien expiré ou déjà utilisé" description="Demandez un nouveau lien avec « Mot de passe oublié ? ».">
      <Button size="lg" className="w-full" onClick={onDone}>Retour à la connexion</Button>
    </AuthShell>
  )
}
