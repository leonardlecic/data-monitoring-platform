import { StatusDot } from '@/components/status'
import { classify, STATUS_LABEL } from '@/lib/status'
import { formatHash } from '@/lib/route'
import { fmtFreeSpaces, fmtNumber, fmtPercent } from '@/lib/format'
import type { Station } from '@/lib/data'
import { cn } from '@/lib/utils'

interface Props {
  station: Station
  selected?: boolean
  /** Show the empty rate as a thin bar (ranking view). */
  rate?: boolean
  onNavigate?: () => void
}

export function StationRow({ station, selected, rate, onNavigate }: Props) {
  const status = classify(station.latest)
  const freeSpaces = fmtFreeSpaces(station.latest.racks)
  return (
    <a
      href={formatHash({ kind: 'station', id: station.id })}
      aria-current={selected ? 'true' : undefined}
      onClick={onNavigate}
      className={cn(
        'flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors hover:bg-muted',
        selected && 'bg-accent text-accent-foreground hover:bg-accent',
      )}
    >
      <StatusDot status={status} />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium" translate="no">{station.name}</span>
        {rate && (
          <span aria-hidden="true" className="mt-1.5 block h-1 overflow-hidden rounded-full bg-muted">
            <span className="block h-full rounded-full bg-empty" style={{ width: `${(station.emptyRate ?? 0) * 100}%` }} />
          </span>
        )}
      </span>
      {rate ? (
        <span className="tabular shrink-0 font-medium">{fmtPercent(station.emptyRate, 1)}</span>
      ) : (
        <span className="tabular shrink-0 text-muted-foreground">
          <span className="font-semibold text-foreground">{fmtNumber(station.latest.bikes, 0)}</span>
          {' bicikala'}
          <span className="sr-only">{`, ${STATUS_LABEL[status]}`}</span>
          {freeSpaces && <span className="block text-right text-xs">{freeSpaces}</span>}
        </span>
      )}
    </a>
  )
}
