import { useState } from 'react'
import { ChevronsUpDown } from 'lucide-react'
import type { Product } from '../../db/db'
import { toInput } from '../../lib/money'
import { cn } from '../../lib/utils'
import { Button } from '../ui/button'
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from '../ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover'

/** Choix d'un produit avec recherche par nom ou code-barres. */
export default function ProductPicker({ products, value, onChange, ...ids }: {
  products: Product[]; value: string; onChange: (id: string) => void
  id?: string; 'aria-describedby'?: string | undefined; 'aria-invalid'?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const q = search.trim().toLowerCase()
  const selected = products.find((p) => p.id === value)
  const shown = products
    .filter((p) => p.name.toLowerCase().includes(q) || (p.barcode ?? '').includes(q))
    .sort((a, b) => a.name.localeCompare(b.name, 'fr')).slice(0, 50)
  return (
    <Popover modal open={open} onOpenChange={(o) => { setOpen(o); setSearch('') }}>
      <PopoverTrigger asChild>
        <Button {...ids} type="button" variant="outline" role="combobox" aria-expanded={open} className="h-10 w-full justify-between px-3 font-normal">
          <span className={cn('truncate', !selected && 'text-muted-foreground')}>{selected ? selected.name : 'Choisir un produit'}</span>
          <ChevronsUpDown className="opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-(--radix-popover-trigger-width) p-0">
        <Command shouldFilter={false}>
          <CommandInput placeholder="Nom ou code-barres" value={search} onValueChange={setSearch} />
          <CommandList>
            <CommandEmpty>Aucun produit trouvé.</CommandEmpty>
            {shown.map((p) => (
              <CommandItem key={p.id} value={p.id} onSelect={() => { onChange(p.id); setOpen(false) }}>
                <span className="min-w-0 flex-1 truncate">{p.name}</span>
                <span className="num shrink-0 text-xs text-muted-foreground">Stock {toInput(p.quantity)}</span>
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
