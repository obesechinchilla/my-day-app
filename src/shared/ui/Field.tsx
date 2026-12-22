import { useId, type FocusEvent, type InputHTMLAttributes, type KeyboardEvent, type Ref, type TextareaHTMLAttributes } from 'react'

interface Common {
  label: string
  /** Keeps the label for screen readers only. */
  hideLabel?: boolean
  hint?: string
  error?: string | null
}

/** 16px text or larger: iPhones zoom the page on smaller fields. */
const CONTROL =
  'w-full min-w-0 rounded-xl border border-control bg-surface px-[14px] text-base text-ink placeholder:text-muted aria-invalid:border-danger'

function useField({ label, hideLabel, hint, error }: Common) {
  const id = useId()
  const messageId = `${id}-message`
  const message = error ?? hint
  return {
    control: { id, 'aria-invalid': error ? true : undefined, 'aria-describedby': message ? messageId : undefined },
    labelNode: (
      <label htmlFor={id} className={hideLabel ? 'sr-only' : 'mb-1.5 block text-sm font-semibold'}>
        {label}
      </label>
    ),
    messageNode: message && (
      <p id={messageId} role={error ? 'alert' : undefined} className={`mt-1.5 text-sm ${error ? 'text-danger' : 'text-muted'}`}>
        {message}
      </p>
    ),
  }
}

type TextFieldProps = Common & InputHTMLAttributes<HTMLInputElement> & { ref?: Ref<HTMLInputElement> }

/** Typing replaces a number that was already there. Without it, 5 typed over 4 portions becomes 45. */
const isNumber = (inputMode?: string) => inputMode === 'numeric' || inputMode === 'decimal'

export function TextField({ label, hideLabel, hint, error, className = '', onFocus, onKeyDown, ...rest }: TextFieldProps) {
  const f = useField({ label, hideLabel, hint, error })
  function focus(event: FocusEvent<HTMLInputElement>) {
    if (isNumber(rest.inputMode)) event.target.select()
    onFocus?.(event)
  }
  function keyDown(event: KeyboardEvent<HTMLInputElement>) {
    // Results are already on screen: the search key only puts the keyboard away.
    if (rest.type === 'search' && event.key === 'Enter') event.currentTarget.blur()
    onKeyDown?.(event)
  }
  return (
    <div className={`min-w-0 ${className}`}>
      {f.labelNode}
      <input {...f.control} autoComplete="off" {...rest} onFocus={focus} onKeyDown={keyDown} className={`${CONTROL} h-12`} />
      {f.messageNode}
    </div>
  )
}

type TextAreaProps = Common & TextareaHTMLAttributes<HTMLTextAreaElement> & { ref?: Ref<HTMLTextAreaElement> }

export function TextArea({ label, hideLabel, hint, error, className = '', ...rest }: TextAreaProps) {
  const f = useField({ label, hideLabel, hint, error })
  return (
    <div className={`min-w-0 ${className}`}>
      {f.labelNode}
      <textarea rows={5} {...f.control} {...rest} className={`${CONTROL} block resize-y py-3 leading-relaxed`} />
      {f.messageNode}
    </div>
  )
}
