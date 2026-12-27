/** Date locale au format AAAA-MM-JJ. */
export function isoDay(date: Date): string {
  const two = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`
}

/** Nombre de jours entre aujourd'hui et une date AAAA-MM-JJ (négatif si passée). */
export function daysUntil(day: string): number {
  return Math.round((Date.parse(day) - Date.parse(isoDay(new Date()))) / 86_400_000)
}
