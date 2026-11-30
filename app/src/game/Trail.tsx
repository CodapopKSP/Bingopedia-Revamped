import { useEffect, useRef } from 'react'
import { displayTitle } from '../lib/titles'
import './Trail.css'

interface TrailProps {
  history: string[]
  /** Indices into `history` where a square was found. */
  finds: ReadonlySet<number>
  /** When set, earlier steps can be revisited (costs a click). */
  onRevisit?: (title: string) => void
  disabled?: boolean
  /** Highlight the last step as "you are here". */
  live?: boolean
}

export function Trail({ history, finds, onRevisit, disabled, live }: TrailProps) {
  const listRef = useRef<HTMLOListElement>(null)

  useEffect(() => {
    const el = listRef.current
    if (el && live) el.scrollTop = el.scrollHeight
  }, [history.length, live])

  if (!history.length) return null
  const last = history.length - 1

  return (
    <ol className="trail" ref={listRef} aria-label="History">
      {history.map((title, i) => {
        const isCurrent = live && i === last
        const isFind = finds.has(i)
        const label = displayTitle(title)
        const content = (
          <>
            <span className="trail__n num">{i === 0 ? 'start' : i}</span>
            <span className="trail__title">{label}</span>
            {isFind && <span className="trail__daub" aria-label="on your board" />}
            {isCurrent && <span className="trail__here label">current</span>}
          </>
        )
        return (
          <li key={i} className={`trail__step ${isFind ? 'is-find' : ''} ${isCurrent ? 'is-current' : ''}`} aria-current={isCurrent ? 'step' : undefined}>
            {onRevisit && !isCurrent ? (
              <button type="button" className="trail__row" disabled={disabled} onClick={() => onRevisit(title)} title="Go back to this article (+1 click)">
                {content}
              </button>
            ) : (
              <div className="trail__row">{content}</div>
            )}
          </li>
        )
      })}
    </ol>
  )
}
