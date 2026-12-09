import { cn } from '@/lib/utils'
import { STATUS_LABEL, type Status } from '@/lib/status'

const DOT: Record<Status, string> = {
  good: 'bg-good',
  low: 'bg-low',
  empty: 'bg-empty',
  maintenance: 'bg-maint',
}

export function StatusDot({ status, className }: { status: Status; className?: string }) {
  return <span aria-hidden="true" className={cn('inline-block size-2.5 shrink-0 rounded-full', DOT[status], className)} />
}

/** Colour is always paired with the text label. */
export function StatusChip({ status }: { status: Status }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium">
      <StatusDot status={status} />
      {STATUS_LABEL[status]}
    </span>
  )
}
