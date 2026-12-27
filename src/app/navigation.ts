export const TABS = [
  { id: 'sale', label: 'Vente', icon: 'M3 4h2l2 12h11l2-8H6M9 20h.01M17 20h.01' },
  { id: 'purchase', label: 'Achat', icon: 'M12 3v12m0 0-4-4m4 4 4-4M4 21h16' },
  { id: 'products', label: 'Produits', icon: 'M4 7l8-4 8 4v10l-8 4-8-4zM4 7l8 4 8-4M12 11v10' },
  { id: 'stock', label: 'Stock', icon: 'M4 4h16v16H4zM4 12h16M10 8h4M10 16h4' },
  { id: 'customers', label: 'Clients', icon: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0' },
  { id: 'suppliers', label: 'Fournisseurs', icon: 'M2 6h11v10H2zM13 10h5l3 3v3h-8M6 19h.01M17 19h.01' },
  { id: 'stats', label: 'Bilan', icon: 'M5 21V11M12 21V4M19 21v-7' },
  { id: 'alerts', label: 'Alertes', icon: 'M6 16V10a6 6 0 0 1 12 0v6l2 2H4zM10 21h4' },
  { id: 'settings', label: 'Paramètres', icon: 'M4 7h16M4 17h16M9 4v6M15 14v6' },
] as const

export type Tab = (typeof TABS)[number]['id']
