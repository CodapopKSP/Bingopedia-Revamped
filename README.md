# Wikibingo

A Wikipedia link game. You start on a random article with a 5×5 board of 25 others, and move only by
clicking links. Land on a square to mark it; finish a row, column or diagonal to win.
**Score = seconds × clicks**, lower is better. The clock pauses while articles load.

## Running locally

```bash
npm install && (cd app && npm install)
cp .env.example .env.local        # MongoDB credentials
npm run dev:server                # API on :3001 (same handlers Vercel deploys)
cd app && npm run dev             # app on :5173, proxies /api to :3001
```

> The dev API talks to whatever database `.env.local` points at. If that's production, any score you
> post locally is real.

```bash
npm test          # API validation + frontend logic (board, matching, article parsing)
npm run typecheck # API types + full frontend build
```

## Layout

```
app/src/
  game/       board logic (board.ts), game state (useGame.ts), card, trail, win dialog
  article/    article reader, table of contents, Wikipedia content styles
  home/       landing page, standings, game review
  lib/        Wikipedia client (wiki.ts), API client, titles, formatting
api/          Vercel serverless functions; shared code in api/_lib (underscore = not deployed as a route)
server/       Express wrapper that runs the api/ handlers locally
scripts/      one-off maintenance (backfill-found-squares.js, dry run unless --apply)
core-assets/  source list and scripts that produce app/public/curatedArticles.json
```

## How a game works

- **Dealing**: 26 articles are picked from 26 different categories in `curatedArticles.json`
  (respecting group caps). They're checked against Wikipedia in one batch request: missing pages are
  swapped for another article from the same category, redirects are resolved to canonical titles, and
  two squares that point at the same page are deduplicated. The first pick is the starting article.
- **Moving**: each click fetches the article's HTML from the Wikipedia REST API (redirects followed).
  A click only counts once the article actually loads. Red links, files, categories and other
  namespaces aren't playable.
- **Matching**: a square is marked if the clicked link *or* the canonical title it resolved to matches
  the square's stored *or* canonical title, so redirects on either side work.
- **Saving**: a score stores the board, the trail (hits prefixed with `[Found] `) and `foundSquares`
  (grid indices). The server recomputes the score, checks the trail is consistent with the clicks, and
  checks that `foundSquares` contains a complete line.
- **Shared games** live in `generated-games` and open at `/{16-char link}`.

## Data

`leaderboard` entries from before `foundSquares` existed are reconstructed in the review dialog from
their `[Found]` tags, resolving board redirects when a tag doesn't match its square directly.
`npm run backfill:found-squares` writes that result into the documents (prints a dry run without
`--apply`).
