export const VIEWS = ['pregled', 'karta', 'prazne', 'favoriti', 'postavke'] as const
export type ViewName = (typeof VIEWS)[number]

export const VIEW_LABEL: Record<ViewName, string> = {
  pregled: 'Pregled',
  karta: 'Karta',
  prazne: 'Najčešće prazne',
  favoriti: 'Favoriti',
  postavke: 'Postavke',
}

export type Route = { kind: 'view'; view: ViewName } | { kind: 'station'; id: number }

export const DEFAULT_VIEW: ViewName = 'pregled'

export function parseHash(hash: string): Route {
  const [, kind, arg] = hash.replace(/^#/, '').split('/')
  if (kind === 'station' && arg && /^\d+$/.test(arg)) return { kind: 'station', id: Number(arg) }
  if (kind === 'view' && (VIEWS as readonly string[]).includes(arg ?? '')) {
    return { kind: 'view', view: arg as ViewName }
  }
  return { kind: 'view', view: DEFAULT_VIEW }
}

export function formatHash(route: Route): string {
  return route.kind === 'station' ? `#/station/${route.id}` : `#/view/${route.view}`
}
