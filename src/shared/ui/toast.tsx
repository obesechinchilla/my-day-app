import { useEffect } from 'react'
import { createStore } from '@/shared/lib/store'

interface Toast {
  id: number
  message: string
  undo?: () => unknown
  waits?: boolean
  group?: string
  at: number
}

const store = createStore<Toast[]>([])
let nextId = 1

/** Short message near the bottom. With `undo`, shows "Desfazer" for longer. With `waits`, also stays until an open panel closes.
 * A message takes the place of the earlier one of its `group`, for quick repeated actions that can also be undone on screen. */
export function showToast(message: string, options: { undo?: () => unknown; waits?: boolean; group?: string } = {}) {
  // One earlier message stays while it still offers an undo, so a new action never takes it away.
  // So does one that waits for a panel to close, which is when most new messages come.
  const earlier = store.get().filter((t) => !(options.group && t.group === options.group))
  const [undo, waiting] = [earlier.findLast((t) => t.undo), earlier.findLast((t) => t.waits)]
  store.set([...earlier.filter((t) => t === undo || t === waiting), { id: nextId++, message, ...options, at: Date.now() }])
}

/** For when an earlier undo no longer makes sense, e.g. after saving or replacing everything. */
export const clearToasts = () => store.set([])

const remove = (id: number) => store.set(store.get().filter((t) => t.id !== id))

const CHECK_MS = 500

function ToastItem({ toast: { id, message, undo, waits }, latest }: { toast: Toast; latest: boolean }) {
  useEffect(() => {
    const time = undo ? 8000 : 3500
    if (!undo && !waits) {
      const timer = setTimeout(() => remove(id), time)
      return () => clearTimeout(timer)
    }
    // An open panel covers what is behind it: the time only counts from when the message can be reached.
    let left = time
    const timer = setInterval(() => {
      left = document.querySelector('dialog[open]') ? time : left - CHECK_MS
      if (left <= 0) remove(id)
    }, CHECK_MS)
    return () => clearInterval(timer)
  }, [id, undo, waits])

  return (
    <div className="animate-rise bg-ink text-canvas pointer-events-auto flex min-h-14 max-w-md flex-wrap items-center justify-end gap-x-1 rounded-2xl py-1 pr-1.5 pl-4 shadow-lg">
      {/* With very large text, "Desfazer" goes to its own line instead of off the screen. */}
      <span className="min-w-20 grow basis-20 py-2 pr-2 text-sm font-medium">
        {/* The padding stays outside, or part of a fourth line would show in it. */}
        <span className="line-clamp-3 break-words">{message}</span>
      </span>
      {undo && (
        <button
          type="button"
          data-keep-page
          aria-label={latest ? undefined : `Desfazer: ${message}`}
          className="min-h-11 shrink-0 rounded-xl px-3 font-bold underline underline-offset-4"
          onClick={async () => {
            remove(id)
            await undo()
          }}
        >
          Desfazer
        </button>
      )}
    </div>
  )
}

/** On another screen, two undos would cover it: only the last one goes along, plus any shown with it. */
function dropEarlier() {
  const toasts = store.get()
  const newest = toasts.findLast((t) => t.undo)?.at ?? 0
  if (toasts.some((t) => newest - t.at > 1000)) store.set(toasts.filter((t) => newest - t.at <= 1000))
}

export function ToastHost() {
  const toasts = store.use()
  useEffect(() => {
    window.addEventListener('hashchange', dropEarlier)
    return () => window.removeEventListener('hashchange', dropEarlier)
  }, [])
  return (
    <div
      role="status"
      // Reads only the new message, not the one still on screen.
      aria-atomic="false"
      className="pointer-events-none fixed right-3 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] left-3 z-30 flex flex-col items-start gap-2 md:right-auto md:bottom-6 md:left-28"
    >
      {toasts.map((toast, i) => (
        <ToastItem key={toast.id} toast={toast} latest={i === toasts.length - 1} />
      ))}
    </div>
  )
}
