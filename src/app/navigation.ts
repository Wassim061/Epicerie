import { Bell, BookUser, ChartNoAxesColumn, LayoutDashboard, Boxes, Package, Settings, ShoppingCart, Truck, Wallet, type LucideIcon } from 'lucide-react'

export type Tab = 'dashboard' | 'sale' | 'purchase' | 'products' | 'stock' | 'customers' | 'stats' | 'expenses' | 'alerts' | 'settings'

/** Ouvre un écran, avec une action facultative (ex. « new » : ouvrir le formulaire). */
export type Go = (tab: Tab, intent?: string) => void

export interface NavItem { id: Tab; label: string; icon: LucideIcon }

export const NAV: { title: string; items: NavItem[] }[] = [
  { title: 'Au quotidien', items: [
    { id: 'dashboard', label: 'Tableau de bord', icon: LayoutDashboard },
    { id: 'sale', label: 'Vente', icon: ShoppingCart },
    { id: 'purchase', label: 'Achat', icon: Truck },
    { id: 'customers', label: 'Crédit', icon: BookUser },
  ] },
  { title: 'Magasin', items: [
    { id: 'products', label: 'Produits', icon: Package },
    { id: 'stock', label: 'Stock', icon: Boxes },
    { id: 'alerts', label: 'Alertes', icon: Bell },
    { id: 'expenses', label: 'Dépenses', icon: Wallet },
    { id: 'stats', label: 'Bilan', icon: ChartNoAxesColumn },
  ] },
  { title: 'Réglages', items: [{ id: 'settings', label: 'Paramètres', icon: Settings }] },
]

export const ITEMS = NAV.flatMap((g) => g.items)

/** Barre du bas sur téléphone ; le reste s'ouvre avec « Plus ». */
export const MOBILE_TABS: Tab[] = ['dashboard', 'products', 'sale', 'customers']
