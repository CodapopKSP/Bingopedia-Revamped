import { useCallback, useRef, useState } from 'react'
import { createGame, fetchGame, logEvent, type GameType } from '../lib/api'
import { normalizeTitle, sameTitle, storedTitle } from '../lib/titles'
import { fetchArticle, prefetchArticle, resolveTitles, type Article } from '../lib/wiki'
import {
  BOARD_SIZE,
  completedLines,
  matchSquares,
  pickArticles,
  replacementFor,
  type CuratedData,
  type Pick,
  type Square,
} from './board'

export interface Timer {
  /** Milliseconds banked from previous running stretches. */
  banked: number
  /** performance.now() when the clock last started, or null while paused. */
  since: number | null
}

export interface Game {
  /** Increments per game so late async results from an old game are ignored. */
  id: number
  status: 'starting' | 'playing' | 'won'
  board: Square[]
  start: string
  link: string | null
  gameType: GameType
  /** Canonical titles of visited articles; [0] is the starting article. */
  history: string[]
  /** square index → index in `history` where it was found */
  foundAt: Record<number, number>
  clicks: number
  article: Article | null
  /** Title currently being loaded, if any. */
  pending: string | null
  error: { title: string; message: string; fatal: boolean } | null
  timer: Timer
  /** Most recent find, for toasts/animations. */
  lastFind: { squares: number[]; title: string; at: number } | null
  winningLines: (readonly number[])[]
}

export function elapsedMs(timer: Timer, now = performance.now()): number {
  return timer.banked + (timer.since === null ? 0 : now - timer.since)
}

export function elapsedSeconds(timer: Timer): number {
  return Math.floor(elapsedMs(timer) / 1000)
}

const pause = (t: Timer): Timer => (t.since === null ? t : { banked: elapsedMs(t), since: null })
const resume = (t: Timer): Timer => (t.since === null ? { ...t, since: performance.now() } : t)

/* ------------------------------------------------------------------ */

let curatedPromise: Promise<CuratedData> | null = null

export function loadCurated(): Promise<CuratedData> {
  curatedPromise ??= fetch('/curatedArticles.json').then((r) => {
    if (!r.ok) throw new Error('Could not load the article list')
    return r.json() as Promise<CuratedData>
  })
  curatedPromise.catch(() => (curatedPromise = null))
  return curatedPromise
}

/**
 * Deals a fresh card: 25 squares + a starting article, all verified to exist on Wikipedia,
 * with redirects resolved and no two squares pointing at the same page.
 */
export async function dealCard(): Promise<{ board: Square[]; start: string }> {
  const data = await loadCurated()
  let picks: Pick[] = pickArticles(data)
  // Start downloading the first article while titles are verified; it's almost never replaced.
  prefetchArticle(picks[0].title)

  for (let round = 0; round < 4; round++) {
    const resolved = await resolveTitles(picks.map((p) => p.title))
    const inUse = new Set(picks.map((p) => normalizeTitle(p.title)))
    const seenCanonical = new Set<string>()
    let replaced = false

    picks = picks.map((p) => {
      const r = resolved.get(normalizeTitle(p.title))
      const canonicalKey = normalizeTitle(r?.title ?? p.title)
      if (r?.missing || seenCanonical.has(canonicalKey)) {
        const rep = replacementFor(data, p, inUse)
        if (rep) {
          inUse.add(normalizeTitle(rep.title))
          replaced = true
          return rep
        }
      }
      seenCanonical.add(canonicalKey)
      return p
    })

    if (!replaced || round === 3) {
      const squares = picks.map((p) => {
        const canonical = resolved.get(normalizeTitle(p.title))?.title ?? p.title
        return { title: storedTitle(canonical), canonical }
      })
      const [start, ...board] = squares
      return { board: board.slice(0, BOARD_SIZE), start: start.canonical }
    }
  }
  throw new Error('unreachable')
}

/** Loads a stored card from a share link. Titles are kept exactly as stored. */
export async function loadCard(link: string): Promise<{ board: Square[]; start: string; link: string }> {
  const game = await fetchGame(link)
  const titles = game.bingopediaGame
  const resolved = await resolveTitles(titles)
  const squares = titles.map((title) => ({ title, canonical: resolved.get(normalizeTitle(title))?.title ?? title }))
  return { board: squares.slice(0, BOARD_SIZE), start: squares[BOARD_SIZE].canonical, link: game.link }
}

