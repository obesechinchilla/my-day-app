import { useEffect, useId, useLayoutEffect, useRef, type ReactNode } from 'react'
import { IconButton } from './Button'
import { CloseIcon } from './icons'

interface SheetProps {
  title: string
  onClose: () => void
  children: ReactNode
}

/**
 * Modal panel: slides from the bottom on phones, centred on larger screens.
 * Render it only while open: `{open && <Sheet ...>}`.
 * Focus goes to the element marked `data-autofocus`, and returns to the opener on close.
 * Esc, the Android back gesture and a tap outside close it, so keep drafts (`useDraft`).
 */
export function Sheet({ title, onClose, children }: SheetProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  })

  // Layout effect: runs inside the tap, so phones accept opening the keyboard.
  useLayoutEffect(() => {
    const dialog = ref.current!
    const opener = document.activeElement
    dialog.showModal()
    dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    const cancel = (event: Event) => {
      if (event.target !== dialog) return
      event.preventDefault()
      close.current()
    }
    dialog.addEventListener('cancel', cancel)
    return () => {
      dialog.removeEventListener('cancel', cancel)
      dialog.close()
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true })
    }
  }, [])

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onPointerDown={(e) => e.target === e.currentTarget && onClose()}
      className="animate-rise bg-canvas text-ink fixed inset-x-0 top-auto bottom-0 m-0 max-h-[92dvh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-3xl sm:inset-0 sm:m-auto sm:h-fit sm:max-w-lg sm:rounded-3xl"
    >
      <div className="px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 id={titleId} className="min-w-0 text-xl font-bold break-words">
            {title}
          </h2>
          <IconButton label="Fechar" icon={CloseIcon} onClick={onClose} className="-mr-2" />
        </div>
        {children}
      </div>
    </dialog>
  )
}
