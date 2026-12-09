import { useEffect, useRef, useState } from 'react'

/** Keeps the last non-null id so a closing sheet can finish its exit animation with its content intact. */
export function useLastId(id: number | null): number | null {
  const [last, setLast] = useState(id)
  if (id !== null && id !== last) setLast(id)
  return id ?? last
}

/** Returns focus to the element that was focused when the panel opened. */
export function useRestoreFocus(open: boolean, enabled = true) {
  const opener = useRef<HTMLElement | null>(null)
  const wasOpen = useRef(false)
  useEffect(() => {
    if (!enabled) return
    if (open && !wasOpen.current) {
      opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    } else if (!open && wasOpen.current) {
      const el = opener.current
      if (el?.isConnected) el.focus()
      opener.current = null
    }
    wasOpen.current = open
  }, [open, enabled])
}
