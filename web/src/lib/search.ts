/** Lowercase, strip diacritics ("ŠPANSKO" -> "spansko"); đ has no decomposition so map it by hand. */
export function normalize(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .trim()
}

export function filterByName<T extends { name: string }>(items: T[], query: string): T[] {
  const tokens = normalize(query).split(/\s+/).filter(Boolean)
  if (tokens.length === 0) return items
  return items.filter((it) => {
    const n = normalize(it.name)
    return tokens.every((t) => n.includes(t))
  })
}
