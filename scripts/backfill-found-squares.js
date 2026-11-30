/**
 * Adds `foundSquares` (grid indices 0–24) to leaderboard entries that predate the field.
 *
 * Older entries only recorded "[Found] Title" tags in their history, using the title the player
 * landed on. When a card square was a redirect (square "Wizkid_(musician)", landed on "Wizkid"),
 * the tag didn't match the square and the review showed an incomplete line. This resolves the
 * board's redirects through the Wikipedia API and records the correct squares.
 *
 *   node scripts/backfill-found-squares.js           # dry run: prints what would change
 *   node scripts/backfill-found-squares.js --apply   # writes foundSquares
 *
 * Idempotent: entries that already have foundSquares are skipped. Nothing else is modified.
 */
const path = require('path');
const { MongoClient } = require('mongodb');
const dotenv = require('dotenv');

const root = path.resolve(__dirname, '..');
dotenv.config({ path: path.join(root, '.env.local') });
dotenv.config({ path: path.join(root, '.env') });

const APPLY = process.argv.includes('--apply');
const LINES = [
  [0, 1, 2, 3, 4], [5, 6, 7, 8, 9], [10, 11, 12, 13, 14], [15, 16, 17, 18, 19], [20, 21, 22, 23, 24],
  [0, 5, 10, 15, 20], [1, 6, 11, 16, 21], [2, 7, 12, 17, 22], [3, 8, 13, 18, 23], [4, 9, 14, 19, 24],
  [0, 6, 12, 18, 24], [4, 8, 12, 16, 20],
];
const FOUND = '[Found] ';
const norm = (t) => (t || '').replace(/^\[Found\] /, '').trim().replace(/[\s_]+/g, '_').toLowerCase();
const hasLine = (set) => LINES.some((l) => l.every((i) => set.has(i)));

async function resolveCanonical(titles) {
  const url =
    'https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&redirects=1&titles=' +
    encodeURIComponent(titles.map((t) => t.replace(/_/g, ' ')).join('|'));
  const res = await fetch(url, { headers: { 'User-Agent': 'wikibingo-maintenance/1.0' } });
  const q = (await res.json()).query || {};
  const normalized = new Map((q.normalized || []).map((n) => [n.from, n.to]));
  const redirects = new Map((q.redirects || []).map((r) => [r.from, r.to]));
  const out = new Map();
  for (const t of titles) {
    let x = t.replace(/_/g, ' ');
    x = normalized.get(x) || x;
    x = redirects.get(x) || x;
    out.set(norm(t), norm(x));
  }
  return out;
}

(async () => {
  const { MONGODB_USERNAME: u, MONGODB_PASSWORD: p, MONGODB_CLUSTER: c } = process.env;
  if (!u || !p || !c) throw new Error('Set MONGODB_USERNAME, MONGODB_PASSWORD and MONGODB_CLUSTER');
  const client = new MongoClient(`mongodb+srv://${encodeURIComponent(u)}:${encodeURIComponent(p)}@${c}/?authSource=admin`);
  await client.connect();
  const col = client.db('bingopedia').collection('leaderboard');

  const entries = await col.find({ foundSquares: { $exists: false } }).toArray();
  console.log(`${entries.length} entries without foundSquares${APPLY ? '' : ' (dry run)'}`);
  let fixed = 0;
  let unresolved = 0;

  for (const e of entries) {
    const board = (e.bingopediaGame || e.bingoSquares || []).slice(0, 25);
    if (board.length !== 25) continue;
    const tags = (e.history || []).filter((h) => h.startsWith(FOUND)).map(norm);
    board.forEach((sq) => sq.startsWith(FOUND) && tags.push(norm(sq)));

    const found = new Set();
    const boardKeys = board.map(norm);
    let leftovers = tags.filter((t) => {
      const i = boardKeys.indexOf(t);
      if (i >= 0) found.add(i);
      return i < 0;
    });
    const viaRedirect = leftovers.length > 0
    if (leftovers.length) {
      const canonical = await resolveCanonical(board);
      leftovers = leftovers.filter((t) => {
        const i = boardKeys.findIndex((k) => canonical.get(k) === t);
        if (i >= 0) found.add(i);
        return i < 0;
      });
    }

    const squares = [...found].sort((a, b) => a - b);
    const label = `${e.username} ${e.createdAt?.toISOString?.().slice(0, 10)} (${e._id})`;
    if (!hasLine(found)) {
      unresolved++;
      console.log(`  ? ${label}: no complete line from ${squares.length} squares; unmatched tags: ${leftovers.join(', ') || 'none'}`);
      continue;
    }
    fixed++;
    if (viaRedirect) console.log(`  ✓ ${label}: ${squares.join(',')} (needed redirect resolution)`);
    if (APPLY) await col.updateOne({ _id: e._id }, { $set: { foundSquares: squares } });
  }

  console.log(`${fixed} entries ${APPLY ? 'updated' : 'would be updated'}, ${unresolved} left alone.`);
  await client.close();
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
