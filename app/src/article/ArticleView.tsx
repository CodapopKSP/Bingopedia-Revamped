import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { normalizeTitle } from '../lib/titles'
import { wikipediaUrl, type Article, type TocEntry } from '../lib/wiki'
import { Icon } from '../ui/Icon'
import './ArticleView.css'
import './wiki.css'

interface ArticleViewProps {
  article: Article | null
  pending: string | null
  error: { title: string; message: string; fatal: boolean } | null
  /** False once the game is over: links stop counting. */
  interactive: boolean
  visited: string[]
  onNavigate: (title: string) => void
  onRetry: () => void
  onDismissError: () => void
  /** Rendered at the start of the sticky toolbar (mobile game controls). */
  toolbarStart?: ReactNode
}

/** The article HTML never re-renders unless the article itself changes. */
const WikiBody = memo(function WikiBody({ html }: { html: string }) {
  return <div className="wiki" dangerouslySetInnerHTML={{ __html: html }} />
})

export function ArticleView({
  article,
  pending,
  error,
  interactive,
  visited,
  onNavigate,
  onRetry,
  onDismissError,
  toolbarStart,
}: ArticleViewProps) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const [titleHidden, setTitleHidden] = useState(false)

  // New article: back to the top.
  useLayoutEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 })
  }, [article?.title])

  // Clear the "clicked" highlight if a navigation fails or is ignored.
  useEffect(() => {
    if (!pending) scrollRef.current?.querySelectorAll('a.is-pending').forEach((a) => a.classList.remove('is-pending'))
  }, [pending])

  // Mark links to pages already on your trail, so loops are easy to spot.
  useEffect(() => {
    const root = scrollRef.current
    if (!root) return
    const seen = new Set(visited.map(normalizeTitle))
    root.querySelectorAll<HTMLAnchorElement>('a[data-wb-title]').forEach((a) => {
      a.classList.toggle('is-visited', seen.has(normalizeTitle(a.dataset.wbTitle)))
    })
  }, [visited, article])

  // Show the compact title in the toolbar once the big one scrolls away.
  useEffect(() => {
    const el = titleRef.current
    const root = scrollRef.current
    if (!el || !root) return
    const io = new IntersectionObserver(([entry]) => setTitleHidden(!entry.isIntersecting), {
      root,
      rootMargin: '-48px 0px 0px 0px',
    })
    io.observe(el)
    return () => io.disconnect()
  }, [article?.title])

  const scrollToId = useCallback((id: string) => {
    const root = scrollRef.current
    const target = root?.querySelector(`[id="${CSS.escape(id)}"]`)
    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [])

  const handleClick = (e: React.MouseEvent) => {
    // Modified clicks open Wikipedia in a new tab as usual.
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    const target = e.target as HTMLElement
    if (!target.closest('.wiki')) return
    const anchor = target.closest<HTMLAnchorElement>('a[data-wb-anchor]')
    if (anchor) {
      e.preventDefault()
      scrollToId(anchor.dataset.wbAnchor!)
      return
    }
    const link = target.closest<HTMLAnchorElement>('a[data-wb-title]')
    if (!link) {
      if (target.closest('a')) e.preventDefault()
      return
    }
    e.preventDefault()
    if (!interactive || pending) return
    link.classList.add('is-pending')
    onNavigate(link.dataset.wbTitle!)
  }

  const title = article?.title ?? pending ?? ''
  const fatal = error?.fatal

  return (
    <section className={`reader ${pending ? 'reader--pending' : ''} ${interactive ? '' : 'reader--locked'}`} aria-busy={Boolean(pending)}>
      <div className="reader__progress" aria-hidden="true" />

      <div className="reader__scroll" ref={scrollRef} onClick={handleClick}>
        <div className={`reader__bar ${titleHidden || toolbarStart ? 'is-solid' : ''}`}>
          <div className="reader__bar-inner">
          {toolbarStart}
          <span className={`reader__bar-title ${titleHidden ? 'is-shown' : ''}`} aria-hidden={!titleHidden}>
            {article?.title}
          </span>
          <div className="reader__bar-actions">
            {article && article.toc.length > 0 && (
              <TocButton key={article.title} toc={article.toc} onSelect={scrollToId} scrollRoot={scrollRef} />
            )}
            {article && (
              <a
                className="icon-btn"
                href={wikipediaUrl(article.title)}
                target="_blank"
                rel="noreferrer"
                title="Open on Wikipedia"
                aria-label="Open on Wikipedia in a new tab"
              >
                <Icon name="external" size={18} />
              </a>
            )}
          </div>
          </div>
        </div>

        {error && !fatal && (
          <div className="reader__notice" role="alert">
            <p>
              Couldn’t open <strong>{error.title}</strong>. That click didn’t count.
            </p>
            <div className="reader__notice-actions">
              <button type="button" className="btn btn--sm" onClick={onRetry}>
                Retry
              </button>
              <button type="button" className="icon-btn" onClick={onDismissError} aria-label="Dismiss">
                <Icon name="close" size={16} />
              </button>
            </div>
          </div>
        )}

        {fatal ? (
          <div className="reader__empty" role="alert">
            <h2>Couldn’t load {error.title}</h2>
            <p>The timer hasn’t started.</p>
            <button type="button" className="btn btn--primary" onClick={onRetry} disabled={Boolean(pending)}>
              <Icon name="refresh" size={16} /> Retry
            </button>
          </div>
        ) : !article ? (
          <div className="reader__skeleton" aria-label="Loading article">
            <h1 className="reader__title">{title}</h1>
            {Array.from({ length: 9 }, (_, i) => (
              <span key={i} className="reader__skeleton-line" style={{ width: `${92 - ((i * 37) % 30)}%` }} />
            ))}
          </div>
        ) : (
          <article className="reader__article" lang="en">
            <header className="reader__head">
              <p className="label">From Wikipedia</p>
              <h1 className="reader__title" ref={titleRef}>
                {article.title}
              </h1>
            </header>
            <WikiBody html={article.html} />
          </article>
        )}
      </div>
    </section>
  )
}

