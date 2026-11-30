import { displayTitle, isFoundTag, normalizeTitle, stripFound } from '../lib/titles'

export const BOARD_SIZE = 25

export const WIN_LINES: readonly (readonly number[])[] = [
  [0, 1, 2, 3, 4],
  [5, 6, 7, 8, 9],
  [10, 11, 12, 13, 14],
  [15, 16, 17, 18, 19],
  [20, 21, 22, 23, 24],
  [0, 5, 10, 15, 20],
  [1, 6, 11, 16, 21],
  [2, 7, 12, 17, 22],
  [3, 8, 13, 18, 23],
  [4, 9, 14, 19, 24],
  [0, 6, 12, 18, 24],
  [4, 8, 12, 16, 20],
]

export interface Square {
  /** Title as stored on the board (may be a redirect). */
  title: string
  /** Canonical Wikipedia title, used for display and matching. Equal to `title` until resolved. */
  canonical: string
}

export function completedLines(found: Iterable<number>): (readonly number[])[] {
  const set = new Set(found)
  return WIN_LINES.filter((line) => line.every((i) => set.has(i)))
}

export function hasBingo(found: Iterable<number>): boolean {
  return completedLines(found).length > 0
}

/** How many squares away from a bingo the best line is (0 = bingo). */
export function squaresToBingo(found: Iterable<number>): number {
  const set = new Set(found)
  return Math.min(...WIN_LINES.map((line) => line.filter((i) => !set.has(i)).length))
}

/**
 * Board squares hit by visiting an article. `titles` should include both the link that was
 * clicked and the canonical title it resolved to, so redirects on either side still match.
 */
export function matchSquares(board: Square[], titles: string[], alreadyFound: Iterable<number> = []): number[] {
  const keys = new Set(titles.map(normalizeTitle).filter(Boolean))
  const skip = new Set(alreadyFound)
  const hits: number[] = []
  board.forEach((sq, i) => {
    if (skip.has(i)) return
    if (keys.has(normalizeTitle(sq.title)) || keys.has(normalizeTitle(sq.canonical))) hits.push(i)
  })
  return hits
}

/* ------------------------------------------------------------------ */
/* Board generation                                                    */
/* ------------------------------------------------------------------ */

export type CuratedArticle = string | { title: string }

export interface CuratedCategory {
  name: string
  group?: string
  articles: CuratedArticle[]
}

export interface CuratedData {
  groups: Record<string, { maxPerGame: number }>
  categories: CuratedCategory[]
}

export interface Pick {
  title: string
  category: string
}

const titleOf = (a: CuratedArticle) => (typeof a === 'string' ? a : a.title)

export function shuffle<T>(items: readonly T[], random = Math.random): T[] {
  const arr = [...items]
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

/**
 * Picks 26 articles from 26 different categories, respecting per-group caps
 * (e.g. at most one "occupations" list per card). The first pick is the starting article.
 */
export function pickArticles(data: CuratedData, count = BOARD_SIZE + 1, random = Math.random): Pick[] {
  const groupUse = new Map<string, number>()
  const used = new Set<string>()
  const picks: Pick[] = []

  for (const category of shuffle(data.categories, random)) {
    if (picks.length >= count) break
    if (!category.articles?.length) continue
    if (category.group) {
      const max = data.groups[category.group]?.maxPerGame ?? Infinity
      if ((groupUse.get(category.group) ?? 0) >= max) continue
    }
    const article = shuffle(category.articles, random).find((a) => !used.has(normalizeTitle(titleOf(a))))
    if (!article) continue
    used.add(normalizeTitle(titleOf(article)))
    if (category.group) groupUse.set(category.group, (groupUse.get(category.group) ?? 0) + 1)
    picks.push({ title: titleOf(article), category: category.name })
  }

  if (picks.length < count) throw new Error(`Only found ${picks.length} usable categories; need ${count}`)
  return picks
}

/** A replacement article from the same category that isn't already in use. */
export function replacementFor(data: CuratedData, pick: Pick, inUse: Set<string>, random = Math.random): Pick | null {
  const category = data.categories.find((c) => c.name === pick.category)
  const pool = category ? shuffle(category.articles, random) : []
  const article = pool.find((a) => !inUse.has(normalizeTitle(titleOf(a))))
  return article ? { title: titleOf(article), category: pick.category } : null
}

/* ------------------------------------------------------------------ */
/* Reviewing stored games                                              */
/* ------------------------------------------------------------------ */

/**
 * Works out which squares a stored leaderboard entry found.
 *
 * New entries store `foundSquares` directly. Older ones only have "[Found] Title" tags in the
 * history, and those tags hold the *visited* title — which differs from the board title when
 * the board square is a redirect (board "Wizkid_(musician)", visited "Wizkid"). Pass a map of
 * board-title → canonical-title to match those too.
 */
export function foundSquaresForEntry(
  entry: { foundSquares?: number[]; history?: string[]; bingopediaGame?: string[]; bingoSquares?: string[] },
  canonicalByBoardTitle?: Map<string, string>,
): { found: number[]; unmatchedTags: string[] } {
  const board = (entry.bingopediaGame ?? entry.bingoSquares ?? []).slice(0, BOARD_SIZE)
  if (entry.foundSquares?.length) return { found: [...entry.foundSquares].sort((a, b) => a - b), unmatchedTags: [] }

  const tags = (entry.history ?? []).filter(isFoundTag).map(stripFound)
  // Very old entries marked the board itself.
  board.forEach((sq) => {
    if (isFoundTag(sq)) tags.push(stripFound(sq))
  })

  const found = new Set<number>()
  const unmatchedTags: string[] = []
  for (const tag of tags) {
    const key = normalizeTitle(tag)
    let idx = board.findIndex((sq) => normalizeTitle(sq) === key)
    if (idx < 0 && canonicalByBoardTitle) {
      idx = board.findIndex((sq) => normalizeTitle(canonicalByBoardTitle.get(normalizeTitle(sq))) === key)
    }
    if (idx >= 0) found.add(idx)
    else unmatchedTags.push(displayTitle(tag))
  }
  return { found: [...found].sort((a, b) => a - b), unmatchedTags }
}
