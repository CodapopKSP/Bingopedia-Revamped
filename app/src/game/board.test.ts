import { describe, expect, it } from 'vitest'
import {
  completedLines,
  foundSquaresForEntry,
  hasBingo,
  matchSquares,
  pickArticles,
  replacementFor,
  squaresToBingo,
  WIN_LINES,
  type CuratedData,
  type Square,
} from './board'

const sq = (title: string, canonical = title.replace(/_/g, ' ')): Square => ({ title, canonical })

describe('win lines', () => {
  it('has 5 rows, 5 columns and 2 diagonals', () => {
    expect(WIN_LINES).toHaveLength(12)
    expect(new Set(WIN_LINES.flat()).size).toBe(25)
  })

  it('detects each line on its own', () => {
    for (const line of WIN_LINES) {
      expect(completedLines(line)).toEqual([line])
      expect(hasBingo(line.slice(0, 4))).toBe(false)
    }
  })

  it('counts squares remaining on the best line', () => {
    expect(squaresToBingo([])).toBe(5)
    expect(squaresToBingo([0, 6, 12, 18])).toBe(1)
    expect(squaresToBingo([0, 1, 2, 3, 4])).toBe(0)
  })
})

describe('matchSquares', () => {
  const board = [sq('Uganda'), sq('Buganda_Kingdom', 'Buganda'), sq('Lake_Victoria'), ...Array.from({ length: 22 }, (_, i) => sq(`Filler_${i}`))]

  it('matches regardless of case, spaces and underscores', () => {
    expect(matchSquares(board, ['lake victoria'])).toEqual([2])
  })

  it('matches a square that is a redirect when you land on its target', () => {
    // Board says "Buganda_Kingdom" (redirect); the player arrives at "Buganda".
    expect(matchSquares(board, ['Buganda', 'Buganda'])).toEqual([1])
  })

  it('matches when the clicked link is a redirect to a square', () => {
    expect(matchSquares(board, ['Republic of Uganda', 'Uganda'])).toEqual([0])
  })

  it('skips squares already found', () => {
    expect(matchSquares(board, ['Uganda'], [0])).toEqual([])
  })
})

describe('foundSquaresForEntry (leaderboard review)', () => {
  // Real shape of an entry that rendered with only 4 squares before the fix.
  const board = [
    'Reality_Labs', 'Tokyo', 'Wangarĩ_Maathai', 'Color_of_water', 'William_Pascoe_Crook',
    'A_Cephei', 'Similarweb', 'X-Men_Origins:_Wolverine', 'Arithmetic_dynamics', 'Schwyzerörgeli',
    'Robert_Downey_Jr.', 'The_Palladium_at_the_Center_for_the_Performing_Arts', 'German_language', 'Battle_of_Iena', 'Vana_Tallinn',
    'Colt_(horse)', 'Ansis_Kaupēns', 'South_Holland', 'Doraemon', 'Los_Toldos',
    'The_Dark_Side_of_the_Moon', 'Hayarkon_Street', 'Naruto_(TV_series)', 'Maritime_pilot', 'Euro_summit',
    'Hartland_Covered_Bridge',
  ]
  const entry = {
    bingopediaGame: board,
    history: [
      'Hartland_Covered_Bridge', 'Canada', '[Found] German_language', 'Germany',
      '[Found] Battle_of_Jena–Auerstedt', '[Found] Vana_Tallinn', '[Found] Robert_Downey_Jr.',
      '[Found] The_Palladium_at_the_Center_for_the_Performing_Arts',
    ],
  }

  it('reports the redirect tag as unmatched without canonical titles', () => {
    const result = foundSquaresForEntry(entry)
    expect(result.found).toEqual([10, 11, 12, 14])
    expect(result.unmatchedTags).toEqual(['Battle of Jena–Auerstedt'])
    expect(hasBingo(result.found)).toBe(false)
  })

  it('recovers the full line once board redirects are resolved', () => {
    const canonical = new Map([['battle_of_iena', 'Battle of Jena–Auerstedt']])
    const result = foundSquaresForEntry(entry, canonical)
    expect(result.found).toEqual([10, 11, 12, 13, 14])
    expect(result.unmatchedTags).toEqual([])
    expect(hasBingo(result.found)).toBe(true)
  })

  it('trusts stored foundSquares on new entries', () => {
    expect(foundSquaresForEntry({ ...entry, foundSquares: [14, 10, 11, 12, 13] }).found).toEqual([10, 11, 12, 13, 14])
  })

  it('reads [Found] markers from very old boards', () => {
    const old = { bingoSquares: ['[Found] A', 'B', ...Array(23).fill('x')], history: ['Start', 'A'] }
    expect(foundSquaresForEntry(old).found).toEqual([0])
  })
})

describe('pickArticles', () => {
  const data: CuratedData = {
    groups: { jobs: { maxPerGame: 1 } },
    categories: [
      ...Array.from({ length: 30 }, (_, c) => ({ name: `cat${c}`, articles: [`A${c}a`, { title: `A${c}b` }] })),
      { name: 'jobs1', group: 'jobs', articles: ['Plumber'] },
      { name: 'jobs2', group: 'jobs', articles: ['Baker'] },
      { name: 'jobs3', group: 'jobs', articles: ['Pilot'] },
    ],
  }

  it('picks 26 unique articles from distinct categories, respecting group caps', () => {
    for (let run = 0; run < 50; run++) {
      const picks = pickArticles(data)
      expect(picks).toHaveLength(26)
      expect(new Set(picks.map((p) => p.category)).size).toBe(26)
      expect(new Set(picks.map((p) => p.title.toLowerCase())).size).toBe(26)
      expect(picks.filter((p) => p.category.startsWith('jobs')).length).toBeLessThanOrEqual(1)
    }
  })

  it('throws when there are not enough categories', () => {
    expect(() => pickArticles({ groups: {}, categories: data.categories.slice(0, 5) })).toThrow()
  })

  it('replaces from the same category, avoiding titles in use', () => {
    const rep = replacementFor(data, { title: 'A0a', category: 'cat0' }, new Set(['a0a']))
    expect(rep).toEqual({ title: 'A0b', category: 'cat0' })
    expect(replacementFor(data, { title: 'A0a', category: 'cat0' }, new Set(['a0a', 'a0b']))).toBeNull()
  })
})
