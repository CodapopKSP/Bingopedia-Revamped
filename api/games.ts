import type { VercelRequest, VercelResponse } from '@vercel/node';
import { gamesCollection, type GeneratedGame } from './_lib/db';
import { firstQueryValue, generateLink, handleUnexpected, LINK_PATTERN, preflight, sendError } from './_lib/http';
import { validateBoard } from './_lib/validation';

export async function getGame(link: string, res: VercelResponse) {
  if (!LINK_PATTERN.test(link)) {
    return sendError(res, 'VALIDATION_ERROR', 'Game links are 16 characters long');
  }
  const game = await (await gamesCollection()).findOne({ link }, { projection: { _id: 0 } });
  if (!game) return sendError(res, 'NOT_FOUND', 'That game link does not exist');
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.status(200).json(game);
}

async function createGame(req: VercelRequest, res: VercelResponse) {
  const board = validateBoard((req.body ?? {}).bingopediaGame);
  if (!board.ok) return sendError(res, 'VALIDATION_ERROR', board.error);

  const collection = await gamesCollection();
  for (let attempt = 0; attempt < 3; attempt++) {
    const game: GeneratedGame = {
      link: generateLink(),
      bingopediaGame: board.value,
      createdAt: new Date(),
      timesPlayed: 0,
      source: 'generated',
    };
    try {
      await collection.insertOne(game);
      const { _id, ...rest } = game;
      return res.status(201).json(rest);
    } catch (error) {
      if (!/E11000|duplicate key/.test((error as Error).message)) throw error;
    }
  }
  sendError(res, 'SERVER_ERROR', 'Could not allocate a game link. Please try again.');
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!preflight(req, res, ['GET', 'POST'])) return;
  try {
    if (req.method === 'GET') await getGame(firstQueryValue(req.query.link), res);
    else await createGame(req, res);
  } catch (error) {
    handleUnexpected(res, error, 'games');
  }
}