/* ------------------------------------------------------------------ */

export interface GameControls {
  begin: (card: { board: Square[]; start: string; link?: string | null; gameType: GameType }) => void
  navigate: (title: string) => void
  retry: () => void
  dismissError: () => void
  share: () => Promise<string>
  quit: () => void
}

export function useGame(): [Game | null, GameControls] {
  const [game, setGame] = useState<Game | null>(null)
  const ref = useRef<Game | null>(null)
  const nextId = useRef(1)

  const update = useCallback((id: number, fn: (g: Game) => Game) => {
    const g = ref.current
    if (!g || g.id !== id) return // stale result from an earlier game
    ref.current = fn(g)
    setGame(ref.current)
  }, [])

  const load = useCallback(
    (id: number, title: string) => {
      fetchArticle(title).then(
        (article) =>
          update(id, (g) => {
            const first = g.status === 'starting'
            const current = g.history[g.history.length - 1]
            // A link that redirects back to the page you're on isn't a move.
            if (!first && sameTitle(article.title, current)) {
              return { ...g, pending: null, timer: resume(g.timer) }
            }

            const history = [...g.history, article.title]
            const hits = matchSquares(g.board, [title, article.title], Object.keys(g.foundAt).map(Number))
            const foundAt = { ...g.foundAt }
            hits.forEach((i) => (foundAt[i] = history.length - 1))
            const winningLines = completedLines(Object.keys(foundAt).map(Number))
            const won = winningLines.length > 0

            return {
              ...g,
              status: won ? 'won' : 'playing',
              history,
              clicks: first ? 0 : g.clicks + 1,
              foundAt,
              winningLines,
              article,
              pending: null,
              error: null,
              timer: won ? pause(g.timer) : resume(g.timer),
              lastFind: hits.length ? { squares: hits, title: article.title, at: Date.now() } : g.lastFind,
            }
          }),
        (err: unknown) =>
          update(id, (g) => ({
            ...g,
            pending: null,
            // Failed loads don't cost anything: the clock resumes on the article you were reading.
            timer: g.status === 'starting' ? g.timer : resume(g.timer),
            error: {
              title,
              message: err instanceof Error ? err.message : 'Unknown error',
              fatal: g.status === 'starting',
            },
          })),
      )
    },
    [update],
  )

  const begin: GameControls['begin'] = useCallback(
    ({ board, start, link = null, gameType }) => {
      const id = nextId.current++
      ref.current = {
        id,
        status: 'starting',
        board,
        start,
        link,
        gameType,
        history: [],
        foundAt: {},
        clicks: 0,
        article: null,
        pending: start,
        error: null,
        timer: { banked: 0, since: null },
        lastFind: null,
        winningLines: [],
      }
      setGame(ref.current)
      load(id, start)
      logEvent('game_started', link ? { hashedId: link } : {})
    },
    [load],
  )

  const navigate = useCallback(
    (title: string) => {
      const g = ref.current
      if (!g || g.status !== 'playing' || g.pending) return
      if (sameTitle(title, g.history[g.history.length - 1])) return
      update(g.id, (s) => ({ ...s, pending: title, error: null, timer: pause(s.timer) }))
      load(g.id, title)
    },
    [load, update],
  )

  const retry = useCallback(() => {
    const g = ref.current
    if (!g?.error || g.pending) return
    const title = g.error.title
    update(g.id, (s) => ({ ...s, pending: title, error: null, timer: pause(s.timer) }))
    load(g.id, title)
  }, [load, update])

  const dismissError = useCallback(() => {
    const g = ref.current
    if (g) update(g.id, (s) => ({ ...s, error: null }))
  }, [update])

  const share = useCallback(async () => {
    const g = ref.current
    if (!g) throw new Error('No game in progress')
    if (g.link) return g.link
    const stored = await createGame([...g.board.map((s) => s.title), storedTitle(g.start)])
    logEvent('game_generated', { hashedId: stored.link })
    update(g.id, (s) => ({ ...s, link: stored.link }))
    return stored.link
  }, [update])

  const quit = useCallback(() => {
    ref.current = null
    setGame(null)
  }, [])

  return [game, { begin, navigate, retry, dismissError, share, quit }]
}

export { prefetchArticle }
