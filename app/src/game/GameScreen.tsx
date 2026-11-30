import { useEffect, useMemo, useState } from 'react'
import { ArticleView } from '../article/ArticleView'
import { formatTime } from '../lib/format'
import { displayTitle } from '../lib/titles'
import { useMediaQuery } from '../lib/useMediaQuery'
import { Dialog } from '../ui/Dialog'
import { Icon } from '../ui/Icon'
import { Logo } from '../ui/Logo'
import { Confetti } from '../ui/Confetti'
import { BingoCard } from './BingoCard'
import { BOARD_SIZE, squaresToBingo } from './board'
import { Clock } from './Clock'
import { SquarePeek } from './SquarePeek'
import { Trail } from './Trail'
import { elapsedSeconds, type Game, type GameControls } from './useGame'
import { WinDialog } from './WinDialog'
import './GameScreen.css'

interface GameScreenProps {
  game: Game
  controls: GameControls
  onNewCard: () => void
  onLeave: () => void
}

export function GameScreen({ game, controls, onNewCard, onLeave }: GameScreenProps) {
  const wide = useMediaQuery('(min-width: 960px)')
  const [peek, setPeek] = useState<number | null>(null)
  const [winOpen, setWinOpen] = useState(false)
  const [confirm, setConfirm] = useState<null | 'leave' | 'new'>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [toast, setToast] = useState<{ text: string; key: number } | null>(null)
  const [celebrating, setCelebrating] = useState(false)

  const found = useMemo(() => new Set(Object.keys(game.foundAt).map(Number)), [game.foundAt])
  const finds = useMemo(() => new Set(Object.values(game.foundAt)), [game.foundAt])
  const labels = useMemo(() => game.board.map((s) => displayTitle(s.canonical)), [game.board])
  const won = game.status === 'won'
  const inProgress = game.status === 'playing' && game.clicks > 0
  const toGo = squaresToBingo(found)

  // Fresh finds stamp onto the card and announce themselves.
  const [fresh, setFresh] = useState<ReadonlySet<number>>(new Set())
  useEffect(() => {
    const f = game.lastFind
    if (!f || Date.now() - f.at > 2000) return
    setFresh(new Set(f.squares))
    const total = Object.keys(game.foundAt).length
    setToast({ text: `${displayTitle(f.title)} (${total}/${BOARD_SIZE})`, key: f.at })
    const t = window.setTimeout(() => setToast(null), 2800)
    const t2 = window.setTimeout(() => setFresh(new Set()), 1600)
    return () => {
      window.clearTimeout(t)
      window.clearTimeout(t2)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game.lastFind])

  // Let the pen stroke land before the result dialog appears.
  useEffect(() => {
    if (!won) return
    setSheetOpen(false)
    setCelebrating(true)
    const t = window.setTimeout(() => setWinOpen(true), 1100)
    return () => window.clearTimeout(t)
  }, [won])

  // Guard against accidental refresh/close mid-game.
  useEffect(() => {
    if (!inProgress) return
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [inProgress])

  const request = (what: 'leave' | 'new') => {
    if (inProgress) setConfirm(what)
    else if (what === 'leave') onLeave()
    else onNewCard()
  }

  const revisit = (title: string) => {
    setSheetOpen(false)
    controls.navigate(title)
  }

  const card = (
    <BingoCard
      labels={labels}
      found={found}
      fresh={fresh}
      winningLines={game.winningLines}
      onSquareClick={setPeek}
    />
  )

  const trail = (
    <Trail history={game.history} finds={finds} live onRevisit={won ? undefined : revisit} disabled={Boolean(game.pending)} />
  )

  const stats = (
    <dl className="stats">
      <div>
        <dt className="label">Time</dt>
        <dd>{won ? <span className="num">{formatTime(elapsedSeconds(game.timer))}</span> : <Clock timer={game.timer} />}</dd>
      </div>
      <div>
        <dt className="label">Clicks</dt>
        <dd className="num">{game.clicks}</dd>
      </div>
      <div>
        <dt className="label">Found</dt>
        <dd className="num">
          {found.size}
          <small>/{BOARD_SIZE}</small>
        </dd>
      </div>
    </dl>
  )

  const article = (
    <ArticleView
      article={game.article}
      pending={game.pending}
      error={game.error}
      interactive={!won}
      visited={game.history}
      onNavigate={controls.navigate}
      onRetry={controls.retry}
      onDismissError={controls.dismissError}
      toolbarStart={
        wide ? null : (
          <div className="play__mini">
            <button type="button" className="icon-btn" onClick={() => request('leave')} aria-label="Leave game">
              <Icon name="back" />
            </button>
            {stats}
          </div>
        )
      }
    />
  )

  return (
    <div className={`play ${won ? 'play--won' : ''}`}>
      {wide ? (
        <>
          <aside className="play__side">
            <div className="play__top">
              <button type="button" className="btn btn--ghost btn--sm play__leave" onClick={() => request('leave')}>
                <Icon name="back" size={16} /> <Logo size="sm" />
              </button>
              <button type="button" className="btn btn--sm" onClick={() => request('new')}>
                New game
              </button>
            </div>
            {stats}
            {!won && <LineMeter best={5 - toGo} />}
            {won && <WonBanner game={game} onResults={() => setWinOpen(true)} />}
            {card}
            <div className="play__trail">
              <h2 className="label play__trail-head">
                History <span>Going back to an article counts as a click.</span>
              </h2>
              {trail}
            </div>
          </aside>
          <main className="play__main">{article}</main>
        </>
      ) : (
        <>
          <main className="play__main">{article}</main>
          <button
            type="button"
            className={`fab ${fresh.size ? 'fab--pulse' : ''}`}
            key={game.lastFind?.at ?? 0}
            onClick={() => setSheetOpen(true)}
            aria-label={`Show board: ${found.size} of ${BOARD_SIZE} found`}
          >
            <MiniCard found={found} />
            <span className="num">
              {found.size}/{BOARD_SIZE}
            </span>
          </button>
          {won && !winOpen && (
            <div className="play__mobile-won">
              <WonBanner game={game} onResults={() => setWinOpen(true)} />
            </div>
          )}
          {sheetOpen && (
            <Dialog
              title={won ? 'Bingo' : 'Board'}
              onClose={() => setSheetOpen(false)}
              className="sheet"
            >
              {!won && <LineMeter best={5 - toGo} />}
              {card}
              <h2 className="play__trail-head">
                History <span>Going back to an article counts as a click.</span>
              </h2>
              {trail}
            </Dialog>
          )}
        </>
      )}

      {celebrating && <Confetti onDone={() => setCelebrating(false)} />}

      {toast && (
        <div className="toast" key={toast.key} role="status">
          <span className="toast__daub" aria-hidden="true" />
          <span className="label">Found</span>
          <span className="toast__text">{toast.text}</span>
        </div>
      )}

      {peek !== null && (
        <SquarePeek
          title={game.board[peek].canonical}
          status={found.has(peek) ? 'found' : 'open'}
          foundOnMove={game.foundAt[peek]}
          onClose={() => setPeek(null)}
        />
      )}

      {winOpen && <WinDialog game={game} onClose={() => setWinOpen(false)} onNewCard={onNewCard} onShare={controls.share} />}

      {confirm && (
        <Dialog
          title={confirm === 'new' ? 'Start a new game?' : 'Leave this game?'}
          onClose={() => setConfirm(null)}
          size="sm"
          footer={
            <>
              <button type="button" className="btn" onClick={() => setConfirm(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => {
                  setConfirm(null)
                  if (confirm === 'new') onNewCard()
                  else onLeave()
                }}
              >
                {confirm === 'new' ? 'New game' : 'Leave'}
              </button>
            </>
          }
        >
          <p>Your progress in this game will be lost.</p>
        </Dialog>
      )}
    </div>
  )
}

function WonBanner({ game, onResults }: { game: Game; onResults: () => void }) {
  return (
    <div className="won-banner">
      <p>
        <strong>Bingo</strong> in {game.clicks} clicks, {formatTime(elapsedSeconds(game.timer))}.
      </p>
      <button type="button" className="btn btn--sm btn--primary" onClick={onResults}>
        Results
      </button>
    </div>
  )
}

/** How close the best row, column or diagonal is to complete. */
function LineMeter({ best }: { best: number }) {
  return (
    <div className="line-meter" aria-label={`Closest line: ${best} of 5`}>
      <span className="label">Closest line</span>
      <span className="line-meter__pips" aria-hidden="true">
        {Array.from({ length: 5 }, (_, i) => (
          <span key={i} className={i < best ? 'is-on' : ''} />
        ))}
      </span>
      <span className="line-meter__text num">
        {best === 4 ? 'one away' : `${best} of 5`}
      </span>
    </div>
  )
}

function MiniCard({ found }: { found: ReadonlySet<number> }) {
  return (
    <svg className="minicard" viewBox="0 0 25 25" aria-hidden="true">
      {Array.from({ length: BOARD_SIZE }, (_, i) => (
        <rect
          key={i}
          x={(i % 5) * 5 + 0.6}
          y={Math.floor(i / 5) * 5 + 0.6}
          width={3.8}
          height={3.8}
          rx={found.has(i) ? 1.9 : 0.4}
          className={found.has(i) ? 'is-found' : ''}
        />
      ))}
    </svg>
  )
}
