// Les montants sont des centimes (entiers) ; les quantités ont au plus 3 décimales.
const clean = (text: string) => text.replace(/\s/g, '').replace(',', '.')

export function parseMoney(text: string): number | null {
  const value = clean(text)
  return /^\d{1,10}(\.\d{1,2})?$/.test(value) ? Math.round(Number(value) * 100) : null
}

export function parseQuantity(text: string): number | null {
  const value = clean(text)
  return /^\d{1,8}(\.\d{1,3})?$/.test(value) ? Number(value) : null
}

export function formatMoney(centimes: number): string {
  const amount = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2 }).format(centimes / 100).replace(/\u202f/g, '\u00a0')
  return `${amount} DA`
}

export const toInput = (value: number) => String(value).replace('.', ',')
