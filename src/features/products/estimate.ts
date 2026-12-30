import type { CatalogItem } from './catalog'

// Prix de vente TRÈS approximatifs (DA) selon le début du nom. Ce ne sont pas des prix réels.
const GUESS: [RegExp, number][] = [
  [/^EAU DE (TOILETTE|PARFUM)|^PARFUM|^COFFRET/, 1500],
  [/^EAU/, 40], [/^JUS/, 120], [/^(SODA|LIMONADE|COCA|PEPSI|HAMOUD)/, 100],
  [/^LAIT/, 140], [/^YAOURT/, 35], [/^FROMAGE/, 220], [/^BEURRE/, 250], [/^MARGARINE/, 150],
  [/^HUILE/, 600], [/^SUCRE/, 150], [/^SEMOULE/, 250], [/^FARINE/, 80], [/^(PATE|SPAGHETTI|COUSCOUS)/, 100], [/^RIZ/, 250],
  [/^CAFE/, 300], [/^THE/, 150], [/^(BISCUIT|GAUFRETTE|GALETTE)/, 80], [/^(CHOCOLAT|TABLETTE)/, 200], [/^(BONBON|CHEWING|SUCETTE)/, 20],
  [/^CHIPS/, 60], [/^CONFITURE/, 220], [/^(THON|SARDINE)/, 200], [/^(TOMATE|HARISSA)/, 150],
  [/^(SHAMPOOING|SHAMPO|SH )/, 350], [/^SAVON/, 100], [/^DENTIFRICE/, 180], [/^(DEO|DEODORANT)/, 350], [/^(COUCHE|SERVIETTE)/, 400],
  [/^(LESSIVE|DETERGENT)/, 350], [/^(JAVEL|NETTOYANT)/, 120],
]

export function suggestPrice(item: CatalogItem) {
  const sale = item.prix_vente ?? GUESS.find(([start]) => start.test(item.designation.toUpperCase()))?.[1] ?? 150
  return {
    sale: String(sale),
    purchase: String(item.prix_achat ?? Math.round(sale * 0.85)),
    estimated: !item.prix_vente || Boolean(item.prix_estime),
  }
}
