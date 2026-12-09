import { useCallback, useEffect, useState } from 'react'
import { applyTheme, loadTheme, resolveTheme, saveTheme, type ResolvedTheme, type ThemePref } from '@/lib/theme'

const DARK_QUERY = '(prefers-color-scheme: dark)'

export function useTheme() {
  const [pref, setPrefState] = useState<ThemePref>(() => loadTheme())
  const [systemDark, setSystemDark] = useState(() => window.matchMedia(DARK_QUERY).matches)

  useEffect(() => {
    const mql = window.matchMedia(DARK_QUERY)
    const onChange = () => setSystemDark(mql.matches)
    mql.addEventListener('change', onChange)
    return () => mql.removeEventListener('change', onChange)
  }, [])

  const resolved: ResolvedTheme = resolveTheme(pref, systemDark)
  useEffect(() => applyTheme(resolved), [resolved])

  const setPref = useCallback((p: ThemePref) => {
    saveTheme(p)
    setPrefState(p)
  }, [])

  return { pref, resolved, setPref }
}
