import { useEffect, useId, useLayoutEffect, useRef, type ReactNode } from 'react'
import { ignoreTaps } from '@/shared/lib/tapGuard'
import { IconButton } from './Button'
import { FAILED_SAVE, failedInSheet } from './failedSave'
import { CloseIcon } from './icons'
import { keepFocus } from './keepFocus'

/**
 * Keeps the dialog over the part of the screen that is really visible. The iPhone keyboard covers
 * the page without resizing it, so anything fixed to the bottom would stay behind the keyboard.
 */
function followVisibleArea(dialog: HTMLDialogElement): () => void {
  const view = window.visualViewport
  if (!view) return () => {}
  const place = () => {
    // Zoomed in by the user: moving the panel would fight the gesture.
    if (Math.abs(view.scale - 1) > 0.01) return
    // Some iOS versions keep an old offset after the keyboard closes; the limit ignores it.
    const limit = Math.max(0, document.documentElement.clientHeight - view.height)
    dialog.style.top = `${Math.min(Math.max(0, view.offsetTop), limit)}px`
    dialog.style.height = `${view.height}px`
  }
  const resize = () => {
    place()
    const field = document.activeElement
    if (field !== dialog && dialog.contains(field)) field?.scrollIntoView({ block: 'nearest' })
  }
  place()
  view.addEventListener('resize', resize)
  view.addEventListener('scroll', place)
  return () => {
    view.removeEventListener('resize', resize)
    view.removeEventListener('scroll', place)
  }
}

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
  const failed = failedInSheet.use()
  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  })

  // Layout effect: runs inside the tap, so phones accept opening the keyboard.
  useLayoutEffect(() => {
    const dialog = ref.current!
    const opener = document.activeElement
    failedInSheet.set(false)
    dialog.showModal()
    const unfollow = followVisibleArea(dialog)
    const field = dialog.querySelector<HTMLElement>('[data-autofocus]')
    field?.focus()
    // A text left unfinished goes on from its end.
    if (field instanceof HTMLTextAreaElement) field.setSelectionRange(field.value.length, field.value.length)
    const cancel = (event: Event) => {
      if (event.target !== dialog) return
      event.preventDefault()
      close.current()
    }
    dialog.addEventListener('cancel', cancel)
    return () => {
      unfollow()
      dialog.removeEventListener('cancel', cancel)
      dialog.close()
      ignoreTaps()
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true })
      keepFocus()
    }
  }, [])

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onPointerDown={(e) => e.target === e.currentTarget && onClose()}
      onSubmitCapture={() => failedInSheet.set(false)}
      className="text-ink fixed inset-x-0 top-0 bottom-auto m-0 h-dvh max-h-none w-full max-w-none flex-col justify-end overflow-hidden bg-transparent open:flex sm:items-center sm:justify-center"
    >
      <div className="animate-rise bg-canvas max-h-[92%] w-full overflow-y-auto overscroll-contain rounded-t-3xl px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:max-w-lg sm:rounded-3xl">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 id={titleId} className="min-w-0 text-xl font-bold break-words">
            {title}
          </h2>
          <IconButton label="Fechar" icon={CloseIcon} onClick={onClose} className="-mr-2" />
        </div>
        {failed && (
          <p role="alert" className="text-danger mb-3 font-medium">
            {FAILED_SAVE}
          </p>
        )}
        {children}
      </div>
    </dialog>
  )
}
