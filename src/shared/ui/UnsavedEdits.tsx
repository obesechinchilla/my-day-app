import { useState } from 'react'

interface UnsavedEditsProps<T> {
  value: T
  /** What is saved. */
  saved: T
  onDiscard: () => void
  onRestore: (value: T) => void
}

const differs = (a: unknown, b: unknown) => JSON.stringify(a) !== JSON.stringify(b)

/**
 * Shown when a panel opens with edits left unsaved before, so they are not mistaken for what is saved.
 * The undo is here because a toast would be behind the panel.
 */
export function UnsavedEdits<T>({ value, saved, onDiscard, onRestore }: UnsavedEditsProps<T>) {
  const [wasRestored] = useState(() => differs(value, saved))
  const [discarded, setDiscarded] = useState<{ value: T } | null>(null)
  const isChanged = differs(value, saved)
  if (!wasRestored || (!isChanged && !discarded)) return null

  function act() {
    if (isChanged) {
      setDiscarded({ value })
      onDiscard()
    } else if (discarded) {
      setDiscarded(null)
      onRestore(discarded.value)
    }
  }

  return (
    <div className="border-control flex items-center justify-between gap-2 rounded-xl border pl-3.5">
      <p role="status" className="text-sm">
        {isChanged ? 'Alterações não salvas' : 'Alterações descartadas'}
      </p>
      <button type="button" className="min-h-11 px-3.5 text-sm font-bold underline underline-offset-4" onClick={act}>
        {isChanged ? 'Descartar alterações' : 'Desfazer'}
      </button>
    </div>
  )
}
