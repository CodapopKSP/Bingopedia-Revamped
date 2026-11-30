import { describe, expect, it } from 'vitest';
import {
  calculateScore,
  hasWinningLine,
  maskBadWords,
  toStoredTitle,
  validateBoard,
  validateFoundSquares,
  validateHistory,
  validateMetrics,
  validateUsername,
} from '../api/_lib/validation';

describe('validateUsername', () => {
  it('trims, collapses whitespace and strips control characters', () => {
    expect(validateUsername('  Ada \u0007 Lovelace ')).toEqual({ ok: true, value: 'Ada Lovelace' });
  });
  it('rejects empty, non-string and overly long names', () => {
    expect(validateUsername('   ').ok).toBe(false);
    expect(validateUsername(42).ok).toBe(false);
    expect(validateUsername('x'.repeat(31)).ok).toBe(false);
  });
  it('masks profanity', () => {
    expect(maskBadWords('shitposter')).toBe('****poster');
  });
});

describe('validateMetrics', () => {
  it('accepts consistent games (history includes the starting article)', () => {
    expect(validateMetrics(120, 10, 11)).toEqual({ ok: true, value: { time: 120, clicks: 10 } });
  });
  it('rejects clicks that do not match the history', () => {
    expect(validateMetrics(120, 30, 11).ok).toBe(false);
  });
  it('rejects implausibly fast or long games', () => {
    expect(validateMetrics(1, 20, 21).ok).toBe(false);
    expect(validateMetrics(90_000, 10, 11).ok).toBe(false);
  });
  it('accepts fast-but-human play (the clock pauses while pages load)', () => {
    expect(validateMetrics(3, 9, 10).ok).toBe(true);
  });
  it('rejects non-integers and negatives', () => {
    expect(validateMetrics('abc', 1, 2).ok).toBe(false);
    expect(validateMetrics(-5, 1, 2).ok).toBe(false);
  });
});

describe('validateFoundSquares', () => {
  it('is optional', () => {
    expect(validateFoundSquares(undefined)).toEqual({ ok: true, value: undefined });
  });
  it('dedupes and sorts a valid winning set', () => {
    expect(validateFoundSquares([24, 0, 6, 12, 18, 6])).toEqual({ ok: true, value: [0, 6, 12, 18, 24] });
  });
  it('rejects sets without a line, or out-of-range indices', () => {
    expect(validateFoundSquares([0, 1, 2, 3]).ok).toBe(false);
    expect(validateFoundSquares([0, 1, 2, 3, 25]).ok).toBe(false);
    expect(validateFoundSquares('0,1,2').ok).toBe(false);
  });
  it('knows every line', () => {
    expect(hasWinningLine([4, 8, 12, 16, 20])).toBe(true);
    expect(hasWinningLine([2, 7, 12, 17, 22])).toBe(true);
  });
});

describe('board and history', () => {
  it('requires exactly 26 titles', () => {
    expect(validateBoard(Array(26).fill('A')).ok).toBe(true);
    expect(validateBoard(Array(25).fill('A')).ok).toBe(false);
    expect(validateBoard([...Array(25).fill('A'), 7]).ok).toBe(false);
  });
  it('bounds history', () => {
    expect(validateHistory([]).ok).toBe(false);
    expect(validateHistory(Array(2001).fill('A')).ok).toBe(false);
    expect(validateHistory(['A', 'x'.repeat(301)]).ok).toBe(false);
  });
  it('stores titles with underscores, preserving found tags', () => {
    expect(toStoredTitle('[Found] Lake Victoria')).toBe('[Found] Lake_Victoria');
    expect(toStoredTitle('New  York')).toBe('New_York');
  });
  it('scores as seconds × clicks', () => {
    expect(calculateScore(368, 25)).toBe(9200);
  });
});
