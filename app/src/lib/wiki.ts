import { displayTitle, normalizeTitle } from './titles'

const WIKI = 'https://en.wikipedia.org'

/* ------------------------------------------------------------------ */
/* Networking                                                          */
/* ------------------------------------------------------------------ */

class HttpError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** fetch with retries on network errors, 429 and 5xx. 4xx responses fail immediately. */
async function fetchWithRetry(url: string, init: RequestInit = {}, attempts = 3): Promise<Response> {
  let lastError: unknown
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url, init)
      if (res.ok) return res
      if (res.status !== 429 && res.status < 500) throw new HttpError(res.status, `HTTP ${res.status}`)
      lastError = new HttpError(res.status, `HTTP ${res.status}`)
    } catch (error) {
      if (error instanceof HttpError && error.status < 500 && error.status !== 429) throw error
      if (init.signal?.aborted) throw error
      lastError = error
    }
    if (i < attempts - 1) await sleep(400 * 2 ** i)
  }
  throw lastError
}

export function wikipediaUrl(title: string): string {
  return `${WIKI}/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`
}

/* ------------------------------------------------------------------ */
/* Title resolution (redirects, existence)                             */
/* ------------------------------------------------------------------ */

export interface ResolvedTitle {
  /** Canonical article title, e.g. "Battle of Jena–Auerstedt" for "Battle_of_Iena". */
  title: string
  missing: boolean
}

const resolvedCache = new Map<string, ResolvedTitle>()

/**
 * Resolves many titles at once (50 per request): follows redirects and flags pages that don't exist.
 * Keyed by normalized input title. Network failures fall back to the input title, unverified.
 */
export async function resolveTitles(titles: string[]): Promise<Map<string, ResolvedTitle>> {
  const out = new Map<string, ResolvedTitle>()
  const pending: string[] = []
  for (const t of titles) {
    const key = normalizeTitle(t)
    const hit = resolvedCache.get(key)
    if (hit) out.set(key, hit)
    else if (!pending.some((p) => normalizeTitle(p) === key)) pending.push(t)
  }

  for (let i = 0; i < pending.length; i += 50) {
    const batch = pending.slice(i, i + 50)
    const url =
      `${WIKI}/w/api.php?action=query&format=json&formatversion=2&redirects=1&origin=*&titles=` +
      encodeURIComponent(batch.map(displayTitle).join('|'))
    try {
      const res = await fetchWithRetry(url)
      const data = (await res.json()) as {
        query?: {
          normalized?: { from: string; to: string }[]
          redirects?: { from: string; to: string }[]
          pages?: { title: string; missing?: boolean; invalid?: boolean }[]
        }
      }
      const q = data.query ?? {}
      const normalized = new Map((q.normalized ?? []).map((n) => [n.from, n.to]))
      const redirects = new Map((q.redirects ?? []).map((r) => [r.from, r.to]))
      const pages = new Map((q.pages ?? []).map((p) => [p.title, p]))
      for (const original of batch) {
        let t = displayTitle(original)
        t = normalized.get(t) ?? t
        // Follow up to a few hops (the API already collapses chains, this is belt-and-braces).
        for (let hop = 0; hop < 3 && redirects.has(t); hop++) t = redirects.get(t)!
        const page = pages.get(t)
        const resolved: ResolvedTitle = { title: t, missing: Boolean(page?.missing || page?.invalid) }
        resolvedCache.set(normalizeTitle(original), resolved)
        out.set(normalizeTitle(original), resolved)
      }
    } catch {
      for (const original of batch) {
        out.set(normalizeTitle(original), { title: displayTitle(original), missing: false })
      }
    }
  }
  return out
}

/* ------------------------------------------------------------------ */
/* Article content                                                     */
/* ------------------------------------------------------------------ */

export interface TocEntry {
  id: string
  text: string
  level: 2 | 3
}

export interface Article {
  /** Canonical title after following redirects. */
  title: string
  html: string
  toc: TocEntry[]
}

const articleCache = new Map<string, Article>()
const ARTICLE_CACHE_LIMIT = 40

const BLOCKED_NAMESPACES = new Set(
  [
    'file', 'image', 'media', 'category', 'help', 'template', 'wikipedia', 'wp', 'portal', 'special',
    'talk', 'user', 'draft', 'module', 'mediawiki', 'timedtext', 'book', 'gadget', 'topic', 'wiktionary', 'wikt',
  ],
)

