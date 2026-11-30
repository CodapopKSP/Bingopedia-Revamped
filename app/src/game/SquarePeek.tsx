import { useEffect, useState } from 'react'
import { fetchSummary, type Summary } from '../lib/wiki'
import { Dialog } from '../ui/Dialog'
import './SquarePeek.css'

interface SquarePeekProps {
  title: string
  status: 'found' | 'open' | 'review'
  foundOnMove?: number
  onClose: () => void
}

/** Preview of a card square. You can read about it, but you can't jump there. */
export function SquarePeek({ title, status, foundOnMove, onClose }: SquarePeekProps) {
  const [summary, setSummary] = useState<Summary | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let alive = true
    fetchSummary(title).then(
      (s) => alive && setSummary(s),
      () => alive && setFailed(true),
    )
    return () => {
      alive = false
    }
  }, [title])

  return (
    <Dialog
      title={summary?.title ?? title}
      kicker={status === 'found' ? (foundOnMove ? `Found on click ${foundOnMove}` : 'Found') : status === 'open' ? 'Not found yet' : undefined}
      onClose={onClose}
      size="sm"
    >
      <div className="peek">
        {summary?.description && <p className="peek__desc">{summary.description}</p>}
        {summary?.thumbnail && (
          <img
            className="peek__thumb"
            src={summary.thumbnail.source}
            width={summary.thumbnail.width}
            height={summary.thumbnail.height}
            alt=""
          />
        )}
        {summary ? (
          <p className="peek__extract">{summary.extract}</p>
        ) : failed ? (
          <p className="peek__extract">Couldn’t load a summary.</p>
        ) : (
          <div className="peek__loading" aria-label="Loading summary">
            <span />
            <span />
            <span />
          </div>
        )}
        {status === 'open' && (
          <p className="peek__hint">
            You can only get there by following links.
          </p>
        )}
      </div>
    </Dialog>
  )
}
