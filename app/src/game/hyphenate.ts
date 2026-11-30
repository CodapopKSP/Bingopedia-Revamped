const SHY = '­'
const VOWEL = /[aeiouyàáâäãåæèéêëìíîïòóôöõøùúûüāēīōū]/i
const LETTER = /\p{L}/u

/**
 * Inserts soft hyphens into long words at rough syllable boundaries, so narrow card squares
 * break "Contempo-rary" rather than "Contempora/ry". Browsers only show the hyphen if they
 * actually break there. CSS `hyphens: auto` isn't available everywhere (e.g. Chrome on Linux).
 *
 * Heuristic: break before a consonant that starts a new vowel group (V|CV), or between a pair
 * of consonants (VC|CV), keeping at least 3 letters on each side.
 */
export function softHyphenate(text: string, minWord = 9): string {
  return text.replace(/\p{L}+/gu, (word) => {
    if (word.length < minWord) return word
    const breaks: number[] = []
    for (let i = 3; i <= word.length - 3; i++) {
      const [a, b, c] = [word[i - 1], word[i], word[i + 1]]
      if (!LETTER.test(a) || !c) continue
      const vowelBefore = VOWEL.test(a)
      // V|CV
      if (vowelBefore && !VOWEL.test(b) && VOWEL.test(c)) breaks.push(i)
      // VC|CV (but keep common digraphs together)
      else if (!vowelBefore && !VOWEL.test(b) && VOWEL.test(c) && i >= 2 && VOWEL.test(word[i - 2]) && !/^(ch|sh|th|ph|ck|ng|qu|wh)$/i.test(a + b)) breaks.push(i)
    }
    if (!breaks.length) return word
    let out = ''
    let prev = 0
    for (const at of breaks) {
      if (at - prev < 2) continue
      out += word.slice(prev, at) + SHY
      prev = at
    }
    return out + word.slice(prev)
  })
}
