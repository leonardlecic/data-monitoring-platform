import { InfoHint } from '@/components/info-hint'
import { HINT } from '@/lib/hints'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Line, LineChart, XAxis, YAxis } from 'recharts'
import { ChartContainer, ChartTooltip, type ChartConfig } from '@/components/ui/chart'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import type { StationDetail } from '@/lib/data'
import { availableRanges, fillGaps, filterRange, historyTitle, timeTicks, type Period, type RangeChoice } from '@/lib/history'
import { bestTimes, bestTimeText } from '@/lib/besttime'
import { hourlySeries } from '@/lib/stats'
import { DOW_LONG, DOW_SHORT, fmtDayHour, fmtHour, fmtNumber, fmtPercent, fmtShortDay } from '@/lib/format'

const hourlyConfig = { avgBikes: { label: 'Prosječno bicikala', color: 'var(--chart-1)' } } satisfies ChartConfig
const historyConfig = { bikes: { label: 'Bicikala', color: 'var(--chart-1)' } } satisfies ChartConfig

function TipBox({ title, lines }: { title: string; lines: string[] }) {
  return (
    <div className="rounded-lg border bg-popover px-2.5 py-1.5 text-xs text-popover-foreground">
      <div className="font-medium">{title}</div>
      {lines.map((l) => (
        <div key={l} className="tabular text-muted-foreground">{l}</div>
      ))}
    </div>
  )
}

