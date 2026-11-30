import { useEffect, useRef, type ReactNode } from 'react'
import { Icon } from './Icon'
import './Dialog.css'

interface DialogProps {
  title: ReactNode
  kicker?: ReactNode
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  size?: 'sm' | 'md' | 'lg'
  /** Disallow Esc/backdrop dismissal (e.g. while submitting). */
  locked?: boolean
  className?: string
}

/**
 * Modal built on the native <dialog> element, which gives us focus trapping,
 * Esc handling, inert background and top-layer stacking for free.
 */
export function Dialog({ title, kicker, onClose, children, footer, size = 'md', locked = false, className = '' }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const lockedRef = useRef(locked)
  const closeRef = useRef(onClose)

  useEffect(() => {
    lockedRef.current = locked
    closeRef.current = onClose
  })

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    const opener = document.activeElement as HTMLElement | null
    if (!dialog.open) dialog.showModal()
    // Start focus on the panel (not the close button) unless a field asks for it.
    const preferred = dialog.querySelector<HTMLElement>('[data-autofocus]')
    ;(preferred ?? panelRef.current)?.focus({ preventScroll: true })
    const onCancel = (e: Event) => {
      e.preventDefault()
      if (!lockedRef.current) closeRef.current()
    }
    dialog.addEventListener('cancel', onCancel)
    return () => {
      dialog.removeEventListener('cancel', onCancel)
      if (dialog.open) dialog.close()
      opener?.focus?.()
    }
  }, [])

  return (
    <dialog
      ref={ref}
      className={`dialog dialog--${size} ${className}`}
      onMouseDown={(e) => {
        // Backdrop click: the event target is the <dialog> itself, outside the panel.
        if (e.target === e.currentTarget && !lockedRef.current) onClose()
      }}
    >
      <div className="dialog__panel" ref={panelRef} tabIndex={-1}>
        <header className="dialog__header">
          <div>
            {kicker && <div className="label">{kicker}</div>}
            <h2 className="dialog__title">{title}</h2>
          </div>
          {!locked && (
            <button type="button" className="icon-btn dialog__close" onClick={onClose} aria-label="Close">
              <Icon name="close" />
            </button>
          )}
        </header>
        <div className="dialog__body">{children}</div>
        {footer && <footer className="dialog__footer">{footer}</footer>}
      </div>
    </dialog>
  )
}
