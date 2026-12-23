import { useEffect, useRef, useState } from 'react'
import type { Note, NoteSecret } from '@/shared/db'
import { Link, navigate } from '@/shared/lib/router'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { useToday } from '@/shared/lib/useToday'
import {
  Button,
  CheckIcon,
  EmptyState,
  IconButton,
  keepFocus,
  LockIcon,
  PageHeader,
  PencilIcon,
  PinIcon,
  RepeatIcon,
  ShareIcon,
  Sheet,
  showToast,
  TextArea,
  TextField,
  TrashIcon,
} from '@/shared/ui'
import {
  deleteNote,
  findSecret,
  getNote,
  lockNote,
  noteText,
  obsidianUrl,
  setPinned,
  setReviewed,
  unlockNote,
  updateLockedNote,
  updateNote,
  type NoteChanges,
} from './data'
import { formatInstant } from './formatInstant'
import { lockStore, watchScreen } from './lockStore'
import { Markdown } from './Markdown'
import { toggleTask } from './parseMarkdown'
import { PasswordForm } from './PasswordForm'
import { hoursToReview, reviewLabel, useNow } from './review'
import { decrypt, type LockKey } from './secret'
import { TagEditor } from './TagEditor'

export function NoteEditor({ id }: { id: string }) {
  const note = useLiveQuery(() => getNote(id), id)
  const key = lockStore.use()
  if (note?.secret) {
    if (key?.salt === note.secret.salt) return <OpenedNote note={note} secret={note.secret} lockKey={key} />
    return (
      <div className="mx-auto max-w-2xl">
        <PageHeader title="Nota" back="/notas">
          <IconButton label="Excluir nota" icon={TrashIcon} onClick={() => remove(id)} className="-mr-2" />
        </PageHeader>
        <div className="bg-surface rounded-card p-4">
          <h2 className="mb-3 flex items-center gap-2 text-lg font-bold break-words">
            <LockIcon size={20} />
            {note.title || 'Nota travada'}
          </h2>
          <PasswordForm secret={note.secret} action="Abrir nota" onKey={lockStore.set} />
        </div>
      </div>
    )
  }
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

/** A locked note whose password was typed. Its text is only here, and goes away with this component. */
function OpenedNote({ note, secret, lockKey }: { note: Note; secret: NoteSecret; lockKey: LockKey }) {
  const [body, setBody] = useState<string | null>(null)
  const [damaged, setDamaged] = useState(false)
  useEffect(() => {
    let isCurrent = true
    decrypt(lockKey, secret).then(
      (text) => isCurrent && setBody(text),
      () => isCurrent && setDamaged(true),
    )
    return () => {
      isCurrent = false
    }
  }, [lockKey, secret])

  if (body !== null) return <Editor note={{ ...note, body }} lockKey={lockKey} />
  return (
    <>
      <PageHeader title="Nota" back="/notas" />
      {damaged && <EmptyState title="Não foi possível abrir esta nota">O texto dela está danificado.</EmptyState>}
    </>
  )
}

async function remove(id: string) {
  navigate('/notas', { replace: true })
  const undo = await deleteNote(id)
  if (undo) showToast('Nota excluída', { undo })
}

/**
 * Writes to the database on every change: nothing waits in a timer, so closing the app loses nothing
 * and only what was typed here is sent, so a note open in two places keeps both changes.
 */
function Editor({ note, lockKey }: { note: Note; lockKey?: LockKey }) {
  const today = useToday()
  const [writing, setWriting] = useState(!note.body.trim())
  const textArea = useRef<HTMLTextAreaElement>(null)
  const isAsked = useRef(false)
  useEffect(() => {
    if (writing && isAsked.current) textArea.current?.focus()
  }, [writing])
  // A field typed in is shown from here, not from `note`, so saving never moves the cursor.
  const [typed, setTyped] = useState<NoteChanges>({})
  const fields = { title: note.title, body: note.body, tags: note.tags, ...typed }
  /** Until its save is confirmed, a field goes along with every other one. */
  const unsaved = useRef<NoteChanges>({})
  const [status, setStatus] = useState<'untouched' | 'saved' | 'failed'>('untouched')

  function change(changes: NoteChanges) {
    setTyped({ ...typed, ...changes })
    // A failure is told by the status.
    save({ ...unsaved.current, ...changes }).catch(() => {})
  }

  function save(sent: NoteChanges) {
    unsaved.current = sent
    const saving = lockKey ? updateLockedNote(note.id, sent, lockKey) : updateNote(note.id, sent)
    // First in line, so the status is already right for who waits for it.
    void saving.then(
      () => {
        // Otherwise something newer is on its way.
        if (unsaved.current === sent) unsaved.current = {}
        setStatus('saved')
      },
      () => setStatus('failed'),
    )
    return saving
  }

  /** Before the text in the database is used in place of the one on screen. Fails when it still cannot be saved. */
  const saveRest = async () => {
    if (Object.keys(unsaved.current).length) await save(unsaved.current)
  }

  // Coming back to this window shows what was saved meanwhile in another window, before more is typed over it.
  useEffect(() => {
    const forget = () => {
      if (!Object.keys(unsaved.current).length) setTyped({})
    }
    window.addEventListener('blur', forget)
    document.addEventListener('visibilitychange', forget)
    return () => {
      window.removeEventListener('blur', forget)
      document.removeEventListener('visibilitychange', forget)
    }
  }, [])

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

  const statusLine = (
    <p role="status" className={`text-sm ${status === 'failed' ? 'text-danger' : 'text-muted'}`}>
      {status === 'untouched' && `Editada: ${formatInstant(note.updatedAt, today)}`}
      {status === 'saved' && 'Salvo'}
      {status === 'failed' && 'Não foi possível salvar. Copie o texto antes de sair.'}
    </p>
  )

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Nota" back="/notas">
        <IconButton
          label={writing ? 'Ver nota' : 'Editar nota'}
          icon={writing ? CheckIcon : PencilIcon}
          onClick={() => {
            isAsked.current = true
            setWriting(!writing)
          }}
        />
        {noteText(fields) !== '' && <IconButton label="Compartilhar nota" icon={ShareIcon} onClick={send} />}
        <IconButton label="Excluir nota" icon={TrashIcon} onClick={() => remove(note.id)} className="-mr-2" />
      </PageHeader>
      {writing ? (
        <div className="grid gap-4">
          <TextField
            label="Título (opcional)"
            value={fields.title}
            enterKeyHint="done"
            onChange={(e) => change({ title: e.target.value })}
          />
          <div className="grid gap-1.5">
            <TextArea
              ref={textArea}
              label="Texto"
              hint="Aceita Markdown: # título, **negrito**, - lista, - [ ] tarefa"
              value={fields.body}
              onChange={(e) => change({ body: e.target.value })}
              className="[&_textarea]:field-sizing-content [&_textarea]:min-h-[40dvh]"
            />
            {statusLine}
          </div>
          <TagEditor tags={fields.tags} onChange={(tags) => change({ tags })} />
        </div>
      ) : (
        <article className="grid gap-3">
          {fields.title && <h2 className="text-2xl leading-tight font-extrabold break-words">{fields.title}</h2>}
          {fields.body.trim() ? (
            <Markdown text={fields.body} onToggleTask={(line) => change({ body: toggleTask(fields.body, line) })} />
          ) : (
            <p className="text-muted">Nota sem texto</p>
          )}
          {fields.tags.length > 0 && (
            <ul aria-label="Tags da nota" className="flex flex-wrap gap-2">
              {fields.tags.map((tag) => (
                <li key={tag} className="bg-notes text-notes-ink max-w-full truncate rounded-full px-3 py-1 text-sm font-medium">
                  {tag}
                </li>
              ))}
            </ul>
          )}
          {statusLine}
        </article>
      )}
      <NoteActions note={{ ...note, ...fields }} lockKey={lockKey} saveRest={saveRest} />
    </div>
  )
}

