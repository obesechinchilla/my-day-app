import { useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { useDraft } from '@/shared/lib/useDraft'
import { Button, showToast, TextArea } from '@/shared/ui'
import { createNote, deleteNote } from './data'

/** Text typed after the last save. Undoing a save must not overwrite it. */
let typedSinceSave = ''

export function QuickCapture({ onDone }: { onDone: () => void }) {
  const [text, setText, clearText] = useDraft('notes.capture', '')
  const [failed, setFailed] = useState(false)
  const saving = useRef(false)

  async function save() {
    if (!text.trim() || saving.current) return
    saving.current = true
    try {
      const note = await createNote(text)
      clearText('')
      typedSinceSave = ''
      showToast('Nota salva', {
        undo: async () => {
          await deleteNote(note.id)
          setText([text, typedSinceSave].filter(Boolean).join('\n\n'))
        },
      })
      onDone()
    } catch {
      setFailed(true)
    } finally {
      saving.current = false
    }
  }

  return (
    <form
      onSubmit={(e: FormEvent) => {
        e.preventDefault()
        void save()
      }}
    >
      <TextArea
        label="Nota"
        hideLabel
        data-autofocus
        placeholder="O que você quer lembrar?"
        value={text}
        error={failed ? 'Não foi possível salvar. O texto continua aqui, tente de novo.' : null}
        onChange={(e) => {
          typedSinceSave = e.target.value
          setText(e.target.value)
        }}
        onKeyDown={(e: KeyboardEvent) => {
          if (e.key !== 'Enter' || !(e.ctrlKey || e.metaKey)) return
          e.preventDefault()
          void save()
        }}
      />
      <Button type="submit" disabled={!text.trim()} className="mt-3 w-full">
        Salvar
      </Button>
    </form>
  )
}
