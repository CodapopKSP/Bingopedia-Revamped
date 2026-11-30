import { useState } from 'react'
import { logEvent, shareUrl, submitScore } from '../lib/api'
import { formatNumber, formatTime, ordinal } from '../lib/format'
import { storedTitle, withFoundTag } from '../lib/titles'
import { Dialog } from '../ui/Dialog'
import { Icon } from '../ui/Icon'
import { elapsedSeconds, type Game } from './useGame'
import './WinDialog.css'

const NAME_KEY = 'wb-name'
const MAX_NAME = 30

function savedName(): string {
  try {
    return localStorage.getItem(NAME_KEY) ?? ''
  } catch {
    return ''
  }
}

interface WinDialogProps {
  game: Game
  onClose: () => void
  onNewCard: () => void
  onShare: () => Promise<string>
}

export function WinDialog({ game, onClose, onNewCard, onShare }: WinDialogProps) {
  const time = elapsedSeconds(game.timer)
  const clicks = game.clicks
  const score = time * clicks

  const [name, setName] = useState(savedName)
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle')
  const [error, setError] = useState<string | null>(null)
  const [rank, setRank] = useState<{ rank: number; total: number } | null>(null)
  const [copied, setCopied] = useState(false)

  const trimmed = name.trim()
  const nameError = trimmed.length > MAX_NAME ? `Maximum ${MAX_NAME} characters` : null

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!trimmed || nameError) return
    setState('sending')
    setError(null)
    const findPositions = new Set(Object.values(game.foundAt))
    try {
      const result = await submitScore({
        username: trimmed,
        time,
        clicks,
        score,
        history: game.history.map((t, i) => (findPositions.has(i) ? withFoundTag(storedTitle(t)) : storedTitle(t))),
        bingopediaGame: [...game.board.map((s) => s.title), storedTitle(game.start)],
        foundSquares: Object.keys(game.foundAt).map(Number),
        gameType: game.gameType,
        ...(game.link && { generatedGame: game.link }),
      })
      try {
        localStorage.setItem(NAME_KEY, trimmed)
      } catch {
        /* ignore */
      }
      logEvent('game_finished', { score, time, clicks, ...(game.link && { hashedId: game.link }) })
      if (result.rank && 'total' in result) setRank({ rank: result.rank, total: (result as { total: number }).total })
      setState('sent')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submission failed. Try again.')
      setState('idle')
    }
  }

  async function share() {
    try {
      const link = await onShare()
      const url = shareUrl(link)
      const text = `Wikibingo: bingo in ${clicks} clicks (${formatTime(time)}). Try the same board:`
      if (navigator.share && window.matchMedia('(pointer: coarse)').matches) {
        await navigator.share({ title: 'Wikibingo', text, url }).catch(() => {})
      } else {
        await navigator.clipboard.writeText(`${text} ${url}`)
        setCopied(true)
        setTimeout(() => setCopied(false), 2400)
      }
    } catch {
      setError('Couldn’t create a link.')
    }
  }

  return (
    <Dialog
      title={<span className="win__title">Bingo!</span>}
      onClose={onClose}
      locked={state === 'sending'}
      size="sm"
      className="win"
      footer={
        <>
          <button type="button" className="btn" onClick={onClose} disabled={state === 'sending'}>
            View board
          </button>
          <button type="button" className="btn btn--primary" onClick={onNewCard} disabled={state === 'sending'}>
            New game
          </button>
        </>
      }
    >
      <dl className="win__stats">
        <div>
          <dt className="label">Time</dt>
          <dd className="num">{formatTime(time)}</dd>
        </div>
        <div>
          <dt className="label">Clicks</dt>
          <dd className="num">{clicks}</dd>
        </div>
        <div className="win__score">
          <dt className="label">Score</dt>
          <dd className="num">{formatNumber(score)}</dd>
        </div>
      </dl>
      <p className="win__note">Score = seconds × clicks. Lower is better.</p>

      {state === 'sent' ? (
        <div className="win__posted" role="status">
          <Icon name="check" size={18} />
          <p>
            Submitted as <strong>{trimmed}</strong>.
            {rank && (
              <>
                {' '}
                You’re <strong>{ordinal(rank.rank)}</strong> of {rank.total} on the {game.gameType === 'repeat' ? 'Shared' : 'Random'} leaderboard.
              </>
            )}
          </p>
        </div>
      ) : (
        <form className="win__form" onSubmit={submit}>
          <label className="field">
            <span className="label">Name</span>
            <div className="win__row">
              <input
                className="input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={MAX_NAME + 10}
                autoComplete="nickname"
                placeholder="Your name"
                disabled={state === 'sending'}
                // Focus the name field on desktop; on phones it would cover the result with a keyboard.
                data-autofocus={window.matchMedia('(pointer: fine)').matches || undefined}
              />
              <button type="submit" className="btn btn--primary" disabled={!trimmed || Boolean(nameError) || state === 'sending'}>
                {state === 'sending' ? 'Submitting…' : 'Submit score'}
              </button>
            </div>
          </label>
          {(nameError || error) && <p className="error-text">{nameError ?? error}</p>}
        </form>
      )}

      <button type="button" className="win__share text-link" onClick={share}>
        {copied ? 'Link copied' : 'Copy a link to this board'}
      </button>
    </Dialog>
  )
}
