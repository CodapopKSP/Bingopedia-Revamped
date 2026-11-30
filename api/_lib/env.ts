import path from 'path';
import dotenv from 'dotenv';

let loaded = false;

/**
 * Loads `.env.local` (then `.env`) from the repo root for local development.
 * On Vercel the variables come from project settings and these files don't exist.
 */
export function loadEnv() {
  if (loaded) return;
  loaded = true;
  const root = path.resolve(__dirname, '..', '..');
  dotenv.config({ path: path.join(root, '.env.local') });
  dotenv.config({ path: path.join(root, '.env') });
}
