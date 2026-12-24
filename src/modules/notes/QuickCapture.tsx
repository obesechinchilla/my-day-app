import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { normalize } from '@/shared/lib/text'
import { useDraft } from '@/shared/lib/useDraft'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { Button, showToast, TextArea, TextField } from '@/shared/ui'
import { addFiles, imagesIn } from './addFiles'
import { addTag, createNote, getNote, noteText, returnToCapture } from './data'
import { ImageField } from './ImageField'
import { addImage, CAPTURE, listImages, removeImage } from './images'
import { withoutImage } from './imageText'
import { colorOf } from './tagColors'
import { listTags } from './tags'
import { TagSymbol } from './TagSymbol'

const MAX_SUGGESTIONS = 8

export function QuickCapture({ onDone }: { onDone: () => void }) {
  const [title, setTitle, clearTitle] = useDraft('notes.capture.title', '')
  const [text, setText, clearText] = useDraft('notes.capture', '')
  const [tags, setTags, clearTags] = useDraft('notes.capture.tags', '')
  const [failed, setFailed] = useState(false)
  const saving = useRef(false)
  const [waiting, setWaiting] = useState(false)
  /** Images on their way: big photos take some seconds. */
  const adding = useRef(Promise.resolve())
  const known = useLiveQuery(listTags)
  const images = useLiveQuery(() => listImages(CAPTURE)) ?? []
  const isEmpty = !text.trim() && !title.trim() && !images.length

  const chosen = addTag([], tags)
  const used = new Set(chosen.map(normalize))
  const suggestions = (known ?? []).filter((tag) => !used.has(normalize(tag.name))).slice(0, MAX_SUGGESTIONS)

  async function undoSave(id: string) {
    // The note may have been opened and edited in the meantime.
    const saved = await getNote(id)
    if (!saved) return
    if (saved.secret) return showToast('Esta nota foi travada. Para excluir, abra a nota.')
    await returnToCapture(id)
    // What was typed since then stays: a title that has no place goes with the text.
    let kept = ''
    setTitle((now) => {
      if (now.trim()) kept = saved.title
      return now.trim() ? now : saved.title
    })
    setText((now) => [noteText({ title: kept, body: withoutImage(saved.body) }), now].filter(Boolean).join('\n\n'))
    setTags((now) => addTag(saved.tags, now).join(', '))
  }

  const add = (files: File[]) => {
    adding.current = Promise.all([adding.current, addFiles(files, async (src) => void (await addImage(CAPTURE, src)))]).then(() => {})
    return adding.current
  }

  /** What is on screen now, also for a save that waited. */
  const latest = useRef({ title, text, chosen })
  useEffect(() => {
    latest.current = { title, text, chosen }
  })

  async function remove(id: string) {
    const undo = await removeImage(id)
    if (undo) showToast('Imagem removida', { undo })
  }

  async function save() {
    if (isEmpty || saving.current) return
    saving.current = true
    try {
      // Late photos would go to the next note.
      setWaiting(true)
      await adding.current
      const captured = (await listImages(CAPTURE)).map((i) => i.id)
      const now = latest.current
      const note = await createNote(now.text, { title: now.title, tags: now.chosen, captured })
      clearTitle('')
      clearText('')
      clearTags('')
      showToast('Nota salva', { undo: () => undoSave(note.id) })
      onDone()
    } catch {
      setFailed(true)
    } finally {
      saving.current = false
      setWaiting(false)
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
        onPaste={(e) => {
          const files = imagesIn(e.clipboardData)
          if (!files.length) return
          e.preventDefault()
          void add(files)
        }}
      />
      <ImageField images={images} onAdd={add} onRemove={remove} />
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
          {suggestions.map(({ name: tag, color, icon }) => (
            <button
              key={tag}
              type="button"
              aria-label={`Adicionar tag ${tag}`}
              // Keeps the keyboard open.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setTags(`${[...chosen, tag].join(', ')}, `)}
              className={`inline-flex min-h-11 max-w-60 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-semibold ${colorOf(color).soft}`}
            >
              <TagSymbol icon={icon} />
              <span className="truncate">{tag}</span>
            </button>
          ))}
        </div>
      )}
      <Button type="submit" disabled={isEmpty}>
        {waiting ? 'Salvando' : 'Salvar'}
      </Button>
    </form>
  )
}
