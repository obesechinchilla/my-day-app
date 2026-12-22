import { useEffect } from 'react'
import { createStore } from '@/shared/lib/store'

interface Toast {
  id: number
  message: string
  undo?: () => unknown
}

const store = createStore<Toast | null>(null)
let nextId = 1

/** Short message near the bottom. With `undo`, shows "Desfazer" for longer. */
export function showToast(message: string, options: { undo?: () => unknown } = {}) {
  store.set({ id: nextId++, message, undo: options.undo })
}

export function ToastHost() {
  const toast = store.use()

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => store.set(null), toast.undo ? 8000 : 3500)
    return () => clearTimeout(timer)
  }, [toast])

  return (
    <div
      role="status"
      className="pointer-events-none fixed right-20 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] left-3 z-30 flex md:right-auto md:bottom-6 md:left-28"
    >
      {toast && (
        <div key={toast.id} className="animate-rise bg-ink text-canvas pointer-events-auto flex min-h-14 max-w-md items-center gap-1 rounded-2xl py-1 pr-1.5 pl-4 shadow-lg">
          <span className="line-clamp-2 min-w-0 py-2 pr-2 text-sm font-medium break-words">{toast.message}</span>
          {toast.undo && (
            <button
              type="button"
              className="min-h-11 shrink-0 rounded-xl px-3 font-bold underline underline-offset-4"
              onClick={async () => {
                store.set(null)
                await toast.undo?.()
              }}
            >
              Desfazer
            </button>
          )}
        </div>
      )}
    </div>
  )
}