/** Sections that carry no game-relevant links and slow reading down. */
const DROPPED_SECTIONS = /^(references|notes|citations|sources|footnotes|external links|notes and references|references and notes|bibliography and references)$/i

const DROPPED_SELECTORS = [
  'script', 'style', 'link', 'meta', 'noscript', 'base', 'audio', 'video', '.mw-tmh-player',
  '.mw-editsection', '.mw-ref', 'sup.reference', '.reference',
  '.mw-references-wrap', '.reflist', '.refbegin',
  '.ambox', '.metadata.plainlinks', '.box-Unreferenced_section', '.sistersitebox', '.side-box',
  '.shortdescription', '.mw-empty-elt', '.noprint.portal', '.authority-control', '.navbox-styles',
].join(',')

/** Returns the article title a Parsoid link points to, or null if it isn't a playable article link. */
export function articleTitleFromHref(href: string | null, rel: string | null, className: string | null): string | null {
  if (!href || !rel?.split(' ').includes('mw:WikiLink')) return null
  if (className?.split(' ').includes('new')) return null // red link: page doesn't exist
  if (!href.startsWith('./')) return null
  const raw = href.slice(2).split('#')[0].split('?')[0]
  if (!raw) return null
  let title: string
  try {
    title = decodeURIComponent(raw).replace(/_/g, ' ').trim()
  } catch {
    return null
  }
  const colon = title.indexOf(':')
  if (colon > 0) {
    const ns = title.slice(0, colon).toLowerCase().replace(/ talk$/, '')
    if (BLOCKED_NAMESPACES.has(ns) || ns.endsWith(' talk')) return null
  }
  return title || null
}

function absolutize(url: string): string {
  if (url.startsWith('//')) return `https:${url}`
  if (url.startsWith('./')) return `${WIKI}/wiki/${url.slice(2)}`
  return url
}

/**
 * Turns Parsoid HTML into something safe and game-ready:
 * - strips scripts, styles, citation clutter and maintenance boxes
 * - marks playable links with data-wb-title, unwraps everything else into plain text
 * - fixes protocol-relative media URLs, wraps wide tables
 * - builds the table of contents from section headings
 */
export function processArticleHtml(rawHtml: string, fallbackTitle: string): Article {
  // Parsoid sets <base href="//en.wikipedia.org/wiki/">; drop it before parsing (our CSP forbids it,
  // and we resolve every URL ourselves anyway).
  const doc = new DOMParser().parseFromString(rawHtml.replace(/<base\b[^>]*>/gi, ''), 'text/html')

  const versionOf = doc.querySelector('link[rel="dc:isVersionOf"]')?.getAttribute('href')
  let title = doc.querySelector('title')?.textContent?.trim() || ''
  if (!title && versionOf) {
    try {
      title = decodeURIComponent(versionOf.split('/wiki/')[1] ?? '').replace(/_/g, ' ')
    } catch {
      /* ignore */
    }
  }
  title = displayTitle(title || fallbackTitle)

  const body = doc.body
  body.querySelectorAll(DROPPED_SELECTORS).forEach((el) => el.remove())

  // Drop reference-only sections (Parsoid wraps each heading + content in <section>).
  body.querySelectorAll('section').forEach((section) => {
    const heading = section.querySelector(':scope > h2, :scope > .mw-heading > h2')
    if (heading && DROPPED_SECTIONS.test(heading.textContent?.trim() ?? '')) section.remove()
  })

  // Neutralise anything executable.
  body.querySelectorAll('*').forEach((el) => {
    for (const attr of Array.from(el.attributes)) {
      if (attr.name.startsWith('on')) el.removeAttribute(attr.name)
      if ((attr.name === 'href' || attr.name === 'src') && /^\s*javascript:/i.test(attr.value)) el.removeAttribute(attr.name)
    }
    if (el.id?.startsWith('mw')) el.removeAttribute('id') // Parsoid node ids: noise
    el.removeAttribute('data-mw')
    el.removeAttribute('data-mw-i18n')
    el.removeAttribute('about')
  })

  const currentKey = normalizeTitle(title)
  body.querySelectorAll('a').forEach((a) => {
    const href = a.getAttribute('href')
    const target = articleTitleFromHref(href, a.getAttribute('rel'), a.getAttribute('class'))
    if (target && normalizeTitle(target) !== currentKey && !a.querySelector('img')) {
      a.setAttribute('data-wb-title', target)
      a.setAttribute('href', wikipediaUrl(target))
      a.removeAttribute('rel')
      a.removeAttribute('title')
      return
    }
    const fragment = href?.includes('#') ? href.split('#')[1] : null
    if (fragment && (href!.startsWith('#') || (target && normalizeTitle(target) === currentKey))) {
      a.setAttribute('data-wb-anchor', decodeURIComponent(fragment))
      a.setAttribute('href', `#${fragment}`)
      return
    }
    // Not playable: keep the text, lose the link.
    const span = doc.createElement('span')
    span.className = 'wb-dead'
    span.append(...Array.from(a.childNodes))
    a.replaceWith(span)
  })

  body.querySelectorAll('img').forEach((img) => {
    const src = img.getAttribute('src')
    if (src) img.setAttribute('src', absolutize(src))
    const srcset = img.getAttribute('srcset')
    if (srcset) {
      img.setAttribute(
        'srcset',
        srcset
          .split(',')
          .map((part) => absolutize(part.trim()))
          .join(', '),
      )
    }
    img.setAttribute('loading', 'lazy')
    img.setAttribute('decoding', 'async')
  })

  // Wide data tables scroll sideways on small screens. Floating boxes (infoboxes, sidebars)
  // must not be wrapped or they stop floating.
  body.querySelectorAll('table.wikitable').forEach((table) => {
    if (table.parentElement?.closest('table')) return
    const wrap = doc.createElement('div')
    wrap.className = 'wb-table-scroll'
    table.replaceWith(wrap)
    wrap.append(table)
  })

  const toc: TocEntry[] = []
  body.querySelectorAll('h2[id], h3[id]').forEach((h) => {
    const text = h.textContent?.trim()
    if (text) toc.push({ id: h.id, text, level: h.tagName === 'H2' ? 2 : 3 })
  })

  return { title, html: body.innerHTML, toc }
}

