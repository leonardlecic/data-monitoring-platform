export interface UsualTime {
  dow: number
  from: number
  to: number
}

export interface FavoritesState {
  ids: number[]
  usual: Record<string, UsualTime>
}

export const FAVORITES_KEY = 'bajsui.favorites'
const EMPTY: FavoritesState = { ids: [], usual: {} }

const isHour = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 23

/** Anything unexpected in stored JSON is dropped rather than trusted. */
export function parseFavorites(raw: string | null): FavoritesState {
  if (!raw) return EMPTY
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return EMPTY
  }
  if (typeof data !== 'object' || data === null) return EMPTY
  const d = data as { ids?: unknown; usual?: unknown }
  const ids = Array.isArray(d.ids)
    ? [...new Set(d.ids.filter((x): x is number => Number.isInteger(x)))]
    : []
  const usual: Record<string, UsualTime> = {}
  if (typeof d.usual === 'object' && d.usual !== null) {
    for (const [k, v] of Object.entries(d.usual)) {
      const u = v as Partial<UsualTime> | null
      if (ids.includes(Number(k)) && u && Number.isInteger(u.dow) && u.dow! >= 0 && u.dow! <= 6 && isHour(u.from) && isHour(u.to)) {
        usual[k] = { dow: u.dow!, from: u.from, to: u.to }
      }
    }
  }
  return { ids, usual }
}

export function createFavoritesStore(storage: Pick<Storage, 'getItem' | 'setItem'> | null = safeStorage()) {
  let state = EMPTY
  try {
    state = parseFavorites(storage?.getItem(FAVORITES_KEY) ?? null)
  } catch {
    /* unreadable storage */
  }
  const listeners = new Set<() => void>()

  const set = (next: FavoritesState) => {
    state = next
    try {
      storage?.setItem(FAVORITES_KEY, JSON.stringify(next))
    } catch {
      /* storage full or blocked: keep in memory */
    }
    listeners.forEach((l) => l())
  }

  return {
    getState: () => state,
    subscribe(l: () => void) {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    has: (id: number) => state.ids.includes(id),
    toggle(id: number) {
      if (state.ids.includes(id)) {
        const usual = { ...state.usual }
        delete usual[String(id)]
        set({ ids: state.ids.filter((x) => x !== id), usual })
      } else {
        set({ ...state, ids: [...state.ids, id] })
      }
    },
    setUsual(id: number, u: UsualTime | null) {
      if (!state.ids.includes(id)) return
      const usual = { ...state.usual }
      if (u) usual[String(id)] = u
      else delete usual[String(id)]
      set({ ...state, usual })
    },
    clear: () => set(EMPTY),
  }
}

function safeStorage(): Storage | null {
  try {
    return localStorage
  } catch {
    return null
  }
}

export type FavoritesStore = ReturnType<typeof createFavoritesStore>
export const favoritesStore: FavoritesStore = createFavoritesStore()
