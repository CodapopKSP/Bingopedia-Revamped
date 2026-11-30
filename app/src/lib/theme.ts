import { useCallback, useEffect, useState } from 'react'

export type Theme = 'light' | 'dark'

const KEY = 'wb-theme'
const media = () => window.matchMedia('(prefers-color-scheme: dark)')

function currentTheme(): Theme {
  const explicit = document.documentElement.dataset.theme
  if (explicit === 'light' || explicit === 'dark') return explicit
  return media().matches ? 'dark' : 'light'
}

export function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState<Theme>(currentTheme)

  useEffect(() => {
    const mq = media()
    const onChange = () => setTheme(currentTheme())
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  const toggle = useCallback(() => {
    const next: Theme = currentTheme() === 'dark' ? 'light' : 'dark'
    document.documentElement.dataset.theme = next
    try {
      localStorage.setItem(KEY, next)
    } catch {
      /* private mode */
    }
    const meta = document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')
    meta.forEach((m) => (m.content = next === 'dark' ? '#171612' : '#f3efe4'))
    setTheme(next)
  }, [])

  return [theme, toggle]
}
