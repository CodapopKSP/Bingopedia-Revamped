import { MongoClient, type Collection, type Db, type ObjectId } from 'mongodb';
import { loadEnv } from './env';

loadEnv();

export const DB_NAME = 'bingopedia';

export interface LeaderboardEntry {
  _id?: ObjectId;
  username: string;
  score: number;
  time: number;
  clicks: number;
  /** 25 board titles followed by the starting article (26 total). */
  bingopediaGame?: string[];
  /** Visited titles in order. Board hits are prefixed with "[Found] ". */
  history: string[];
  /** Grid indices (0-24) that were matched. Added late 2026; older entries lack it. */
  foundSquares?: number[];
  createdAt: Date;
  gameType?: 'random' | 'repeat';
  /** Link id of the board in `generated-games`. */
  generatedGame?: string;
  /** @deprecated Very old entries stored the board here. */
  bingoSquares?: string[];
}

export interface GeneratedGame {
  _id?: ObjectId;
  link: string;
  bingopediaGame: string[];
  createdAt: Date;
  timesPlayed: number;
  source?: 'leaderboard' | 'generated';
}

export function getMongoUri(): string {
  const username = process.env.MONGODB_USERNAME;
  const password = process.env.MONGODB_PASSWORD;
  const cluster = process.env.MONGODB_CLUSTER;
  if (!username || !password || !cluster) {
    throw new Error('Missing MongoDB configuration (MONGODB_USERNAME, MONGODB_PASSWORD, MONGODB_CLUSTER).');
  }
  return `mongodb+srv://${encodeURIComponent(username)}:${encodeURIComponent(password)}@${cluster}/?retryWrites=true&w=majority&authSource=admin&maxPoolSize=10`;
}

// One client per warm lambda / dev process. The driver handles reconnection itself,
// so there's no need to ping before every request.
let dbPromise: Promise<Db> | null = null;

function getDb(): Promise<Db> {
  if (!dbPromise) {
    const client = new MongoClient(getMongoUri(), {
      serverSelectionTimeoutMS: 8000,
      connectTimeoutMS: 8000,
    });
    dbPromise = client
      .connect()
      .then(async (c) => {
        const db = c.db(DB_NAME);
        // Index creation is idempotent; failures are non-fatal.
        await Promise.all([
          db.collection('leaderboard').createIndex({ score: 1, createdAt: 1 }),
          db.collection('leaderboard').createIndex({ gameType: 1, score: 1, createdAt: 1 }),
          db.collection('leaderboard').createIndex({ createdAt: -1 }),
          db.collection('generated-games').createIndex({ link: 1 }, { unique: true }),
        ]).catch((e) => console.warn('Index creation skipped:', (e as Error).message));
        return db;
      })
      .catch((err) => {
        dbPromise = null; // allow retry on the next request
        throw err;
      });
  }
  return dbPromise;
}

export async function leaderboardCollection(): Promise<Collection<LeaderboardEntry>> {
  return (await getDb()).collection<LeaderboardEntry>('leaderboard');
}

export async function gamesCollection(): Promise<Collection<GeneratedGame>> {
  return (await getDb()).collection<GeneratedGame>('generated-games');
}

export async function eventsCollection(): Promise<Collection<Record<string, unknown>>> {
  return (await getDb()).collection<Record<string, unknown>>('game_events');
}
