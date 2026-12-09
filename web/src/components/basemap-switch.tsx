import type { Basemap } from '@/lib/basemap'
import { cn } from '@/lib/utils'

const OPTIONS: { value: Basemap; label: string }[] = [
  { value: 'satellite', label: 'Satelit' },
  { value: 'classic', label: 'Karta' },
]

export function BasemapSwitch({ value, onChange, className }: { value: Basemap; onChange: (b: Basemap) => void; className?: string }) {
  return (
    <div role="group" aria-label="Podloga karte" className={cn('inline-flex rounded-xl border bg-card p-0.5', className)}>
      {OPTIONS.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'min-h-11 min-w-16 rounded-[10px] px-3 text-sm font-medium transition-colors hover:bg-muted lg:min-h-9',
            value === o.value && 'bg-primary text-primary-foreground hover:bg-primary',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
