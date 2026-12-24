import { use, useEffect, useRef, type FocusEvent, type FormEvent } from 'react'
import { normalize } from '@/shared/lib/text'
import { useDraft } from '@/shared/lib/useDraft'
import { CloseIcon, PlusIcon, TextField } from '@/shared/ui'
import { addTag } from './data'
import { TagLooks, useTagLook } from './tagLooks'
import { TagSymbol } from './TagSymbol'

const MAX_SUGGESTIONS = 6
const CHIP = 'inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-full px-4 text-sm font-semibold'

interface TagEditorProps {
  noteId: string
  tags: string[]
  onChange: (tags: string[]) => void
}

export function TagEditor({ noteId, tags, onChange }: TagEditorProps) {
  const [text, setText, clearText] = useDraft(`notes.tag.${noteId}`, '')
  const known = use(TagLooks).map((tag) => tag.name)
  const look = useTagLook()

  const used = new Set(tags.map(normalize))
  const typed = normalize(text.replace(/^[#\s]+/, ''))
  const suggestions = known
    .filter((tag) => !used.has(normalize(tag)) && normalize(tag).includes(typed))
    .slice(0, MAX_SUGGESTIONS)

  function add(value: string) {
    clearText('')
    const next = addTag(tags, value)
    if (next.length > tags.length) onChange(next)
  }

  // Going back leaves the screen without leaving the field first.
  const leave = useRef(() => {})
  useEffect(() => {
    leave.current = () => {
      if (text.trim()) add(text)
    }
  })
  useEffect(() => () => leave.current(), [])

  return (
    <form
      onSubmit={(e: FormEvent) => {
        e.preventDefault()
        add(text)
      }}
      // Leaving the field keeps what was typed, except when going to a suggestion.
      onBlur={(e: FocusEvent<HTMLFormElement>) => {
        if (!e.currentTarget.contains(e.relatedTarget)) add(text)
      }}
    >
      <TextField
        label="Tags (opcional)"
        hint="Enter ou vírgula para adicionar"
        value={text}
        enterKeyHint="done"
        autoCapitalize="none"
        // Phone keyboards don't report the comma key, so look at the text.
        onChange={(e) => (e.target.value.includes(',') ? add(e.target.value) : setText(e.target.value))}
      />
      {tags.length > 0 && (
        <ul aria-label="Tags da nota" className="mt-3 flex flex-wrap gap-2">
          {tags.map((tag) => (
            <li key={tag} className="max-w-full">
              <button
                type="button"
                aria-label={`Remover tag ${tag}`}
                onClick={() => onChange(tags.filter((t) => t !== tag))}
                className={`${CHIP} ${look(tag).soft}`}
              >
                <TagSymbol icon={look(tag).icon} />
                <span className="truncate">{tag}</span>
                <CloseIcon size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {suggestions.length > 0 && (
        <div role="group" aria-label="Tags que você já usa" className="mt-3 flex flex-wrap gap-2">
          {suggestions.map((tag) => (
            <button
              key={tag}
              type="button"
              aria-label={`Adicionar tag ${tag}`}
              // Keeps focus in the field; otherwise leaving it would add the half-typed tag.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => add(tag)}
              className={`${CHIP} border-control text-ink border`}
            >
              {look(tag).icon ? <TagSymbol icon={look(tag).icon} /> : <PlusIcon size={16} />}
              <span className="truncate">{tag}</span>
            </button>
          ))}
        </div>
      )}
    </form>
  )
}
