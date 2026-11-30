# core-assets

Inputs and scripts for regenerating `app/public/curatedArticles.json`, the pool cards are dealt from.

- `data/masterArticleList.txt`: source article list, grouped by category
- `categoryGroups.json`: group caps (e.g. at most one occupations list per card)
- `scripts/`: generators; see `scripts/README*.md`. `resolveRedirects.js` canonicalises titles.

The app also resolves redirects and drops missing pages at deal time, so a stale list degrades
gracefully rather than producing broken squares.
