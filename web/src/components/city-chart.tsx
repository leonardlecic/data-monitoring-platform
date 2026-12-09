import { InfoHint } from '@/components/info-hint'
import { HINT } from '@/lib/hints'
import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import { ChartContainer, ChartTooltip, type ChartConfig } from '@/components/ui/chart'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import type { CityProfile } from '@/lib/data'
import { cityHourly } from '@/lib/stats'
import { DOW_LONG, DOW_SHORT, fmtHour, fmtNumber, fmtPercent } from '@/lib/format'

const config = { share: { label: 'Udio praznih stanica', color: 'var(--chart-4)' } } satisfies ChartConfig

export default function CityChart({ city }: { city: CityProfile }) {
  const [sel, setSel] = useState('all')
  const dow = sel === 'all' ? null : Number(sel)
  const data = useMemo(
    () => cityHourly(city.profile, dow).map((h) => ({ ...h, share: h.emptyShare === null ? null : h.emptyShare * 100 })),
    [city.profile, dow],
  )
  if (!data.some((d) => d.share !== null)) return null
  const scope = dow === null ? 'cijeli tjedan' : DOW_LONG[dow]
  return (
    <section aria-labelledby="city-title" className="mx-4 mt-3 space-y-3 rounded-xl border p-3">
      <div className="flex items-center gap-1">
        <h2 id="city-title" className="text-sm font-medium">Udio praznih stanica po satu</h2>
        <InfoHint label="Udio praznih stanica po satu">{HINT.city}</InfoHint>
      </div>
      <ToggleGroup value={[sel]} onValueChange={(v) => v[0] && setSel(v[0])} variant="outline" size="sm" spacing={1} aria-label="Dan u tjednu (cijeli grad)" className="flex-wrap">
        <ToggleGroupItem value="all" className="max-lg:h-11 max-lg:min-w-11">Tjedan</ToggleGroupItem>
        {DOW_SHORT.map((d, i) => (
          <ToggleGroupItem key={d} value={String(i)} aria-label={DOW_LONG[i]} className="max-lg:h-11 max-lg:min-w-11">{d}</ToggleGroupItem>
        ))}
      </ToggleGroup>
      <ChartContainer config={config} className="aspect-auto h-32 w-full" role="img" aria-label={`Udio stanica bez bicikala po satu, ${scope}. Tablica s podacima je ispod grafa za čitače zaslona.`}>
        <BarChart data={data} margin={{ left: 0, right: 4, top: 4 }} accessibilityLayer={false}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="hour" tickLine={false} axisLine={false} interval={3} />
          <YAxis tickLine={false} axisLine={false} width={44} tickFormatter={(v: number) => `${v} %`} />
          <ChartTooltip
            cursor={{ fill: 'var(--muted)' }}
            content={({ active, payload }) => {
              const row = payload?.[0]?.payload as (typeof data)[number] | undefined
              if (!active || !row) return null
              return (
                <div className="rounded-lg border bg-popover px-2.5 py-1.5 text-xs text-popover-foreground">
                  <div className="font-medium">{fmtHour(row.hour)}</div>
                  <div className="tabular text-muted-foreground">Prazno: {fmtPercent(row.emptyShare, 1)}</div>
                  <div className="tabular text-muted-foreground">Prosjek bicikala: {fmtNumber(row.avgBikes)}</div>
                </div>
              )
            }}
          />
          <Bar dataKey="share" fill="var(--color-share)" radius={[3, 3, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ChartContainer>
      <table className="sr-only">
        <caption>Udio praznih stanica po satu, {scope}</caption>
        <thead><tr><th>Sat</th><th>Udio praznih</th><th>Prosjek bicikala</th></tr></thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.hour}><td>{fmtHour(d.hour)}</td><td>{fmtPercent(d.emptyShare, 1)}</td><td>{fmtNumber(d.avgBikes)}</td></tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
