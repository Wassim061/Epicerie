import { supabase } from '../../lib/supabase'

export interface CatalogItem {
  code_barre: string
  designation: string
  prix_achat: number | null
  prix_vente: number | null
  prix_estime?: boolean // prix de test généré
}

const table = () => supabase?.from('catalog').select('code_barre, designation, prix_achat, prix_vente, prix_estime')

/** Cherche un code-barres dans le catalogue commun (Internet requis). */
export async function findInCatalog(code: string): Promise<CatalogItem | null> {
  const bare = code.replace(/^0+/, '')
  const result = await table()?.in('code_barre', [code, `0${code}`, bare]).limit(1)
  return result?.data?.[0] ?? null
}

export async function searchCatalog(text: string): Promise<CatalogItem[]> {
  const result = await table()?.ilike('designation', `%${text}%`).order('designation').limit(15)
  if (result?.error) throw new Error('Catalogue indisponible (Internet ?).')
  return result?.data ?? []
}
