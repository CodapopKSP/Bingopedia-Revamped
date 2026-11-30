import { useEffect, useMemo, useState } from 'react'
import { BingoCard } from '../game/BingoCard'
import { completedLines } from '../game/board'

const LABELS = [
  'Platypus', 'Byzantine Empire', 'Jazz', 'Mount Kilimanjaro', 'Penicillin',
  'The Beatles', 'Origami', 'Black hole', 'Venice', 'Chess',
  'Coffee', 'Napoleon', 'Honey bee', 'Tokyo', 'Printing press',
  'Sahara', 'William Shakespeare', 'Volcano', 'Bicycle', 'Ancient Egypt',
  'Apollo 11', 'Wolfgang Amadeus Mozart', 'Silk Road', 'Emperor penguin', 'Bauhaus',
]

/** Squares get marked in this order; the last five finish the diagonal. */
const SEQUENCE = [3, 15, 0, 9, 6, 12, 22, 18, 24]
const STEP_MS = 750

/** The home-page example: plays out a short game once, then stays finished. Static for reduced-motion users. */
export function DemoBoard({ className }: { className?: string }) {
  const reduced = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches, [])
  const [step, setStep] = useState(reduced ? SEQUENCE.length : 0)

  useEffect(() => {
    if (reduced || step >= SEQUENCE.length) return
    const id = window.setTimeout(() => setStep(step + 1), step === 0 ? 900 : STEP_MS)
    return () => window.clearTimeout(id)
  }, [step, reduced])

  const found = useMemo(() => new Set(SEQUENCE.slice(0, step)), [step])
  const fresh = useMemo(() => new Set(step > 0 ? [SEQUENCE[step - 1]] : []), [step])
  const lines = useMemo(() => completedLines(found), [found])

  return (
    <BingoCard
      className={className}
      labels={LABELS}
      found={found}
      fresh={fresh}
      winningLines={lines}
      caption="Example game"
      tally={lines.length ? 'Bingo!' : `${found.size} / 25`}
    />
  )
}
