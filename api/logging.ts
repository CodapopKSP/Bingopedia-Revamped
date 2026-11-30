import type { VercelRequest, VercelResponse } from '@vercel/node';
import { eventsCollection } from './_lib/db';
import { LINK_PATTERN, preflight, sendError } from './_lib/http';

const EVENTS = ['game_started', 'game_generated', 'game_finished'] as const;
const NUMERIC_FIELDS = ['score', 'time', 'clicks'] as const;

/**
 * POST /api/logging — fire-and-forget gameplay analytics.
 * Only whitelisted fields are stored so clients can't write arbitrary documents.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!preflight(req, res, ['POST'])) return;

  const body = (req.body ?? {}) as Record<string, unknown>;
  const event = body.event as (typeof EVENTS)[number];
  if (!EVENTS.includes(event)) {
    return sendError(res, 'VALIDATION_ERROR', `event must be one of ${EVENTS.join(', ')}`);
  }

  const doc: Record<string, unknown> = { event, timestamp: new Date() };
  if (typeof body.hashedId === 'string' && LINK_PATTERN.test(body.hashedId)) doc.hashedId = body.hashedId;
  for (const field of NUMERIC_FIELDS) {
    const value = Number(body[field]);
    if (Number.isFinite(value) && value >= 0) doc[field] = value;
  }

  try {
    await (await eventsCollection()).insertOne(doc);
  } catch (error) {
    console.warn('[logging] insert failed:', (error as Error).message);
  }
  res.status(202).json({ ok: true });
}
