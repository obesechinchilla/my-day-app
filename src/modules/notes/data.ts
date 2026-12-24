import { db, type Note, type NoteImage, type NoteSecret } from '@/shared/db'
import { recordAction, removeRecordEvents, restoreEvents } from '@/shared/gamification'
import { nowIso } from '@/shared/lib/dates'
import { newId } from '@/shared/lib/id'
import { normalize } from '@/shared/lib/text'
import { CREATE_NOTE } from './actions'
import { CAPTURE } from './images'
import { imageRef, imagesAsWords } from './imageText'
import { plainText } from './parseMarkdown'
import { decrypt, encrypt, type LockKey } from './secret'

export type NoteChanges = Partial<Pick<Note, 'title' | 'body' | 'tags'>>

/* ---------- Tags ---------- */

/** Trims, drops the leading "#" and empty tags, and keeps the first spelling of repeated ones. */
export function normalizeTags(tags: string[]): string[] {
  const unique = new Map<string, string>()
  for (const raw of tags) {
    const tag = raw.trim().replace(/^[#\s]+/, '').replace(/\s+/g, ' ')
    const key = normalize(tag)
    if (key && !unique.has(key)) unique.set(key, tag)
  }
  return [...unique.values()]
}

/** Adds what was typed; commas separate tags. */
export const addTag = (tags: string[], text: string) => normalizeTags([...tags, ...text.split(',')])

/** Every tag in use and in how many notes, most used first. */
export function countTags(notes: Note[]): { tag: string; count: number }[] {
  const counts = new Map<string, { tag: string; count: number }>()
  for (const tag of notes.flatMap((n) => n.tags)) {
    const entry = counts.get(normalize(tag)) ?? { tag, count: 0 }
    entry.count++
    counts.set(normalize(tag), entry)
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag, 'pt-BR'))
}

export const collectTags = (notes: Note[]): string[] => countTags(notes).map((e) => e.tag)

/* ---------- Reading ---------- */

/** Pinned ones first, then the most recently updated. */
export async function listNotes(): Promise<Note[]> {
  const notes = await db.notes.orderBy('updatedAt').reverse().toArray()
  return notes.sort((a, b) => Number(b.pinned) - Number(a.pinned))
}

export const getNote = async (id: string): Promise<Note | null> => (await db.notes.get(id)) ?? null

/** Notes that have every word of `query` in title, body or tags, and the tag when given. */
export function searchNotes(notes: Note[], query: string, tag: string | null = null): Note[] {
  const words = normalize(query).split(/\s+/).filter(Boolean)
  const wantedTag = tag && normalize(tag)
  return notes.filter((note) => {
    if (wantedTag && !note.tags.some((t) => normalize(t) === wantedTag)) return false
    const text = normalize([note.title, note.body, ...note.tags.map((t) => `#${t}`)].join('\n'))
    return words.every((word) => text.includes(word))
  })
}

/** Title (or first line) and the rest of the text, for lists. */
export function describeNote(note: Note): { heading: string; preview: string } {
  if (note.secret) return { heading: note.title || 'Nota travada', preview: note.title && 'Nota travada' }
  const body = plainText(note.body).trim()
  if (note.title) return { heading: note.title, preview: body }
  const [firstLine = '', ...rest] = body.split('\n')
  return { heading: firstLine.trim() || 'Nota sem texto', preview: rest.join('\n').trim() }
}

const WORDS_BEFORE = 5

/** The part of the text where the search was found, when the heading does not show it already. */
export function findExcerpt(note: Note, query: string): { before: string; match: string; after: string } | null {
  const heading = normalize(describeNote(note).heading)
  const missing = normalize(query).split(/\s+/).filter((word) => word && !heading.includes(word))
  const text = plainText(note.body).trim().split(/\s+/)
  const at = text.findIndex((part) => missing.some((word) => normalize(part).includes(word)))
  if (at < 0) return null
  const start = Math.max(0, at - WORDS_BEFORE)
  return {
    before: (start > 0 ? '… ' : '') + text.slice(start, at).join(' '),
    match: text[at]!,
    after: text.slice(at + 1, at + 40).join(' '),
  }
}

/** Plain text to send to another app. */
export const noteText = ({ title, body }: Pick<Note, 'title' | 'body'>): string => [title.trim(), imagesAsWords(body).trim()].filter(Boolean).join('\n\n')

/** Characters Obsidian does not take in the name of a note. */
const NOT_IN_NAMES = /[\\/:*?"<>|#^[\]]/g

/** `encodeURIComponent` refuses half an emoji. */
const encode = (text: string) => encodeURIComponent(text.replace(/\p{Surrogate}/gu, ''))

/** Address that opens Obsidian with a new note. Its tags cannot have spaces. */
export function obsidianUrl(note: Note): string {
  const heading = describeNote(note).heading.replace(NOT_IN_NAMES, ' ').replace(/\s+/g, ' ').trim()
  const name = Array.from(heading).slice(0, 80).join('')
  const tags = note.tags.map((tag) => `  - "${tag.replace(/["\\]/g, '').replace(/\s+/g, '-')}"\n`).join('')
  const title = note.title.trim()
  // A name was cut, or lost some characters: the whole title goes in the note.
  const content = (tags && `---\ntags:\n${tags}---\n\n`) + [title !== name && title && `# ${title}`, imagesAsWords(note.body).trim()].filter(Boolean).join('\n\n')
  return `obsidian://new?name=${encode(name || 'Nota')}&content=${encode(content)}`
}

/* ---------- Writing ---------- */

/** With `captured`, takes the images chosen in the quick capture along, after the text. */
export async function createNote(text: string, more: Pick<NoteChanges, 'title' | 'tags'> & { captured?: string[] } = {}): Promise<Note> {
  const captured = more.captured ?? []
  const body = [text.trim(), ...captured.map(imageRef)].filter(Boolean).join('\n\n')
  const title = more.title?.trim() ?? ''
  if (!body && !title) throw new Error('A note needs text')
  const now = nowIso()
  const note: Note = { id: newId(), body, title, tags: normalizeTags(more.tags ?? []), pinned: false, reviewedAt: null, secret: null, createdAt: now, updatedAt: now }
  await db.transaction('rw', db.notes, db.noteImages, db.xpEvents, async () => {
    await db.notes.add(note)
    for (const id of captured) await db.noteImages.update(id, { noteId: note.id })
    await recordAction(CREATE_NOTE, note.id)
  })
  return note
}

/** Saves only real changes, so `updatedAt` stays put otherwise. Calls made in sequence are saved in sequence. */
export async function updateNote(id: string, changes: NoteChanges): Promise<void> {
  await db.transaction('rw', db.notes, async () => {
    const note = await db.notes.get(id)
    if (!note) throw new Error('Note not found')
    if (note.secret && changes.body !== undefined) throw new Error('The body of a locked note is written with its key')
    const next = { ...note, ...changes }
    next.title = next.title.trim()
    next.tags = normalizeTags(next.tags)
    const changed = next.title !== note.title || next.body !== note.body || next.tags.join() !== note.tags.join()
    if (changed) await db.notes.put({ ...next, updatedAt: nowIso() })
  })
}

export async function setPinned(id: string, pinned: boolean): Promise<void> {
  await db.notes.update(id, { pinned })
}

export async function setReviewed(id: string, reviewed: boolean): Promise<void> {
  await db.notes.update(id, { reviewedAt: reviewed ? nowIso() : null })
}

/* ---------- Lock ---------- */

/** One password opens every locked note: a new one is only made when there is none to check it against. */
export async function findSecret(): Promise<NoteSecret | null> {
  return (await listNotes()).find((n) => n.secret)?.secret ?? null
}

let queue: Promise<unknown> = Promise.resolve()
/** Encrypting takes time: without a queue, an older text could be saved after a newer one. */
function inOrder<T>(job: () => Promise<T>): Promise<T> {
  const run = queue.then(job)
  queue = run.catch(() => {})
  return run
}

/** Like `updateNote`, for a locked note. */
export function updateLockedNote(id: string, { body, ...rest }: NoteChanges, key: LockKey): Promise<void> {
  return inOrder(async () => {
    const secret = body === undefined ? null : await encrypt(key, body)
    await db.transaction('rw', db.notes, async () => {
      const note = await db.notes.get(id)
      if (note?.secret?.salt !== key.salt) throw new Error('Note not locked with this key')
      if (secret) await db.notes.update(id, { secret, updatedAt: nowIso() })
      await updateNote(id, rest)
    })
  })
}

const imagesOf = (noteId: string) => db.noteImages.where('noteId').equals(noteId)

/** Changes the note between locked and not, starting over if its text or images change meanwhile. */
function convert(id: string, change: (note: Note, images: NoteImage[]) => Promise<(Pick<Note, 'body' | 'secret'> & { images: NoteImage[] }) | null>): Promise<void> {
  return inOrder(async () => {
    for (let saved = false; !saved; ) {
      const note = await db.notes.get(id)
      const images = await imagesOf(id).toArray()
      const next = note && (await change(note, images))
      if (!next) return
      saved = await db.transaction('rw', db.notes, db.noteImages, async () => {
        const now = await db.notes.get(id)
        if (now?.body !== note.body || now.secret?.data !== note.secret?.data) return !now
        const isSame = (await imagesOf(id).primaryKeys()).join() === images.map((i) => i.id).join()
        if (!isSame) return false
        await db.notes.update(id, { body: next.body, secret: next.secret })
        await db.noteImages.bulkPut(next.images)
        return true
      })
    }
  })
}

export const lockNote = (id: string, key: LockKey) =>
  convert(id, async ({ body, secret }, images) =>
    secret
      ? null
      : {
          body: '',
          secret: await encrypt(key, body),
          images: await Promise.all(images.map(async (i) => (i.secret ? i : { ...i, data: '', secret: await encrypt(key, i.data) }))),
        },
  )

export const unlockNote = (id: string, key: LockKey) =>
  convert(
    id,
    async ({ secret }, images) =>
      secret && {
        body: await decrypt(key, secret),
        secret: null,
        images: await Promise.all(images.map(async (i) => (i.secret ? { ...i, data: await decrypt(key, i.secret), secret: null } : i))),
      },
  )

/** Returns the function that undoes it, or null when it was already gone. */
export async function deleteNote(id: string): Promise<(() => Promise<void>) | null> {
  return db.transaction('rw', db.notes, db.noteImages, db.xpEvents, async () => {
    const note = await db.notes.get(id)
    if (!note) return null
    const images = await imagesOf(id).toArray()
    await db.notes.delete(id)
    await imagesOf(id).delete()
    const events = await removeRecordEvents(id)
    return () =>
      db.transaction('rw', db.notes, db.noteImages, db.xpEvents, async () => {
        await db.notes.put(note)
        await db.noteImages.bulkPut(images)
        await restoreEvents(events)
      })
  })
}

/** Undo of the quick capture: the note goes away and its images wait there for the next one. */
export function returnToCapture(id: string): Promise<void> {
  return db.transaction('rw', db.notes, db.noteImages, db.xpEvents, async () => {
    await imagesOf(id).modify({ noteId: CAPTURE })
    await deleteNote(id)
  })
}
