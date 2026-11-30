/**
 * Local dev server. Runs the exact same handlers Vercel deploys from /api,
 * so there is only one implementation of the backend.
 */
import express, { type Request, type Response } from 'express';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { loadEnv } from '../api/_lib/env';
import leaderboard from '../api/leaderboard';
import games from '../api/games';
import gameById from '../api/games/[hashedId]';
import logging from '../api/logging';

loadEnv();

type Handler = (req: VercelRequest, res: VercelResponse) => unknown;
const adapt = (handler: Handler) => (req: Request, res: Response) => {
  Object.assign(req.query, req.params);
  return handler(req as unknown as VercelRequest, res as unknown as VercelResponse);
};

const app = express();
app.use(express.json({ limit: '200kb' }));
app.all('/api/leaderboard', adapt(leaderboard));
app.all('/api/games', adapt(games));
app.all('/api/games/:hashedId', adapt(gameById));
app.all('/api/logging', adapt(logging));

const port = Number(process.env.PORT) || 3001;
app.listen(port, () => console.log(`API dev server on http://localhost:${port}`));
