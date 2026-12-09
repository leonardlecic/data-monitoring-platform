export const TIMEZONE = 'Europe/Zagreb'
export const LOCALE = 'hr-HR'
export const DASH = '–'

const num = (digits: number, fixed = false) =>
  new Intl.NumberFormat(LOCALE, { minimumFractionDigits: fixed ? digits : 0, maximumFractionDigits: digits })

type Maybe = number | null | undefined
const missing = (v: Maybe): v is null | undefined => v == null || !Number.isFinite(v)

export function fmtNumber(v: Maybe, digits = 1, fixed = false): string {
  return missing(v) ? DASH : num(digits, fixed).format(v)
}

/** Ratio 0..1 formatted as a percent with a non-breaking space before the sign. */
export function fmtPercent(v: Maybe, digits = 0): string {
  return missing(v) ? DASH : `${num(digits).format(v * 100)}\u00a0%`
}

function buildFormatters(timeZone: string) {
  return {
    dateTime: new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone }),
    dateOnly: new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'numeric', year: 'numeric', timeZone }),
    shortDay: new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'numeric', timeZone }),
    timeSec: new Intl.DateTimeFormat(LOCALE, { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone }),
    dayHour: new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit', timeZone }),
  }
}

let fmts = buildFormatters(TIMEZONE)

/** Use the export's timezone when it is a valid IANA name, otherwise stay on Europe/Zagreb. */
export function setTimezone(tz: string | null | undefined): string {
  let next = TIMEZONE
  if (tz) {
    try {
      new Intl.DateTimeFormat(LOCALE, { timeZone: tz })
      next = tz
    } catch {
      /* invalid zone name: keep the default */
    }
  }
  fmts = buildFormatters(next)
  return next
}

function fmtWith(pick: (f: typeof fmts) => Intl.DateTimeFormat, iso: string | null | undefined): string {
  if (!iso) return DASH
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? DASH : pick(fmts).format(d)
}

export const fmtDateTime = (iso: string | null | undefined) => fmtWith((f) => f.dateTime, iso)
export const fmtTimeSeconds = (iso: string | null | undefined) => fmtWith((f) => f.timeSec, iso)
export const fmtDate = (iso: string | null | undefined) => fmtWith((f) => f.dateOnly, iso)
export const fmtShortDay = (ms: number) => fmts.shortDay.format(ms)
export const fmtDayHour = (ms: number) => fmts.dayHour.format(ms)

export const DOW_SHORT = ['Pon', 'Uto', 'Sri', 'Čet', 'Pet', 'Sub', 'Ned'] as const
export const DOW_LONG = [
  'ponedjeljak', 'utorak', 'srijeda', 'četvrtak', 'petak', 'subota', 'nedjelja',
] as const

export const fmtHour = (h: number) => `${String(h).padStart(2, '0')}:00`

/** Croatian noun form after a count: 1, 21 -> one; 2-4, 22-24 -> few; 0, 5-20, 25+ (and 11-14) -> many. */
export function freeSpacesLabel(n: number): string {
  const m10 = n % 10
  const m100 = n % 100
  if (m10 === 1 && m100 !== 11) return 'slobodno mjesto'
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return 'slobodna mjesta'
  return 'slobodnih mjesta'
}

/** "22 slobodnih mjesta"; null (feed gave no value) -> null so callers omit it. */
export function fmtFreeSpaces(n: number | null): string | null {
  return n === null ? null : `${fmtNumber(n, 0)} ${freeSpacesLabel(n)}`
}
