import { useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { normalize } from '@/shared/lib/text'
import { useDraft } from '@/shared/lib/useDraft'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { Button, showToast, TextArea, TextField } from '@/shared/ui'
import { addTag, collectTags, createNote, deleteNote, getNote, listNotes, noteText } from './data'

const MAX_SUGGESTIONS = 8

export function QuickCapture({ onDone }: { onDone: () => void }) {
  const [title, setTitle, clearTitle] = useDraft('notes.capture.title', '')
  const [text, setText, clearText] = useDraft('notes.capture', '')
  const [tags, setTags, clearTags] = useDraft('notes.capture.tags', '')
  const [failed, setFailed] = useState(false)
  const saving = useRef(false)
  const notes = useLiveQuery(listNotes)
  const isEmpty = !text.trim() && !title.trim()

  const chosen = addTag([], tags)
  const used = new Set(chosen.map(normalize))
  const suggestions = collectTags(notes ?? []).filter((tag) => !used.has(normalize(tag))).slice(0, MAX_SUGGESTIONS)

  async function undoSave(id: string) {
    // The note may have been opened and edited in the meantime.
    const saved = await getNote(id)
    if (!saved) return
    if (saved.secret) return showToast('Esta nota foi travada. Para excluir, abra a nota.')
    await deleteNote(id)
    // What was typed since then stays: a title that has no place goes with the text.
    let kept = ''
    setTitle((now) => {
      if (now.trim()) kept = saved.title
      return now.trim() ? now : saved.title
    })
    setText((now) => [noteText({ title: kept, body: saved.body }), now].filter(Boolean).join('\n\n'))
    setTags((now) => addTag(saved.tags, now).join(', '))
  }

  async function save() {
    if (isEmpty || saving.current) return
    saving.current = true
    try {
      const note = await createNote(text, { title, tags: chosen })
      clearTitle('')
      clearText('')
      clearTags('')
      showToast('Nota salva', { undo: () => undoSave(note.id) })
      onDone()
    } catch {
      setFailed(true)
    } finally {
      saving.current = false
    }
  }

  return (
    <form
      className="grid gap-2"
      onSubmit={(e: FormEvent) => {
        e.preventDefault()
        void save()
      }}
      onKeyDown={(e: KeyboardEvent) => {
        if (e.key !== 'Enter' || !(e.ctrlKey || e.metaKey)) return
        e.preventDefault()
        void save()
      }}
    >
      <TextField label="Título (opcional)" hideLabel placeholder="Título (opcional)" value={title} enterKeyHint="done" onChange={(e) => setTitle(e.target.value)} />
      <TextArea
        label="Nota"
        hideLabel
        data-autofocus
        rows={4}
        placeholder="O que você quer lembrar?"
        value={text}
        error={failed ? 'Não foi possível salvar. O texto continua aqui, tente de novo.' : null}
        onChange={(e) => setText(e.target.value)}
      />
      <TextField
        label="Tags (opcional), separadas por vírgula"
        hideLabel
        placeholder="Tags, separadas por vírgula"
        autoCapitalize="none"
        enterKeyHint="done"
        value={tags}
        onChange={(e) => setTags(e.target.value)}
      />
      {suggestions.length > 0 && (
        <div role="group" aria-label="Tags que você já usa" className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1">
          {suggestions.map((tag) => (
            <button
              key={tag}
              type="button"
              aria-label={`Adicionar tag ${tag}`}
              // Keeps the keyboard open.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setTags(`${[...chosen, tag].join(', ')}, `)}
              className="bg-notes text-notes-ink min-h-11 max-w-60 shrink-0 truncate rounded-full px-4 text-sm font-semibold"
            >
              {tag}
            </button>
          ))}
        </div>
      )}
      <Button type="submit" disabled={isEmpty}>
        Salvar
      </Button>
    </form>
  )
}