/** Review, pin and lock. `note` has the text on screen. */
function NoteActions({ note, lockKey, saveRest }: { note: Note; lockKey?: LockKey; saveRest: () => Promise<void> }) {
  const hours = hoursToReview(note, useNow())
  /** Undefined while closed; null asks for a new password. */
  const [locking, setLocking] = useState<NoteSecret | null>()

  async function review() {
    await setReviewed(note.id, true)
    showToast('Nota revisada', { undo: () => setReviewed(note.id, false) })
  }

  async function lock(key: LockKey) {
    const stayed = watchScreen()
    await saveRest()
    await lockNote(note.id, key)
    if (stayed()) lockStore.set(key)
    keepFocus()
    setLocking(undefined)
    showToast('Nota travada')
  }

  async function unlock(key: LockKey) {
    await saveRest()
    await unlockNote(note.id, key)
    keepFocus()
  }

  async function askToLock() {
    const secret = await findSecret()
    const key = lockStore.get()
    if (secret && key?.salt === secret.salt) await lock(key)
    else setLocking(secret)
  }

  return (
    <div className="mt-6 grid gap-3">
      {hours !== null && (
        <section aria-label="Revisão" className="bg-notes text-notes-ink rounded-card p-4">
          <h2 className="font-bold">{reviewLabel(hours)}</h2>
          <p className="mt-1 text-sm">Leve para o Obsidian, ou exclua se não servir mais.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <a
              href={obsidianUrl(note)}
              className="bg-ink text-canvas inline-flex min-h-12 grow items-center justify-center rounded-full px-5 text-center font-semibold"
            >
              Abrir no Obsidian
            </a>
            <Button variant="secondary" icon={CheckIcon} className="grow" onClick={review}>
              Já revisei
            </Button>
          </div>
        </section>
      )}
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" icon={PinIcon} className="grow" onClick={() => setPinned(note.id, !note.pinned)}>
          {note.pinned ? 'Desafixar' : 'Fixar'}
        </Button>
        {lockKey ? (
          <Button variant="secondary" icon={LockIcon} className="grow" onClick={() => unlock(lockKey)}>
            Tirar senha
          </Button>
        ) : (
          <Button variant="secondary" icon={LockIcon} className="grow" onClick={askToLock}>
            Travar com senha
          </Button>
        )}
        {note.reviewedAt !== null && !note.pinned && (
          <Button variant="secondary" icon={RepeatIcon} className="grow" onClick={() => setReviewed(note.id, false)}>
            Revisar de novo
          </Button>
        )}
      </div>
      {locking !== undefined && (
        <Sheet title="Travar com senha" onClose={() => setLocking(undefined)}>
          <PasswordForm secret={locking} action="Travar nota" onKey={lock} />
        </Sheet>
      )}
    </div>
  )
}