export function HourlyChart({ profile, sel, setSel }: { profile: StationDetail['profile']; sel: string; setSel: (v: string) => void }) {
  const dow = sel === 'all' ? null : Number(sel)
  const data = useMemo(() => hourlySeries(profile, dow), [profile, dow])
  const hasData = data.some((d) => d.avgBikes !== null)
  const scope = dow === null ? 'cijeli tjedan' : DOW_LONG[dow]

  return (
    <section aria-labelledby="hourly-title" className="space-y-3">
      <div className="flex items-center gap-1">
        <h3 id="hourly-title" className="text-sm font-medium">Prosječna dostupnost po satu</h3>
        <InfoHint label="Prosječna dostupnost po satu">{HINT.hourly}</InfoHint>
      </div>
      <ToggleGroup
        value={[sel]}
        onValueChange={(v) => v[0] && setSel(v[0])}
        variant="outline"
        size="sm"
        spacing={1}
        aria-label="Dan u tjednu"
        className="flex-wrap"
      >
        <ToggleGroupItem value="all" className="max-lg:h-11 max-lg:min-w-11">Cijeli tjedan</ToggleGroupItem>
        {DOW_SHORT.map((d, i) => (
          <ToggleGroupItem key={d} value={String(i)} aria-label={DOW_LONG[i]} className="max-lg:h-11 max-lg:min-w-11">
            {d}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {hasData ? (
        <>
          <ChartContainer config={hourlyConfig} className="aspect-auto h-44 w-full" role="img" aria-label={`Prosječan broj bicikala po satu, ${scope}. Tablica s podacima je ispod grafa za čitače zaslona.`}>
            <BarChart data={data} margin={{ left: -12, right: 4, top: 4 }} accessibilityLayer={false}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="hour" tickLine={false} axisLine={false} interval={2} tickFormatter={(h: number) => String(h)} />
              <YAxis tickLine={false} axisLine={false} width={36} allowDecimals={false} />
              <ChartTooltip
                cursor={{ fill: 'var(--muted)' }}
                content={({ active, payload }) => {
                  const row = payload?.[0]?.payload as (typeof data)[number] | undefined
                  if (!active || !row) return null
                  return (
                    <TipBox
                      title={fmtHour(row.hour)}
                      lines={[`Prosječno: ${fmtNumber(row.avgBikes)}`, `Prazno: ${fmtPercent(row.emptyRate)}`, `Uzoraka: ${fmtNumber(row.n, 0)}`]}
                    />
                  )
                }}
              />
              <Bar dataKey="avgBikes" fill="var(--color-avgBikes)" radius={[3, 3, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </ChartContainer>
          <table className="sr-only">
            <caption>Prosječna dostupnost po satu, {scope}</caption>
            <thead>
              <tr><th>Sat</th><th>Prosječno bicikala</th><th>Udio praznih</th><th>Uzoraka</th></tr>
            </thead>
            <tbody>
              {data.map((d) => (
                <tr key={d.hour}>
                  <td>{fmtHour(d.hour)}</td><td>{fmtNumber(d.avgBikes)}</td><td>{fmtPercent(d.emptyRate)}</td><td>{d.n}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : (
        <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
          Nema dovoljno podataka za odabrani dan.
        </p>
      )}
    </section>
  )
}

const RANGE_LABEL: Record<RangeChoice, string> = { '7': '7 dana', '14': '14 dana', all: 'Sve' }

function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() => setWidth(el.clientWidth))
    ro.observe(el)
    setWidth(el.clientWidth)
    return () => ro.disconnect()
  }, [])
  return [ref, width] as const
}

export function HistoryChart({ history, period }: { history: StationDetail['history']; period?: Period }) {
  const [sel, setSel] = useState<RangeChoice>('all')
  const [wrapRef, width] = useWidth()
  const options = useMemo(() => availableRanges(history), [history])
  const choice = options.includes(sel) ? sel : 'all'
  const shown = useMemo(() => filterRange(history, choice), [history, choice])
  const data = useMemo(() => fillGaps(shown), [shown])
  const title = historyTitle(shown, period)
  const ticks = useMemo(() => (data.length > 1 ? timeTicks(data[0]!.ts, data[data.length - 1]!.ts, width) : undefined), [data, width])
  const summary = useMemo(() => {
    const vals = data.filter((d) => d.bikes !== null).map((d) => d.bikes as number)
    if (vals.length === 0) return null
    return { min: Math.min(...vals), max: Math.max(...vals), avg: vals.reduce((a, b) => a + b, 0) / vals.length }
  }, [data])

  return (
    <section aria-labelledby="history-title" className="space-y-3">
      <div className="flex items-center gap-1">
        <h3 id="history-title" className="text-sm font-medium">{title}</h3>
        <InfoHint label="Povijest broja bicikala">{HINT.history}</InfoHint>
      </div>
      {options.length > 1 && (
        <ToggleGroup
          value={[choice]}
          onValueChange={(v) => v[0] && setSel(v[0] as RangeChoice)}
          variant="outline"
          size="sm"
          spacing={1}
          aria-label="Razdoblje povijesti"
        >
          {options.map((o) => (
            <ToggleGroupItem key={o} value={o} aria-label={o === 'all' ? 'Cijela povijest' : `Zadnjih ${o} dana`} className="max-lg:h-11 max-lg:min-w-11">
              {RANGE_LABEL[o]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      )}
      {summary ? (
        <>
          <div ref={wrapRef}>
            <ChartContainer config={historyConfig} className="aspect-auto h-40 w-full" role="img" aria-label={`${title}: najmanje ${fmtNumber(summary.min)}, najviše ${fmtNumber(summary.max)}, prosjek ${fmtNumber(summary.avg)} bicikala.`}>
              <LineChart data={data} margin={{ left: -12, right: 12, top: 4 }} accessibilityLayer={false}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="ts" type="number" scale="time" domain={['dataMin', 'dataMax']} ticks={ticks} interval={0} tickLine={false} axisLine={false} tickFormatter={(v: number) => fmtShortDay(v)} />
                <YAxis tickLine={false} axisLine={false} width={36} allowDecimals={false} />
                <ChartTooltip
                  content={({ active, payload }) => {
                    const row = payload?.[0]?.payload as (typeof data)[number] | undefined
                    if (!active || !row || row.bikes === null) return null
                    return <TipBox title={fmtDayHour(row.ts)} lines={[`Bicikala: ${fmtNumber(row.bikes)}`, `Prazno: ${fmtPercent(row.empty)}`]} />
                  }}
                />
                <Line dataKey="bikes" type="monotone" stroke="var(--color-bikes)" strokeWidth={data.length > 300 ? 1.5 : 2} dot={false} activeDot={{ r: 3 }} connectNulls={false} isAnimationActive={false} />
              </LineChart>
            </ChartContainer>
          </div>
          <p className="sr-only">
            Najmanje {fmtNumber(summary.min)}, najviše {fmtNumber(summary.max)}, prosjek {fmtNumber(summary.avg)} bicikala.
          </p>
        </>
      ) : (
        <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
          Nema podataka o povijesti dostupnosti.
        </p>
      )}
    </section>
  )
}

export default function StationCharts({ detail, period }: { detail: StationDetail; period?: Period }) {
  const [sel, setSel] = useState('all')
  const dow = sel === 'all' ? null : Number(sel)
  const best = useMemo(() => bestTimeText(bestTimes(detail.profile, dow)), [detail.profile, dow])
  return (
    <div className="space-y-6">
      {best && (
        <p className="-mt-2 text-sm text-muted-foreground" data-testid="best-time">
          <span className="font-medium text-foreground">Najbolje vrijeme</span> · {best}
          <InfoHint label="Najbolje vrijeme" className="-my-1 ml-1 align-middle">{HINT.bestTime}</InfoHint>
        </p>
      )}
      <HourlyChart profile={detail.profile} sel={sel} setSel={setSel} />
      <HistoryChart history={detail.history} period={period} />
    </div>
  )
}
