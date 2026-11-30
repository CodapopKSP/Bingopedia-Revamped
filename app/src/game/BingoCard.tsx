import { memo, type ReactNode } from 'react'
import { softHyphenate } from './hyphenate'
import './BingoCard.css'

interface BingoCardProps {
  labels: string[]
  found: ReadonlySet<number>
  winningLines?: readonly (readonly number[])[]
  /** Squares that should play the stamp animation (fresh finds). */
  fresh?: ReadonlySet<number>
  onSquareClick?: (index: number) => void
  caption?: ReactNode
  tally?: ReactNode
  className?: string
}

function sizeClass(label: string): string {
  const longestWord = Math.max(...label.split(/\s+/).map((w) => w.length))
  if (label.length > 40) return 'sq--xxs'
  if (label.length > 32 || longestWord >= 15) return 'sq--xs'
  if (label.length > 20 || longestWord >= 12) return 'sq--s'
  return ''
}

/** Draws a pen stroke through each completed line. Coordinates are in cell units (0–5). */
function WinStrokes({ lines }: { lines: readonly (readonly number[])[] }) {
  if (!lines.length) return null
  return (
    <svg className="card__strokes" viewBox="0 0 5 5" preserveAspectRatio="none" aria-hidden="true">
      {lines.map((line) => {
        const a = line[0]
        const b = line[line.length - 1]
        const [x1, y1] = [(a % 5) + 0.5, Math.floor(a / 5) + 0.5]
        const [x2, y2] = [(b % 5) + 0.5, Math.floor(b / 5) + 0.5]
        const len = Math.hypot(x2 - x1, y2 - y1)
        const [dx, dy] = [((x2 - x1) / len) * 0.32, ((y2 - y1) / len) * 0.32]
        return (
          <line
            key={line.join('-')}
            x1={x1 - dx}
            y1={y1 - dy}
            x2={x2 + dx}
            y2={y2 + dy}
            pathLength={1}
          />
        )
      })}
    </svg>
  )
}

export const BingoCard = memo(function BingoCard({
  labels,
  found,
  winningLines = [],
  fresh,
  onSquareClick,
  caption,
  tally,
  className = '',
}: BingoCardProps) {
  const winning = new Set(winningLines.flat())
  const Tag = onSquareClick ? 'button' : 'div'

  return (
    <figure className={`card ${className}`}>
      {(caption || tally) && (
        <figcaption className="card__head">
          <span className="label">{caption}</span>
          <span className="label card__tally">{tally}</span>
        </figcaption>
      )}
      <div className="card__grid" role="group" aria-label="Bingo card">
        {labels.map((label, i) => {
          const isFound = found.has(i)
          const classes = [
            'sq',
            sizeClass(label),
            isFound && 'sq--found',
            isFound && fresh?.has(i) && 'sq--fresh',
            winning.has(i) && 'sq--win',
          ]
            .filter(Boolean)
            .join(' ')
          return (
            <Tag
              key={i}
              className={classes}
              {...(onSquareClick && { type: 'button' as const, onClick: () => onSquareClick(i) })}
              aria-label={`${label}${isFound ? ', found' : ''}`}
            >
              <span className="sq__daub" aria-hidden="true" />
              <span className="sq__text" lang="en">
                {softHyphenate(label)}
              </span>
            </Tag>
          )
        })}
        <WinStrokes lines={winningLines} />
      </div>
    </figure>
  )
})
