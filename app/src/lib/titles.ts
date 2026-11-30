const FOUND_PREFIX = '[Found] '

/** Comparison key for article titles: case-insensitive, spaces and underscores equivalent. */
export function normalizeTitle(title: string | null | undefined): string {
  if (!title) return ''
  return stripFound(title).trim().replace(/[\s_]+/g, '_').toLowerCase()
}

/** Human-readable form of a stored title ("New_York_City" → "New York City"). */
export function displayTitle(title: string): string {
  return stripFound(title).replace(/_/g, ' ').trim()
}

export function isFoundTag(title: string): boolean {
  return title.startsWith(FOUND_PREFIX)
}

export function stripFound(title: string): string {
  return isFoundTag(title) ? title.slice(FOUND_PREFIX.length) : title
}

export function withFoundTag(title: string): string {
  return FOUND_PREFIX + stripFound(title)
}

/** Stored form used in the database (underscores, like Wikipedia URLs). */
export function storedTitle(title: string): string {
  return stripFound(title).trim().replace(/\s+/g, '_')
}

export function sameTitle(a: string | null | undefined, b: string | null | undefined): boolean {
  const na = normalizeTitle(a)
  return na !== '' && na === normalizeTitle(b)
}
