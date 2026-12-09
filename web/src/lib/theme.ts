export type ThemePref = 'light' | 'dark' | 'system'
export type ResolvedTheme = 'light' | 'dark'

export const THEME_KEY = 'bajsui.theme'
const BG: Record<ResolvedTheme, string> = { light: '#fafafa', dark: '#09090b' }

export function parseTheme(raw: unknown): ThemePref {
  return raw === 'light' || raw === 'dark' || raw === 'system' ? raw : 'system'
}

export function resolveTheme(pref: ThemePref, systemDark: boolean): ResolvedTheme {
  return pref === 'system' ? (systemDark ? 'dark' : 'light') : pref
}

export function loadTheme(storage?: Pick<Storage, 'getItem'>): ThemePref {
  try {
    return parseTheme((storage ?? localStorage).getItem(THEME_KEY))
  } catch {
    return 'system'
  }
}

export function saveTheme(pref: ThemePref, storage?: Pick<Storage, 'setItem'>): void {
  try {
    ;(storage ?? localStorage).setItem(THEME_KEY, pref)
  } catch {
    /* storage unavailable: the choice just lasts for this session */
  }
}

export function applyTheme(theme: ResolvedTheme, root: HTMLElement = document.documentElement): void {
  root.classList.toggle('dark', theme === 'dark')
  root.style.colorScheme = theme
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', BG[theme])
}
