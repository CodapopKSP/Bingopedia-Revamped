import { describe, expect, it } from 'vitest'
import { articleTitleFromHref, processArticleHtml } from './wiki'
import { displayTitle, normalizeTitle, storedTitle, stripFound, withFoundTag } from './titles'

describe('titles', () => {
  it('normalizes for comparison', () => {
    expect(normalizeTitle('New York  City')).toBe('new_york_city')
    expect(normalizeTitle('[Found] New_York_City')).toBe('new_york_city')
    expect(normalizeTitle(null)).toBe('')
  })

  it('round-trips found tags and stored form', () => {
    expect(withFoundTag('Lake Victoria')).toBe('[Found] Lake Victoria')
    expect(stripFound(withFoundTag('X'))).toBe('X')
    expect(storedTitle('Lake Victoria')).toBe('Lake_Victoria')
    expect(displayTitle('[Found] Lake_Victoria')).toBe('Lake Victoria')
  })
})

describe('articleTitleFromHref', () => {
  const link = (href: string, cls: string | null = null) => articleTitleFromHref(href, 'mw:WikiLink', cls)

  it('accepts ordinary article links', () => {
    expect(link('./Lake_Victoria')).toBe('Lake Victoria')
    expect(link('./Uganda#Economy')).toBe('Uganda')
    expect(link('./Caf%C3%A9')).toBe('Café')
    expect(link('./X-Men_Origins:_Wolverine')).toBe('X-Men Origins: Wolverine')
  })

  it('rejects red links to pages that do not exist', () => {
    expect(link('./Kibuga?action=edit&redlink=1', 'new')).toBeNull()
  })

  it('rejects non-article namespaces', () => {
    for (const href of ['./File:Map.png', './Category:Cities', './Help:IPA', './Portal:Africa', './Special:BookSources', './Talk:Uganda', './Template_talk:Infobox']) {
      expect(link(href)).toBeNull()
    }
  })

  it('rejects external and interwiki links', () => {
    expect(articleTitleFromHref('https://example.com', null, 'external')).toBeNull()
    expect(articleTitleFromHref('https://commons.wikimedia.org/wiki/Kampala', 'mw:WikiLink/Interwiki', 'extiw')).toBeNull()
  })
})

describe('processArticleHtml', () => {
  const html = `<!DOCTYPE html><html><head><title>Kampala</title>
    <link rel="dc:isVersionOf" href="//en.wikipedia.org/wiki/Kampala"/></head><body>
    <section data-mw-section-id="0">
      <p>Kampala is the capital of <a rel="mw:WikiLink" href="./Uganda" title="Uganda">Uganda</a>
        near <a rel="mw:WikiLink" href="./Kibuga?action=edit&amp;redlink=1" class="new">Kibuga</a>.<sup class="mw-ref reference"><a href="#cite_note-1">[1]</a></sup>
        See <a rel="mw:WikiLink" href="./Kampala#History">history</a>.
        <a href="https://example.com" onclick="alert(1)">ext</a></p>
      <figure typeof="mw:File/Thumb"><a href="./File:Pic.jpg"><img src="//upload.wikimedia.org/pic.jpg" srcset="//upload.wikimedia.org/pic2.jpg 2x"/></a></figure>
      <script>alert(1)</script>
    </section>
    <section data-mw-section-id="1"><h2 id="History">History</h2><p>Old.</p>
      <section data-mw-section-id="2"><h3 id="Colonial_era">Colonial era</h3><p>…</p></section></section>
    <section data-mw-section-id="3"><h2 id="References">References</h2><ol class="references"><li>ref</li></ol></section>
    <table class="wikitable"><tr><td>x</td></tr></table>
    <table class="infobox"><tr><td>y</td></tr></table>
  </body></html>`

  const article = processArticleHtml(html, 'kampala')
  const doc = new DOMParser().parseFromString(article.html, 'text/html')

  it('uses the canonical title from the document', () => {
    expect(article.title).toBe('Kampala')
  })

  it('marks playable links and unwraps the rest', () => {
    expect(doc.querySelector('a[data-wb-title]')?.getAttribute('data-wb-title')).toBe('Uganda')
    expect(doc.querySelectorAll('a[data-wb-title]')).toHaveLength(1)
    expect(doc.body.textContent).toContain('Kibuga')
    expect(doc.querySelector('a[href="https://example.com"]')).toBeNull()
  })

  it('turns same-page links into anchors', () => {
    expect(doc.querySelector('a[data-wb-anchor]')?.getAttribute('data-wb-anchor')).toBe('History')
  })

  it('removes scripts, handlers, citations and reference sections', () => {
    expect(article.html).not.toContain('<script')
    expect(article.html).not.toContain('onclick')
    expect(article.html).not.toContain('[1]')
    expect(article.html).not.toContain('References')
  })

  it('makes media URLs absolute and images non-clickable', () => {
    const img = doc.querySelector('img')!
    expect(img.getAttribute('src')).toBe('https://upload.wikimedia.org/pic.jpg')
    expect(img.getAttribute('srcset')).toBe('https://upload.wikimedia.org/pic2.jpg 2x')
    expect(img.closest('a')).toBeNull()
  })

  it('builds the table of contents from section headings', () => {
    expect(article.toc).toEqual([
      { id: 'History', text: 'History', level: 2 },
      { id: 'Colonial_era', text: 'Colonial era', level: 3 },
    ])
  })

  it('wraps data tables for horizontal scrolling but leaves floating boxes alone', () => {
    expect(doc.querySelector('.wb-table-scroll > table.wikitable')).not.toBeNull()
    expect(doc.querySelector('.wb-table-scroll > table.infobox')).toBeNull()
  })
})
