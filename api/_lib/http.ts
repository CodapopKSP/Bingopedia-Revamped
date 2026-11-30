import type { VercelRequest, VercelResponse } from '@vercel/node';
import { randomBytes } from 'crypto';

export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'METHOD_NOT_ALLOWED'
  | 'DATABASE_ERROR'
  | 'SERVER_ERROR';

const STATUS: Record<ErrorCode, number> = {
  VALIDATION_ERROR: 400,
  NOT_FOUND: 404,
  METHOD_NOT_ALLOWED: 405,
  DATABASE_ERROR: 503,
  SERVER_ERROR: 500,
};

export function sendError(res: VercelResponse, code: ErrorCode, message: string) {
  res.status(STATUS[code]).json({ error: { code, message } });
}

/**
 * Handles CORS preflight and method checks. Returns false if the request was already answered.
 */
export function preflight(req: VercelRequest, res: VercelResponse, methods: string[]): boolean {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', [...methods, 'OPTIONS'].join(','));
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return false;
  }
  if (!methods.includes(req.method ?? '')) {
    res.setHeader('Allow', [...methods, 'OPTIONS'].join(','));
    sendError(res, 'METHOD_NOT_ALLOWED', `Method ${req.method} not allowed`);
    return false;
  }
  return true;
}

export function handleUnexpected(res: VercelResponse, error: unknown, label: string) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[${label}]`, message);
  const isDb = /mongo|connect|timed? ?out|network|ECONN|server selection/i.test(message);
  if (isDb) {
    sendError(res, 'DATABASE_ERROR', 'The database is unavailable right now. Please try again shortly.');
  } else {
    sendError(res, 'SERVER_ERROR', 'Something went wrong on our end.');
  }
}

/** 16-character URL-safe id used in shareable links (`/{link}`). */
export function generateLink(): string {
  return randomBytes(12).toString('base64url');
}

export const LINK_PATTERN = /^[A-Za-z0-9_-]{16}$/;

export function firstQueryValue(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value ?? '').trim();
}
