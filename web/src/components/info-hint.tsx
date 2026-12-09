import { Popover } from '@base-ui/react/popover'
import { Info } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * Small "i" button that explains a statistic. Opens on hover, keyboard focus-activation (Enter/Space)
 * and tap/click; closes on Escape, outside press or a second click. Non-modal: it never traps focus.
 * The popup is portalled and collision-aware, so scroll areas and sheets cannot clip it.
 */
export function InfoHint({ label, children, className }: { label: string; children: string; className?: string }) {
  return (
    <Popover.Root>
      <Popover.Trigger
        openOnHover
        delay={150}
        closeDelay={120}
        aria-label={`Objašnjenje: ${label}`}
        className={cn(
          'inline-grid size-6 shrink-0 place-items-center rounded-full text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-popup-open:text-foreground pointer-coarse:size-8',
          className,
        )}
      >
        <Info aria-hidden="true" className="size-3.5" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="top" align="center" sideOffset={6} collisionPadding={12} className="z-[70]">
          <Popover.Popup className="max-w-[min(18rem,calc(100vw-1.5rem))] rounded-lg border bg-popover px-3 py-2 text-xs leading-relaxed text-popover-foreground shadow-md outline-none">
            {children}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}
