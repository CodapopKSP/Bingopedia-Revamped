import { useCallback, useEffect, useRef, useState } from 'react'
import { Analytics } from '@vercel/analytics/react'
import type { LeaderboardEntry } from '../lib/api'
import { ApiError } from '../lib/api'
import { displayTitle, normalizeTitle } from '../lib/titles'
import { resolveTitles } from '../lib/wiki'
import { BOARD_SIZE } from '../game/board'
import { GameScreen } from '../game/GameScreen'
import { dealCard, loadCard, useGame } from '../game/useGame'
import { Home } from '../home/Home'
import './App.css'

const LINK_PATH = /^\/([A-Za-z0-9_-]{16})\/?$/

export function App() {
  const [game, controls] = useGame()
  const [dealing, setDealing] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const inGame = game !== null

  const goHome = useCallback(
    (replace = false) => {
      controls.quit()
      if (window.location.pathname !== '/') window.history[replace ? 'replaceState' : 'pushState'](null, '', '/')
    },
    [controls],
  )

  const playRandom = useCallback(async () => {
    setNotice(null)
    setDealing('random')
    try {
      const card = await dealCard()
      controls.begin({ ...card, gameType: 'random' })
      if (window.location.pathname !== '/') window.history.pushState(null, '', '/')
    } catch (err) {
      setNotice(`Couldn’t start a game: ${err instanceof Error ? err.message : 'unknown error'}`)
      controls.quit()
    } finally {
      setDealing(null)
    }
  }, [controls])

  const playLink = useCallback(
    async (link: string, push = true) => {
      setNotice(null)
      setDealing(link)
      try {
        const card = await loadCard(link)
        controls.begin({ ...card, gameType: 'repeat' })
        if (push && window.location.pathname !== `/${link}`) window.history.pushState(null, '', `/${link}`)
      } catch (err) {
        const missing = err instanceof ApiError && (err.status === 404 || err.status === 400)
        setNotice(missing ? 'Game not found. Check the link.' : `Couldn’t load that game: ${err instanceof Error ? err.message : 'unknown error'}`)
        goHome(true)
      } finally {
        setDealing(null)
      }
    },
    [controls, goHome],
  )

  // Entries from before cards were stored separately: rebuild from the saved board.
  const playEntry = useCallback(
    async (entry: LeaderboardEntry) => {
      if (entry.generatedGame) return playLink(entry.generatedGame)
      const titles = entry.bingopediaGame ?? []
      if (titles.length <= BOARD_SIZE) return
      const resolved = await resolveTitles(titles)
      const squares = titles.map((t) => ({ title: t, canonical: resolved.get(normalizeTitle(t))?.title ?? displayTitle(t) }))
      controls.begin({ board: squares.slice(0, BOARD_SIZE), start: squares[BOARD_SIZE].canonical, gameType: 'repeat' })
    },
    [controls, playLink],
  )

  // Deep link: /{16-char link} opens a shared card.
  const booted = useRef(false)
  useEffect(() => {
    if (booted.current) return
    booted.current = true
    const match = window.location.pathname.match(LINK_PATH)
    if (match) void playLink(match[1], false)
    else if (window.location.pathname !== '/') window.history.replaceState(null, '', '/')
  }, [playLink])

  // Browser back during a game returns home (GameScreen's beforeunload covers reloads).
  useEffect(() => {
    if (!inGame) return
    window.history.pushState({ wbGame: true }, '')
    const onPop = () => {
      const g = game
      if (g && g.status === 'playing' && g.clicks > 0 && !window.confirm('Leave this game? Your progress will be lost.')) {
        window.history.pushState({ wbGame: true }, '')
        return
      }
      controls.quit()
      if (window.location.pathname !== '/') window.history.replaceState(null, '', '/')
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
    // Only re-arm when a game starts/ends, not on every move.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inGame, game?.id])

  useEffect(() => {
    document.title = game?.article ? `${game.article.title} · Wikibingo` : 'Wikibingo'
  }, [game?.article])

  return (
    <>
      {game ? (
        <GameScreen
          key={game.id}
          game={game}
          controls={controls}
          onLeave={() => goHome()}
          onNewCard={() => {
            controls.quit()
            void playRandom()
          }}
        />
      ) : dealing && dealing !== 'random' ? (
        <div className="boot" role="status">
          <p className="label">Loading game…</p>
        </div>
      ) : (
        <Home onPlay={playRandom} onPlayLink={(l) => void playLink(l)} onPlayEntry={(e) => void playEntry(e)} dealing={Boolean(dealing)} notice={notice} />
      )}
      <Analytics />
    </>
  )
}