/** The section heading currently at the top of the reading area. */
function currentSection(toc: TocEntry[], root: HTMLElement | null): string | null {
  if (!root) return null
  const top = root.getBoundingClientRect().top + 80
  let current: string | null = null
  for (const entry of toc) {
    const el = root.querySelector(`[id="${CSS.escape(entry.id)}"]`)
    if (el && el.getBoundingClientRect().top <= top) current = entry.id
  }
  return current
}

function TocButton({
  toc,
  onSelect,
  scrollRoot,
}: {
  toc: TocEntry[]
  onSelect: (id: string) => void
  scrollRoot: React.RefObject<HTMLDivElement | null>
}) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [activeId, setActiveId] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div className="toc" ref={wrapRef}>
      <button
        type="button"
        className={`icon-btn ${open ? 'is-active' : ''}`}
        aria-expanded={open}
        aria-haspopup="true"
        onClick={(e) => {
          e.stopPropagation()
          if (!open) setActiveId(currentSection(toc, scrollRoot.current))
          setOpen(!open)
        }}
        title="Contents"
        aria-label="Table of contents"
      >
        <Icon name="list" size={18} />
      </button>
      {open && (
        <nav className="toc__panel" aria-label="Contents">
          <p className="label toc__label">Contents</p>
          <ol>
            <li>
              <button
                type="button"
                className={`toc__item ${activeId === null ? 'is-active' : ''}`}
                onClick={(e) => {
                  e.stopPropagation()
                  scrollRoot.current?.scrollTo({ top: 0, behavior: 'smooth' })
                  setOpen(false)
                }}
              >
                (Top)
              </button>
            </li>
            {toc.map((entry) => (
              <li key={entry.id} className={entry.level === 3 ? 'toc__sub' : ''}>
                <button
                  type="button"
                  className={`toc__item ${activeId === entry.id ? 'is-active' : ''}`}
                  onClick={(e) => {
                    e.stopPropagation()
                    onSelect(entry.id)
                    setOpen(false)
                  }}
                >
                  {entry.text}
                </button>
              </li>
            ))}
          </ol>
        </nav>
      )}
    </div>
  )
}
