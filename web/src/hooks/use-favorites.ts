import { useSyncExternalStore } from 'react'
import { favoritesStore, type FavoritesStore } from '@/lib/favorites'

export function useFavorites(store: FavoritesStore = favoritesStore) {
  const state = useSyncExternalStore(store.subscribe, store.getState)
  return { ...state, store }
}
