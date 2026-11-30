import { useEffect, useState } from 'react'
import { fetchLeaderboard, type GameType, type LeaderboardEntry, type LeaderboardPage, type Period } from '../lib/api'
import { formatDate, formatNumber, formatTime } from '../lib/format'
import './Standings.css'

const PERIODS: { value: Period; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
  { value: 'all', label: 'All time' },
]

const PAGE_SIZE = 10

interface StandingsProps {
  onSelect: (entry: LeaderboardEntry) => void
}

export function Standings({ onSelect }: StandingsProps) {
  const [period, setPeriod] = useState<Period>('all')
  const [gameType, setGameType] = useState<GameType>('random')
  const [page, setPage] = useState(1)
  const [attempt, setAttempt] = useState(0)
  // Each response remembers which request it answers; anything else means we're loading.
  const [result, setResult] = useState<{ key: string; data?: LeaderboardPage; error?: string } | null>(null)
  const [data, setData] = useState<LeaderboardPage | null>(null)
  const key = `${page}|${period}|${gameType}|${attempt}`
  const loading = result?.key !== key
  const error = loading ? null : (result?.error ?? null)

  useEffect(() => {
    let alive = true
    fetchLeaderboard({ page, limit: PAGE_SIZE, period, gameType }).then(
      (res) => {
        if (!alive) return
        setResult({ key, data: res })
        setData(res)
      },
      (err: Error) => alive && setResult({ key, error: err.message }),
    )
    return () => {
      alive = false
    }
  }, [key, page, period, gameType])

  const changeFilter = (fn: () => void) => {
    fn()
    setPage(1)
  }

  const totalPages = data?.pagination.totalPages ?? 1
  const offset = (page - 1) * PAGE_SIZE

  return (
    <section className="standings" aria-labelledby="standings-title">
      <header className="standings__head">
        <h2 id="standings-title">Leaderboard</h2>
        <div className="standings__filters">
          <div className="seg" role="group" aria-label="Time period">
            {PERIODS.map((p) => (
              <button key={p.value} type="button" aria-pressed={period === p.value} onClick={() => changeFilter(() => setPeriod(p.value))}>
                {p.label}
              </button>
            ))}
          </div>
          <div className="seg" role="group" aria-label="Game type">
            <button type="button" aria-pressed={gameType === 'random'} onClick={() => changeFilter(() => setGameType('random'))}>
              Random
            </button>
            <button type="button" aria-pressed={gameType === 'repeat'} onClick={() => changeFilter(() => setGameType('repeat'))}>
              Shared
            </button>
          </div>
        </div>
      </header>

      <p className="standings__sub">Click a row to see the board and the path taken.</p>

      <div className={`standings__table ${loading && data ? 'is-loading' : ''}`}>
        {error ? (
          <div className="standings__state">
            <p>Couldn’t load the leaderboard: {error}</p>
            <button type="button" className="btn btn--sm" onClick={() => setAttempt((n) => n + 1)}>
              Try again
            </button>
          </div>
        ) : !data ? (
          <div className="standings__state">
            {Array.from({ length: 6 }, (_, i) => (
              <span key={i} className="standings__ghost" />
            ))}
          </div>
        ) : data.users.length === 0 ? (
          <div className="standings__state">
            <p>{period === 'all' ? 'No scores yet.' : 'No scores in this period.'}</p>
          </div>
        ) : (
          <table>
            <thead>
              <tr>
                <th scope="col" className="c-rank">
                  #
                </th>
                <th scope="col">Player</th>
                <th scope="col" className="c-num">
                  Score
                </th>
                <th scope="col" className="c-num c-wide">
                  Time
                </th>
                <th scope="col" className="c-num c-wide">
                  Clicks
                </th>
                <th scope="col" className="c-num c-wide">
                  Date
                </th>
              </tr>
            </thead>
            <tbody>
              {data.users.map((entry, i) => {
                const rank = offset + i + 1
                return (
                  <tr key={entry._id} onClick={() => onSelect(entry)} className={rank <= 3 ? `is-top is-top-${rank}` : ''}>
                    <td className="c-rank num">{rank <= 3 ? <span className={`medal medal--${rank}`}>{rank}</span> : rank}</td>
                    <td className="c-player">
                      <button type="button" onClick={(e) => (e.stopPropagation(), onSelect(entry))}>
                        {entry.username}
                      </button>
                      <span className="c-narrow num">
                        {formatTime(entry.time)}, {entry.clicks} clicks
                      </span>
                    </td>
                    <td className="c-num num c-score">{formatNumber(entry.score)}</td>
                    <td className="c-num num c-wide">{formatTime(entry.time)}</td>
                    <td className="c-num num c-wide">{entry.clicks}</td>
                    <td className="c-num num c-wide c-date">{formatDate(entry.createdAt)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>

      {data && totalPages > 1 && (
        <nav className="standings__pager" aria-label="Pages">
          <button type="button" className="btn btn--sm btn--ghost" disabled={page <= 1 || loading} onClick={() => setPage(page - 1)}>
            Previous
          </button>
          <span className="label">
            Page {page} of {totalPages}
          </span>
          <button type="button" className="btn btn--sm btn--ghost" disabled={page >= totalPages || loading} onClick={() => setPage(page + 1)}>
            Next
          </button>
        </nav>
      )}
    </section>
  )
}
