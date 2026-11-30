export const MAX_USERNAME_LENGTH = 30;
export const MAX_TITLE_LENGTH = 300;
export const MAX_HISTORY_LENGTH = 2000;
export const MAX_GAME_SECONDS = 24 * 60 * 60;
export const BOARD_SIZE = 25;
export const GAME_LENGTH = BOARD_SIZE + 1; // 25 squares + starting article

export const WIN_LINES: readonly number[][] = [
  [0, 1, 2, 3, 4],
  [5, 6, 7, 8, 9],
  [10, 11, 12, 13, 14],
  [15, 16, 17, 18, 19],
  [20, 21, 22, 23, 24],
  [0, 5, 10, 15, 20],
  [1, 6, 11, 16, 21],
  [2, 7, 12, 17, 22],
  [3, 8, 13, 18, 23],
  [4, 9, 14, 19, 24],
  [0, 6, 12, 18, 24],
  [4, 8, 12, 16, 20],
];

type Result<T> = { ok: true; value: T } | { ok: false; error: string };
const ok = <T>(value: T): Result<T> => ({ ok: true, value });
const fail = <T>(error: string): Result<T> => ({ ok: false, error });

const BAD_WORDS = ['fuck', 'shit', 'bitch', 'cunt', 'nigger', 'faggot'];

export function maskBadWords(input: string): string {
  return BAD_WORDS.reduce(
    (acc, word) => acc.replace(new RegExp(word, 'gi'), (m) => '*'.repeat(m.length)),
    input,
  );
}

export function validateUsername(raw: unknown): Result<string> {
  if (typeof raw !== 'string') return fail('Username is required');
  // Strip control characters and collapse whitespace.
  const cleaned = raw.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return fail('Username is required');
  if (cleaned.length > MAX_USERNAME_LENGTH) {
    return fail(`Username must be at most ${MAX_USERNAME_LENGTH} characters`);
  }
  return ok(maskBadWords(cleaned));
}

function isTitle(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= MAX_TITLE_LENGTH;
}

export function validateBoard(raw: unknown): Result<string[]> {
  if (!Array.isArray(raw) || raw.length !== GAME_LENGTH || !raw.every(isTitle)) {
    return fail(`bingopediaGame must be an array of ${GAME_LENGTH} article titles`);
  }
  return ok(raw as string[]);
}

export function validateHistory(raw: unknown): Result<string[]> {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_HISTORY_LENGTH || !raw.every(isTitle)) {
    return fail('history must be a non-empty array of article titles');
  }
  return ok(raw as string[]);
}

export function hasWinningLine(squares: Iterable<number>): boolean {
  const set = new Set(squares);
  return WIN_LINES.some((line) => line.every((i) => set.has(i)));
}

export function validateFoundSquares(raw: unknown): Result<number[] | undefined> {
  if (raw === undefined || raw === null) return ok(undefined);
  if (
    !Array.isArray(raw) ||
    raw.length > BOARD_SIZE ||
    !raw.every((n) => Number.isInteger(n) && n >= 0 && n < BOARD_SIZE)
  ) {
    return fail('foundSquares must be grid indices between 0 and 24');
  }
  const unique = [...new Set(raw as number[])].sort((a, b) => a - b);
  if (!hasWinningLine(unique)) return fail('foundSquares does not contain a completed line');
  return ok(unique);
}

/**
 * Checks that the reported time and clicks are plausible for the submitted history.
 * History includes the starting article, so a game with N clicks has N + 1 entries.
 */
export function validateMetrics(time: unknown, clicks: unknown, historyLength: number): Result<{ time: number; clicks: number }> {
  const t = Number(time);
  const c = Number(clicks);
  if (!Number.isInteger(t) || !Number.isInteger(c) || t < 0 || c < 0) {
    return fail('time and clicks must be non-negative integers');
  }
  if (Math.abs(c - (historyLength - 1)) > 2) {
    return fail('clicks do not match the submitted history');
  }
  if (t < c * 0.25) return fail('time is implausibly low for the number of clicks');
  if (t > MAX_GAME_SECONDS) return fail('time exceeds 24 hours');
  return ok({ time: t, clicks: c });
}

/** Lower is better. */
export function calculateScore(time: number, clicks: number): number {
  return time * clicks;
}

/** History is stored with underscores instead of spaces, matching Wikipedia URL form. */
export function toStoredTitle(title: string): string {
  const found = title.startsWith('[Found] ');
  const bare = found ? title.slice(8) : title;
  return (found ? '[Found] ' : '') + bare.trim().replace(/\s+/g, '_');
}
