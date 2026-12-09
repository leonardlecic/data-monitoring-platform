import { Info } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import type { Meta } from '@/lib/data'
import { fmtDateTime, fmtNumber } from '@/lib/format'

export function AboutDialog({ meta }: { meta: Meta | null }) {
  return (
    <Dialog>
      <DialogTrigger
        className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground lg:min-h-8"
      >
        <Info aria-hidden="true" className="size-3.5" />
        O podacima
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>O podacima</DialogTitle>
        <DialogDescription>Kako nastaju brojke koje vidite u BajsUI-ju.</DialogDescription>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            Trenutno stanje (broj bicikala, slobodna mjesta, održavanje) osvježava se uživo svake minute dok je stranica
            otvorena. Preglednik ga dohvaća izravno iz javnog Bajs (Nextbike) izvora na maps.nextbike.net; taj servis
            pritom vidi vašu IP adresu. Ako izvor nije dostupan, vidite zadnju snimku i to je jasno označeno.
          </li>
          <li>
            Statistike, grafovi i povijest temelje se na prikupljenoj bazi{meta ? ` do ${fmtDateTime(meta.to)}` : ''}; uživo
            se mijenja samo trenutno stanje.
          </li>
          <li>Stanje svih stanica bilježi se otprilike svakih 5 minuta (snimka stanja).</li>
          <li>Izvor je javni Bajs (Nextbike) izvor podataka.</li>
          <li>Vremena su pretvorena u vremensku zonu Europe/Zagreb, uključujući ljetno računanje vremena.</li>
          <li>Snimke na održavanju ne ulaze u udio praznih ni u prosjeke; prikazuju se zasebno kao udio održavanja.</li>
          <li>Uz svaki postotak naveden je broj uzoraka. Što je on manji, to je postotak manje pouzdan.</li>
          <li>U podacima postoje praznine: ako snimka nije stigla, to vrijeme nije u izračunu.</li>
        </ul>
        {meta ? (
          <dl className="tabular grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-xl border p-3">
            <dt className="text-muted-foreground">Razdoblje</dt>
            <dd>{fmtDateTime(meta.from)} – {fmtDateTime(meta.to)}</dd>
            <dt className="text-muted-foreground">Snimki</dt>
            <dd>{fmtNumber(meta.snapshots, 0)}</dd>
            <dt className="text-muted-foreground">Stanica</dt>
            <dd>{fmtNumber(meta.stations, 0)}</dd>
            <dt className="text-muted-foreground">Verzija podataka</dt>
            <dd translate="no">{meta.version}</dd>
          </dl>
        ) : (
          <p className="text-muted-foreground">Podaci još nisu učitani.</p>
        )}
      </DialogContent>
    </Dialog>
  )
}