export class ArticleNotFoundError extends Error {}

const inflight = new Map<string, Promise<Article>>()

/** Fetches and processes an article. Concurrent requests for the same title share one fetch. */
export function fetchArticle(title: string): Promise<Article> {
  const key = normalizeTitle(title)
  const running = inflight.get(key)
  if (running) return running
  const promise = loadArticle(title).finally(() => inflight.delete(key))
  inflight.set(key, promise)
  return promise
}

async function loadArticle(title: string): Promise<Article> {
  const key = normalizeTitle(title)
  const cached = articleCache.get(key)
  if (cached) {
    // Refresh LRU position
    articleCache.delete(key)
    articleCache.set(key, cached)
    return cached
  }

  const url = `${WIKI}/api/rest_v1/page/html/${encodeURIComponent(displayTitle(title).replace(/ /g, '_'))}?redirect=true`
  let res: Response
  try {
    res = await fetchWithRetry(url)
  } catch (error) {
    if (error instanceof HttpError && error.status === 404) throw new ArticleNotFoundError(`"${displayTitle(title)}" doesn't exist on Wikipedia`)
    throw error
  }
  const article = processArticleHtml(await res.text(), title)

  articleCache.set(key, article)
  articleCache.set(normalizeTitle(article.title), article)
  while (articleCache.size > ARTICLE_CACHE_LIMIT) {
    articleCache.delete(articleCache.keys().next().value!)
  }
  return article
}

/** Warm the cache without surfacing errors. */
export function prefetchArticle(title: string) {
  if (!articleCache.has(normalizeTitle(title))) fetchArticle(title).catch(() => {})
}

/* ------------------------------------------------------------------ */
/* Summaries (for card-cell previews)                                  */
/* ------------------------------------------------------------------ */

export interface Summary {
  title: string
  description?: string
  extract: string
  thumbnail?: { source: string; width: number; height: number }
}

const summaryCache = new Map<string, Summary>()

export async function fetchSummary(title: string): Promise<Summary> {
  const key = normalizeTitle(title)
  const cached = summaryCache.get(key)
  if (cached) return cached
  const url = `${WIKI}/api/rest_v1/page/summary/${encodeURIComponent(displayTitle(title).replace(/ /g, '_'))}?redirect=true`
  const res = await fetchWithRetry(url)
  const data = (await res.json()) as Summary & { titles?: { normalized?: string } }
  const summary: Summary = {
    title: data.titles?.normalized ?? data.title ?? displayTitle(title),
    description: data.description,
    extract: data.extract ?? '',
    thumbnail: data.thumbnail,
  }
  summaryCache.set(key, summary)
  return summary
}
