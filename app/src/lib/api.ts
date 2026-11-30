export type GameType = 'random' | 'repeat'

export interface LeaderboardEntry {
  _id: string
  username: string
  score: number
  time: number
  clicks: number
  bingopediaGame?: string[]
  history?: string[]
  foundSquares?: number[]
  createdAt: string
  gameType?: GameType
  generatedGame?: string
  /** @deprecated legacy entries */
  bingoSquares?: string[]
}

export interface LeaderboardPage {
  users: LeaderboardEntry[]
  pagination: { page: number; limit: number; totalCount: number; totalPages: number }
}

export interface StoredGame {
  link: string
  /** 25 board titles + starting article. */
  bingopediaGame: string[]
  timesPlayed?: number
}

export class ApiError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(path, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...init?.headers },
    })
  } catch {
    throw new ApiError(0, "Couldn't reach the server. Check your connection and try again.")
  }
  if (!res.ok) {
    let message = `Request failed (${res.status})`
    try {
      const body = (await res.json()) as { error?: { message?: string } }
      if (body.error?.message) message = body.error.message
    } catch {
      /* non-JSON error body */
    }
    throw new ApiError(res.status, message)
  }
  return (await res.json()) as T
}

export type Period = 'today' | 'week' | 'month' | 'all'

function periodStart(period: Period): string | undefined {
  if (period === 'all') return undefined
  const d = new Date()
  if (period === 'today') d.setHours(0, 0, 0, 0)
  if (period === 'week') d.setDate(d.getDate() - 7)
  if (period === 'month') d.setDate(d.getDate() - 30)
  return d.toISOString()
}

export function fetchLeaderboard(opts: { page: number; limit: number; period: Period; gameType: GameType }) {
  const params = new URLSearchParams({
    page: String(opts.page),
    limit: String(opts.limit),
    sortBy: 'score',
    sortOrder: 'asc',
    gameType: opts.gameType,
  })
  const from = periodStart(opts.period)
  if (from) params.set('dateFrom', from)
  return request<LeaderboardPage>(`/api/leaderboard?${params}`)
}

export interface ScoreSubmission {
  username: string
  time: number
  clicks: number
  score: number
  history: string[]
  bingopediaGame: string[]
  foundSquares: number[]
  generatedGame?: string
  gameType: GameType
}

export function submitScore(payload: ScoreSubmission) {
  return request<LeaderboardEntry & { rank?: number }>('/api/leaderboard', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function fetchGame(link: string) {
  return request<StoredGame>(`/api/games?link=${encodeURIComponent(link)}`)
}

export function createGame(bingopediaGame: string[]) {
  return request<StoredGame>('/api/games', { method: 'POST', body: JSON.stringify({ bingopediaGame }) })
}

export function logEvent(event: 'game_started' | 'game_generated' | 'game_finished', data: Record<string, unknown> = {}) {
  // Analytics must never interfere with play.
  try {
    const body = JSON.stringify({ event, ...data })
    if (navigator.sendBeacon?.('/api/logging', new Blob([body], { type: 'application/json' }))) return
    void fetch('/api/logging', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => {})
  } catch {
    /* ignore */
  }
}

export function shareUrl(link: string): string {
  return `${window.location.origin}/${link}`
}
