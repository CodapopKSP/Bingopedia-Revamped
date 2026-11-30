import { useEffect, useMemo, useState } from 'react'
import type { LeaderboardEntry } from '../lib/api'
import { formatDate, formatNumber, formatTime } from '../lib/format'
import { displayTitle, isFoundTag, normalizeTitle } from '../lib/titles'
import { resolveTitles } from '../lib/wiki'
import { BingoCard } from '../game/BingoCard'
import { BOARD_SIZE, completedLines, foundSquaresForEntry } from '../game/board'
import { Trail } from '../game/Trail'
import { SquarePeek } from '../game/SquarePeek'
import { Dialog } from '../ui/Dialog'
import './GameReview.css'

interface GameReviewProps {
  entry: LeaderboardEntry
  onClose: () => void
  onPlayCard: (entry: LeaderboardEntry) => void
}

export function GameReview({ entry, onClose, onPlayCard }: GameReviewProps) {
  const board = useMemo(() => (entry.bingopediaGame ?? entry.bingoSquares ?? []).slice(0, BOARD_SIZE), [entry])
  const [canonical, setCanonical] = useState<Map<string, string> | null>(null)
  const [peek, setPeek] = useState<number | null>(null)
  const [tab, setTab] = useState<'card' | 'trail'>('card')

  const initial = useMemo(() => foundSquaresForEntry(entry), [entry])
  const needsResolution = initial.unmatchedTags.length > 0

  // Older entries recorded the visited title, which differs from the square when the square is a
  // redirect. Resolve the board's redirects so those squares still show as found.
  useEffect(() => {
    if (!needsResolution) return
    let alive = true
    resolveTitles(board).then((resolved) => {
      if (!alive) return
      setCanonical(new Map(board.map((t) => [normalizeTitle(t), resolved.get(normalizeTitle(t))?.title ?? t])))
    })
    return () => {
      alive = false
    }
  }, [board, needsResolution])

  const { found } = useMemo(() => (canonical ? foundSquaresForEntry(entry, canonical) : initial), [entry, canonical, initial])
  const foundSet = useMemo(() => new Set(found), [found])
  const lines = useMemo(() => completedLines(found), [found])
  const history = useMemo(() => entry.history ?? [], [entry])
  const finds = useMemo(() => new Set(history.flatMap((t, i) => (isFoundTag(t) ? [i] : []))), [history])
  const labels = board.map(displayTitle)
  const canReplay = Boolean(entry.generatedGame) || (entry.bingopediaGame?.length ?? 0) > BOARD_SIZE

  return (
    <Dialog
      kicker={`${formatDate(entry.createdAt)} · ${entry.gameType === 'repeat' ? 'Shared game' : 'Random game'}`}
      title={entry.username}
      onClose={onClose}
      size="lg"
      footer={
        canReplay && (
          <button type="button" className="btn btn--primary" onClick={() => onPlayCard(entry)}>
            Play this board
          </button>
        )
      }
    >
      <dl className="review__stats">
        <div>
          <dt className="label">Score</dt>
          <dd className="num">{formatNumber(entry.score)}</dd>
        </div>
        <div>
          <dt className="label">Time</dt>
          <dd className="num">{formatTime(entry.time)}</dd>
        </div>
        <div>
          <dt className="label">Clicks</dt>
          <dd className="num">{entry.clicks}</dd>
        </div>
      </dl>

      <div className="review__tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'card'} onClick={() => setTab('card')}>
          Board
        </button>
        <button type="button" role="tab" aria-selected={tab === 'trail'} onClick={() => setTab('trail')}>
          History <span className="num">{Math.max(history.length - 1, 0)}</span>
        </button>
      </div>

      <div className="review__body" data-tab={tab}>
        <div className="review__card">
          {board.length === BOARD_SIZE ? (
            <BingoCard
              labels={labels}
              found={foundSet}
              winningLines={lines}
              onSquareClick={setPeek}
              caption="Board"
              tally={`${found.length} found`}
            />
          ) : (
            <p className="review__empty">No board was saved for this entry.</p>
          )}
        </div>
        <div className="review__trail">
          {history.length ? <Trail history={history} finds={finds} /> : <p className="review__empty">No history was saved for this entry.</p>}
        </div>
      </div>

      {peek !== null && (
        <SquarePeek title={board[peek]} status={foundSet.has(peek) ? 'found' : 'review'} onClose={() => setPeek(null)} />
      )}
    </Dialog>
  )
}
