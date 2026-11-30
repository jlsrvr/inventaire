import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

export function Dialog({
  labelledBy,
  onClose,
  children,
}: {
  labelledBy: string
  onClose: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [focusedBeforeChildAutoFocus] = useState(() => document.activeElement as HTMLElement | null)
  const onCloseRef = useRef(onClose)
  useLayoutEffect(() => {
    onCloseRef.current = onClose
  })

  useEffect(() => {
    const node = ref.current
    const aChildAlreadyHasFocus = node?.contains(document.activeElement) ?? false
    if (node && !aChildAlreadyHasFocus) {
      node.querySelector<HTMLElement>(FOCUSABLE)?.focus()
    }

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault()
        onCloseRef.current()
        return
      }
      if (e.key !== 'Tab' || !node) return
      const focusable = [...node.querySelectorAll<HTMLElement>(FOCUSABLE)]
      if (focusable.length === 0) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      focusedBeforeChildAutoFocus?.focus?.()
    }
  }, [focusedBeforeChildAutoFocus])

  function closeOnBackdropTap(e: MouseEvent<HTMLDivElement>) {
    const tappedBackdropNotSheet = e.target === e.currentTarget
    if (tappedBackdropNotSheet) onCloseRef.current()
  }

  return (
    <div
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-labelledby={labelledBy}
      className="fixed inset-0 flex items-end justify-center bg-text/50"
      onClick={closeOnBackdropTap}
    >
      {children}
    </div>
  )
}
