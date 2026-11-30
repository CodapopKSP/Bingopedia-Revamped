import { describe, expect, it } from 'vitest'
import { softHyphenate } from './hyphenate'

const show = (s: string) => softHyphenate(s).replace(/­/g, '-')

describe('softHyphenate', () => {
  it('leaves short words alone', () => {
    expect(softHyphenate('Jazz Origami')).toBe('Jazz Origami')
  })

  it('breaks long words at syllable-ish points', () => {
    expect(show('Contemporary')).toBe('Con-tem-po-rary')
    expect(show('Bundesbahn')).toBe('Bun-des-bahn')
    expect(show('Kilimanjaro')).toBe('Kili-man-jaro')
    expect(show('Penicillin')).toBe('Peni-cil-lin')
  })

  it('never strands fewer than 3 letters at either end', () => {
    for (const w of ['Penicillin', 'Schwyzerörgeli', 'Antimilitarism', 'Borderlands']) {
      const parts = show(w).split('-')
      expect(parts[0].length).toBeGreaterThanOrEqual(3)
      expect(parts[parts.length - 1].length).toBeGreaterThanOrEqual(3)
      expect(parts.join('')).toBe(w)
    }
  })
})
