import { useEffect, useState } from 'react'
import { createGame, logEvent, shareUrl, type LeaderboardEntry } from '../lib/api'
import { useTheme } from '../lib/theme'
import { dealCard, loadCurated } from '../game/useGame'
import { Dialog } from '../ui/Dialog'
import { Icon } from '../ui/Icon'
import { Logo } from '../ui/Logo'
import { DemoBoard } from './DemoBoard'
import { GameReview } from './GameReview'
import { HowToPlay } from './HowToPlay'
import { Standings } from './Standings'
import './Home.css'

interface HomeProps {
  onPlay: () => void
  onPlayLink: (link: string) => void
  onPlayEntry: (entry: LeaderboardEntry) => void
  dealing: boolean
  notice: string | null
}

type ShareState = { state: 'making' } | { state: 'ready'; link: string } | { state: 'error'; message: string }

export function Home({ onPlay, onPlayLink, onPlayEntry, dealing, notice }: HomeProps) {
  const [theme, toggleTheme] = useTheme()
  const [showRules, setShowRules] = useState(false)
  const [review, setReview] = useState<LeaderboardEntry | null>(null)
  const [share, setShare] = useState<ShareState | null>(null)
  const [copied, setCopied] = useState(false)

  // Load the article list in the background so starting a game is quick.
  useEffect(() => {
    const id = window.setTimeout(() => void loadCurated().catch(() => {}), 300)
    return () => window.clearTimeout(id)
  }, [])

  async function makeShareGame() {
    setShare({ state: 'making' })
    setCopied(false)
    try {
      const { board, start } = await dealCard()
      const game = await createGame([...board.map((s) => s.title), start.replace(/ /g, '_')])
      logEvent('game_generated', { hashedId: game.link })
      setShare({ state: 'ready', link: game.link })
    } catch (err) {
      setShare({ state: 'error', message: err instanceof Error ? err.message : 'Unknown error' })
    }
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      /* clipboard blocked; the field is selectable */
    }
  }

  return (
    <div className="home">
      <header className="topbar">
        <Logo />
        <nav className="topbar__nav">
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => setShowRules(true)}>
            How to play
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Use light theme' : 'Use dark theme'}
            title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
          >
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={18} />
          </button>
        </nav>
      </header>

      {notice && (
        <p className="home__notice" role="alert">
          {notice}
        </p>
      )}

      <section className="hero">
        <div className="hero__copy">
          <h1>
            Click through Wikipedia to fill a <span className="hero__accent">bingo board</span>.
          </h1>
          <p>
            You start on a random article. Follow links to reach the 25 articles on your board, and complete a row, column,
            or diagonal to win. Your score is time × clicks, so lower is better.
          </p>
          <div className="hero__actions">
            <button type="button" className="btn btn--primary btn--lg" onClick={onPlay} disabled={dealing}>
              {dealing ? 'Starting…' : 'Play'}
            </button>
            <button type="button" className="btn btn--lg" onClick={makeShareGame}>
              Create shareable game
            </button>
          </div>
        </div>
        <DemoBoard className="hero__example" />
      </section>

      <Standings onSelect={setReview} />

      <footer className="footer">
        Article text from{' '}
        <a href="https://en.wikipedia.org" target="_blank" rel="noreferrer">
          Wikipedia
        </a>{' '}
        under{' '}
        <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">
          CC BY-SA 4.0
        </a>
        . Not affiliated with the Wikimedia Foundation.
      </footer>

      {showRules && <HowToPlay onClose={() => setShowRules(false)} />}
      {review && (
        <GameReview
          entry={review}
          onClose={() => setReview(null)}
          onPlayCard={(entry) => {
            setReview(null)
            onPlayEntry(entry)
          }}
        />
      )}
      {share && (
        <Dialog
          title={share.state === 'error' ? 'Couldn’t create game' : 'Shareable game'}
          onClose={() => setShare(null)}
          locked={share.state === 'making'}
          size="sm"
          footer={
            share.state === 'ready' && (
              <button type="button" className="btn btn--primary" onClick={() => onPlayLink(share.link)}>
                Play it
              </button>
            )
          }
        >
          {share.state === 'making' && <p>Creating game…</p>}
          {share.state === 'error' && <p className="error-text">{share.message}</p>}
          {share.state === 'ready' && (
            <div className="sharebox">
              <p>Anyone with this link gets the same board and starting article. Scores go on the Shared leaderboard.</p>
              <div className="sharebox__row">
                <input className="input" readOnly value={shareUrl(share.link)} onFocus={(e) => e.currentTarget.select()} aria-label="Link" />
                <button type="button" className="btn" onClick={() => copy(shareUrl(share.link))}>
                  <Icon name={copied ? 'check' : 'copy'} size={16} /> {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>
          )}
        </Dialog>
      )}
    </div>
  )
}
