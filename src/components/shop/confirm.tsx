import { useState, useSyncExternalStore, type FormEvent } from 'react'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '../ui/alert-dialog'
import { Button, buttonVariants } from '../ui/button'
import { TextField } from './kit'

interface Request {
  title: string
  description?: string
  action: string
  destructive?: boolean
  input?: { label: string; value: string; suffix?: string; validate: (text: string) => string | null }
  resolve: (value: string | null) => void
}

let current: Request | null = null
const listeners = new Set<() => void>()
function show(next: Request | null) { current = next; listeners.forEach((l) => l()) }
function subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener) } }

/** Demande une confirmation. Vrai si la personne accepte. */
export function confirmAction(options: Omit<Request, 'resolve' | 'input'>): Promise<boolean> {
  return new Promise((resolve) => show({ ...options, resolve: (v) => resolve(v !== null) }))
}

/** Demande une valeur ; null si la personne annule. */
export function askText(options: Omit<Request, 'resolve' | 'input'> & { input: NonNullable<Request['input']> }): Promise<string | null> {
  return new Promise((resolve) => show({ ...options, resolve }))
}

export function ConfirmHost() {
  const request = useSyncExternalStore(subscribe, () => current)
  const settle = (value: string | null) => { const r = current; show(null); r?.resolve(value) }
  return (
    <AlertDialog open={request !== null} onOpenChange={(open) => { if (!open && current) settle(null) }}>
      {request && (
        <AlertDialogContent {...(request.description ? {} : { 'aria-describedby': undefined })}>
          <AlertDialogHeader className="text-left">
            <AlertDialogTitle className="text-base">{request.title}</AlertDialogTitle>
            {request.description && <AlertDialogDescription>{request.description}</AlertDialogDescription>}
          </AlertDialogHeader>
          {request.input ? <AskForm request={request} input={request.input} settle={settle} /> : (
            <AlertDialogFooter className="gap-2 sm:space-x-0">
              <AlertDialogCancel className="mt-0">Annuler</AlertDialogCancel>
              <AlertDialogAction className={buttonVariants({ variant: request.destructive ? 'destructive' : 'default' })} onClick={() => settle('')}>{request.action}</AlertDialogAction>
            </AlertDialogFooter>
          )}
        </AlertDialogContent>
      )}
    </AlertDialog>
  )
}

function AskForm({ request, input, settle }: { request: Request; input: NonNullable<Request['input']>; settle: (value: string | null) => void }) {
  const [text, setText] = useState(input.value)
  const [error, setError] = useState<string | null>(null)
  function submit(event: FormEvent) {
    event.preventDefault()
    event.stopPropagation()
    const problem = input.validate(text)
    if (problem) setError(problem)
    else settle(text)
  }
  return (
    <form noValidate onSubmit={submit} className="space-y-4">
      <TextField label={input.label} autoFocus value={text} error={error ?? undefined} {...(input.suffix ? { suffix: input.suffix, inputMode: 'decimal' as const } : {})} onChange={(e) => setText(e.target.value)} />
      <AlertDialogFooter className="gap-2 sm:space-x-0">
        <AlertDialogCancel className="mt-0">Annuler</AlertDialogCancel>
        <Button type="submit">{request.action}</Button>
      </AlertDialogFooter>
    </form>
  )
}
