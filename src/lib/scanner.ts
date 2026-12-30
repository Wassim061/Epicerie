import { useEffect, useRef } from 'react'

/** Reconnaît une rafale de touches (lecteur « clavier ») : rapide et terminée par Entrée ou Tab. */
export function createScanBuffer(maxGap = 60, minLength = 4) {
  let text = ''
  let last = 0
  return (key: string, time: number): string | null => {
    if (time - last > maxGap) text = ''
    last = time
    if (key === 'Enter' || key === 'Tab') {
      const code = text.length >= minLength ? text : null
      text = ''
      return code
    }
    if (key.length === 1) text += key
    return null
  }
}

/** Clavier AZERTY : la touche physique donne le chiffre même si elle affiche « & é " ». */
export function scanKey(e: { key: string; code: string; shiftKey: boolean }) {
  const digit = /^(?:Digit|Numpad)(\d)$/.exec(e.code)
  return digit && !e.shiftKey ? digit[1]! : e.key
}

export function useScanner(onScan: (code: string) => void) {
  const callback = useRef(onScan)
  callback.current = onScan
  useEffect(() => {
    const read = createScanBuffer()
    const listen = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.altKey || e.metaKey || e.repeat) return
      const code = read(scanKey(e), e.timeStamp)
      if (!code) return
      const target = e.target as HTMLElement
      // Champ code-barres d'un formulaire : le texte reste, le formulaire n'est pas envoyé.
      if (target.closest('[data-barcode]')) return e.preventDefault()
      // Les autres champs et les fenêtres ouvertes gardent la saisie normale.
      if (document.querySelector('dialog[open], [role=dialog], [role=alertdialog]')) return
      if (target.matches('input:not([type=search]), textarea, [contenteditable=true]')) return
      e.preventDefault()
      e.stopPropagation()
      callback.current(code)
    }
    window.addEventListener('keydown', listen, true)
    return () => window.removeEventListener('keydown', listen, true)
  }, [])
}
