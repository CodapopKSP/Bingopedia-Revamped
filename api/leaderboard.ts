import type { VercelRequest, VercelResponse } from '@vercel/node';
import type { Filter, Sort } from 'mongodb';
import { gamesCollection, leaderboardCollection, type LeaderboardEntry } from './_lib/db';
import { firstQueryValue, generateLink, handleUnexpected, LINK_PATTERN, preflight, sendError } from './_lib/http';
import {
  calculateScore,
  toStoredTitle,
  validateBoard,
  validateFoundSquares,
  validateHistory,
  validateMetrics,
  validateUsername,
} from './_lib/validation';

const SORT_FIELDS = ['score', 'clicks', 'time', 'createdAt', 'username'] as const;
type SortField = (typeof SORT_FIELDS)[number];
const MAX_PAGE_SIZE = 50;

function parseDate(value: string): Date | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

async function list(req: VercelRequest, res: VercelResponse) {
  const q = (k: string) => firstQueryValue(req.query[k]);
  const limit = Math.min(Math.max(parseInt(q('limit'), 10) || 10, 1), MAX_PAGE_SIZE);
  const page = Math.max(parseInt(q('page'), 10) || 1, 1);
  const sortBy: SortField = (SORT_FIELDS as readonly string[]).includes(q('sortBy')) ? (q('sortBy') as SortField) : 'score';
  const sortOrder = q('sortOrder') === 'desc' ? 'desc' : 'asc';
  const gameType = q('gameType') || 'random';
  if (!['random', 'repeat', 'all'].includes(gameType)) {
    return sendError(res, 'VALIDATION_ERROR', "gameType must be 'random', 'repeat', or 'all'");
  }

  const dateFrom = parseDate(q('dateFrom'));
  const dateTo = parseDate(q('dateTo'));
  if ((q('dateFrom') && !dateFrom) || (q('dateTo') && !dateTo)) {
    return sendError(res, 'VALIDATION_ERROR', 'dateFrom/dateTo must be ISO date strings');
  }

  const filter: Filter<LeaderboardEntry> = {};
  if (dateFrom || dateTo) {
    filter.createdAt = { ...(dateFrom && { $gte: dateFrom }), ...(dateTo && { $lte: dateTo }) };
  }
  if (gameType === 'random') {
    // Entries from before gameType existed are random games.
    filter.$or = [{ gameType: 'random' }, { gameType: { $exists: false } }];
  } else if (gameType === 'repeat') {
    filter.gameType = 'repeat';
  }

  const direction = sortOrder === 'asc' ? 1 : -1;
  const sort: Sort = { [sortBy]: direction, ...(sortBy === 'score' ? { createdAt: 1 } : {}) };

  const collection = await leaderboardCollection();
  const [totalCount, users] = await Promise.all([
    collection.countDocuments(filter),
    collection
      .find(filter)
      .sort(sort)
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray(),
  ]);

  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
    users,
    pagination: { page, limit, totalCount, totalPages: Math.ceil(totalCount / limit) },
    sort: { sortBy, sortOrder },
  });
}

async function submit(req: VercelRequest, res: VercelResponse) {
  const body = (req.body ?? {}) as Record<string, unknown>;

  const username = validateUsername(body.username);
  if (!username.ok) return sendError(res, 'VALIDATION_ERROR', username.error);

  const history = validateHistory(body.history);
  if (!history.ok) return sendError(res, 'VALIDATION_ERROR', history.error);

  const metrics = validateMetrics(body.time, body.clicks, history.value.length);
  if (!metrics.ok) return sendError(res, 'VALIDATION_ERROR', metrics.error);

  const found = validateFoundSquares(body.foundSquares);
  if (!found.ok) return sendError(res, 'VALIDATION_ERROR', found.error);

  const games = await gamesCollection();

  // For repeat games the stored board is the source of truth.
  let link = typeof body.generatedGame === 'string' && LINK_PATTERN.test(body.generatedGame) ? body.generatedGame : null;
  const existing = link ? await games.findOne({ link }) : null;
  if (!existing) link = null;

  let board: string[] | undefined = existing?.bingopediaGame;
  if (!board) {
    const parsed = validateBoard(body.bingopediaGame);
    if (!parsed.ok) return sendError(res, 'VALIDATION_ERROR', parsed.error);
    board = parsed.value;
  }

  // A random game can still carry a link if the player made a share link before submitting.
  const isRepeat = Boolean(existing) && body.gameType !== 'random';

  const { time, clicks } = metrics.value;
  const entry: LeaderboardEntry = {
    username: username.value,
    score: calculateScore(time, clicks),
    time,
    clicks,
    bingopediaGame: board,
    history: history.value.map(toStoredTitle),
    ...(found.value && { foundSquares: found.value }),
    createdAt: new Date(),
    gameType: isRepeat ? 'repeat' : 'random',
    generatedGame: link ?? generateLink(),
  };

  const leaderboard = await leaderboardCollection();
  const result = await leaderboard.insertOne(entry);

  if (existing) {
    await games.updateOne({ link: existing.link }, { $inc: { timesPlayed: 1 } });
  } else {
    // Register the board so the entry can be replayed and shared.
    await games
      .insertOne({
        link: entry.generatedGame!,
        bingopediaGame: board,
        createdAt: entry.createdAt,
        timesPlayed: 1,
        source: 'leaderboard',
      })
      .catch((e) => console.warn('[leaderboard] could not register board:', (e as Error).message));
  }

  // Where this lands in its own standings (random vs. shared cards), ties broken by date.
  const typeFilter: Filter<LeaderboardEntry> = isRepeat
    ? { gameType: 'repeat' }
    : { $or: [{ gameType: 'random' }, { gameType: { $exists: false } }] };
  const [better, total] = await Promise.all([
    leaderboard.countDocuments({ ...typeFilter, score: { $lt: entry.score } }),
    leaderboard.countDocuments(typeFilter),
  ]);

  res.status(201).json({ ...entry, _id: result.insertedId, rank: better + 1, total });
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!preflight(req, res, ['GET', 'POST'])) return;
  try {
    if (req.method === 'GET') await list(req, res);
    else await submit(req, res);
  } catch (error) {
    handleUnexpected(res, error, 'leaderboard');
  }
}
