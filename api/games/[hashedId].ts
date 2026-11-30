import type { VercelRequest, VercelResponse } from '@vercel/node';
import { firstQueryValue, handleUnexpected, preflight } from '../_lib/http';
import { getGame } from '../games';

/** GET /api/games/:hashedId */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!preflight(req, res, ['GET'])) return;
  try {
    await getGame(firstQueryValue(req.query.hashedId), res);
  } catch (error) {
    handleUnexpected(res, error, 'games/[hashedId]');
  }
}
