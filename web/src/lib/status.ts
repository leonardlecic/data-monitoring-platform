import type { Latest } from './data'

export type Status = 'good' | 'low' | 'empty' | 'maintenance'

export const LOW_MAX = 2

export function classify(latest: Pick<Latest, 'bikes' | 'maintenance'>): Status {
  if (latest.maintenance) return 'maintenance'
  if (latest.bikes <= 0) return 'empty'
  if (latest.bikes <= LOW_MAX) return 'low'
  return 'good'
}

export const STATUS_LABEL: Record<Status, string> = {
  good: 'Ima bicikala',
  low: 'Malo bicikala',
  empty: 'Nema bicikala',
  maintenance: 'Održavanje',
}

// Map pins carry white text, so every fill keeps >= 4.5:1 against white.
export const PIN_COLOR: Record<Status, string> = {
  good: '#15803d',
  low: '#b45309',
  empty: '#be123c',
  maintenance: '#71717a',
}
