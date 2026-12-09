import { useCallback, useState } from 'react'
import { loadBasemap, saveBasemap, type Basemap } from '@/lib/basemap'

export function useBasemap(): [Basemap, (b: Basemap) => void] {
  const [basemap, set] = useState<Basemap>(() => loadBasemap())
  const setBasemap = useCallback((b: Basemap) => {
    saveBasemap(b)
    set(b)
  }, [])
  return [basemap, setBasemap]
}
