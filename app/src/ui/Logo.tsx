export function Logo({ size = 'md' }: { size?: 'sm' | 'md' }) {
  const px = size === 'sm' ? 20 : 24
  return (
    <span className={`logo logo--${size}`}>
      <svg width={px} height={px} viewBox="0 0 32 32" aria-hidden="true">
        <rect x="2" y="2" width="28" height="28" rx="5" fill="none" stroke="currentColor" strokeWidth="2.5" />
        <path d="M11.3 3v26M20.7 3v26M3 11.3h26M3 20.7h26" stroke="currentColor" strokeWidth="1.5" />
        <circle cx="7" cy="7" r="3.2" fill="var(--dauber)" />
        <circle cx="16" cy="16" r="3.2" fill="var(--dauber)" />
        <circle cx="25" cy="25" r="3.2" fill="var(--dauber)" />
      </svg>
      Wikibingo
    </span>
  )
}
