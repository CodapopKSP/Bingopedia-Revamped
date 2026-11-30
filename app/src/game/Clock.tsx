import { useEffect, useState } from 'react'
import { formatTime } from '../lib/format'
import { elapsedMs, type Timer } from './useGame'

/** Self-ticking clock: only this text node re-renders while time passes. */
export function Clock({ timer }: { timer: Timer }) {
  const [, tick] = useState(0)
  useEffect(() => {
    if (timer.since === null) return
    const id = window.setInterval(() => tick((n) => n + 1), 250)
    return () => window.clearInterval(id)
  }, [timer.since])

  return <span className={`num ${timer.since === null ? 'is-paused' : ''}`}>{formatTime(elapsedMs(timer) / 1000)}</span>
}
