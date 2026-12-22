import { useEffect, useRef, useState } from 'react'
import type { Note } from '@/shared/db'
import { Link, navigate } from '@/shared/lib/router'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { useToday } from '@/shared/lib/useToday'
import { EmptyState, IconButton, PageHeader, ShareIcon, showToast, TextArea, TextField, TrashIcon } from '@/shared/ui'
import { deleteNote, getNote, noteText, updateNote, type NoteChanges } from './data'
import { formatInstant } from './formatInstant'
import { TagEditor } from './TagEditor'

export function NoteEditor({ id }: { id: string }) {
  const note = useLiveQuery(() => getNote(id), id)
  if (note) return <Editor note={note} />
  return (
    <>
      <PageHeader title="Nota" back="/notas" />
      {note === null && (
        <EmptyState title="Esta nota não está mais aqui">
          <Link to="/notas" className="text-ink inline-flex min-h-11 items-center font-bold underline">
            Ver todas as notas
          </Link>
        </EmptyState>
      )}
    </>
  )
}

/**
 * Writes to the database on every change: nothing waits in a timer, so closing the app loses nothing
 * and only what was typed here is sent, so a note open in two places keeps both changes.
 */
function Editor({ note }: { note: Note }) {
  const today = useToday()
  // A field typed in is shown from here, not from `note`, so saving never moves the cursor.
  const [typed, setTyped] = useState<NoteChanges>({})
  const fields = { title: note.title, body: note.body, tags: note.tags, ...typed }
  /** Goes along with the next save. */
  const unsaved = useRef<NoteChanges>({})
  const [status, setStatus] = useState<'untouched' | 'saved' | 'failed'>('untouched')

  function change(changes: NoteChanges) {
    setTyped({ ...typed, ...changes })
    const sent = { ...unsaved.current, ...changes }
    updateNote(note.id, sent).then(
      () => {
        // Only what went along: another field may have failed meanwhile.
        for (const field of Object.keys(sent) as (keyof NoteChanges)[]) delete unsaved.current[field]
        setStatus('saved')
      },
      () => {
        unsaved.current = { ...unsaved.current, ...sent }
        setStatus('failed')
      },
    )
  }

  // Coming back to the app shows what was saved meanwhile in another window, before more is typed over it.
  useEffect(() => {
    const forget = () => {
      if (document.visibilityState === 'hidden' && !Object.keys(unsaved.current).length) setTyped({})
    }
    document.addEventListener('visibilitychange', forget)
    return () => document.removeEventListener('visibilitychange', forget)
  }, [])

  async function remove() {
    navigate('/notas', { replace: true })
    const undo = await deleteNote(note.id)
    if (undo) showToast('Nota excluída', { undo })
  }

  /** The phone's own share sheet, or the clipboard where there is none. */
  async function send() {
    const text = noteText(fields)
    try {
      if (typeof navigator.share === 'function') return await navigator.share({ text })
      await navigator.clipboard.writeText(text)
      showToast('Nota copiada')
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      showToast('Não deu para compartilhar. Selecione o texto e copie.')
    }
  }

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Nota" back="/notas">
        {noteText(fields) !== '' && <IconButton label="Compartilhar nota" icon={ShareIcon} onClick={send} />}
        <IconButton label="Excluir nota" icon={TrashIcon} onClick={remove} className="-mr-2" />
      </PageHeader>
      <div className="grid gap-4">
        <TextField
          label="Título (opcional)"
          value={fields.title}
          enterKeyHint="done"
          onChange={(e) => change({ title: e.target.value })}
        />
        <div>
          <TextArea
            label="Texto"
            value={fields.body}
            onChange={(e) => change({ body: e.target.value })}
            className="[&_textarea]:field-sizing-content [&_textarea]:min-h-[40dvh]"
          />
          <p role="status" className={`mt-1.5 text-sm ${status === 'failed' ? 'text-danger' : 'text-muted'}`}>
            {status === 'untouched' && `Editada: ${formatInstant(note.updatedAt, today)}`}
            {status === 'saved' && 'Salvo'}
            {status === 'failed' && 'Não foi possível salvar. Copie o texto antes de sair.'}
          </p>
        </div>
        <TagEditor tags={fields.tags} onChange={(tags) => change({ tags })} />
      </div>
    </div>
  )
}
