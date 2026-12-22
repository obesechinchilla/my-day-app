import { useEffect, useRef, useState, type FocusEvent } from 'react'
import { flushSync } from 'react-dom'
import { TextField } from '@/shared/ui'
import { findExercises } from './exercises'

/** Time for the click of a tap to arrive after the field loses focus. */
const TAP_MS = 100

/**
 * True while the focus is inside. Closing moves what is below, so when the focus leaves because of
 * a tap, it waits for the tap to end: otherwise the button would slip from under the finger.
 */
function useOpenWhileFocused() {
  const [open, setOpen] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const pressed = useRef(false)
  const leaving = useRef(false)

  function closeSoon() {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      flushSync(() => setOpen(false))
      // The field that has the focus now may have moved up with the page.
      const focused = document.activeElement
      if (focused instanceof HTMLInputElement && 'scrollIntoView' in focused) focused.scrollIntoView({ block: 'nearest' })
    }, TAP_MS)
  }

  useEffect(() => {
    if (!open) return
    const press = () => {
      pressed.current = true
    }
    const release = () => {
      pressed.current = false
      if (leaving.current) closeSoon()
    }
    document.addEventListener('pointerdown', press, true)
    document.addEventListener('pointerup', release, true)
    document.addEventListener('pointercancel', release, true)
    return () => {
      document.removeEventListener('pointerdown', press, true)
      document.removeEventListener('pointerup', release, true)
      document.removeEventListener('pointercancel', release, true)
      clearTimeout(timer.current)
      pressed.current = false
    }
  }, [open])

  const stayOpen = () => {
    leaving.current = false
    clearTimeout(timer.current)
    setOpen(true)
  }
  const onBlur = (event: FocusEvent<HTMLElement>) => {
    if (event.currentTarget.contains(event.relatedTarget)) return
    leaving.current = true
    if (!pressed.current) closeSoon()
  }
  return { open, area: { onFocus: stayOpen, onInput: stayOpen, onBlur } }
}

interface ExerciseNameFieldProps {
  value: string
  error?: string
  autoFocus: boolean
  /** Names already used, latest first. */
  own: string[]
  onChange: (name: string) => void
  onPick: (name: string) => void
}

/** Name of an exercise, with similar names below while it is being typed. Any text is accepted. */
export function ExerciseNameField({ value, error, autoFocus, own, onChange, onPick }: ExerciseNameFieldProps) {
  const { open, area } = useOpenWhileFocused()
  const names = open ? findExercises(value, own) : []
  return (
    <div {...area}>
      <TextField
        label="Exercício"
        placeholder="Ex.: Supino"
        enterKeyHint="done"
        autoFocus={autoFocus}
        value={value}
        error={error}
        onChange={(e) => onChange(e.target.value)}
      />
      {names.length > 0 && (
        <ul aria-label="Exercícios parecidos" className="mt-2 grid gap-1">
          {names.map((name) => (
            <li key={name}>
              <button
                type="button"
                className="bg-canvas flex min-h-11 w-full items-center rounded-xl px-3.5 py-2 text-left"
                onClick={() => onPick(name)}
              >
                <span className="min-w-0 break-words">{name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
