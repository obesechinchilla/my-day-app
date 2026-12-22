import { db, type Note } from '@/shared/db'
import { recordAction, removeRecordEvents, restoreEvents } from '@/shared/gamification'
import { nowIso } from '@/shared/lib/dates'
import { newId } from '@/shared/lib/id'
import { normalize } from '@/shared/lib/text'
import { CREATE_NOTE } from './actions'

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

/** Every tag in use, most used first. */
export function collectTags(notes: Note[]): string[] {
  const counts = new Map<string, { tag: string; count: number }>()
  for (const tag of notes.flatMap((n) => n.tags)) {
    const entry = counts.get(normalize(tag)) ?? { tag, count: 0 }
    entry.count++
    counts.set(normalize(tag), entry)
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag, 'pt-BR')).map((e) => e.tag)
}

/* ---------- Reading ---------- */

/** Most recently updated first. */
export const listNotes = (): Promise<Note[]> => db.notes.orderBy('updatedAt').reverse().toArray()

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
  const body = note.body.trim()
  if (note.title) return { heading: note.title, preview: body }
  const [firstLine = '', ...rest] = body.split('\n')
  return { heading: firstLine.trim() || 'Nota sem texto', preview: rest.join('\n').trim() }
}

const WORDS_BEFORE = 5

/** The part of the text where the search was found, when the heading does not show it already. */
export function findExcerpt(note: Note, query: string): { before: string; match: string; after: string } | null {
  const heading = normalize(describeNote(note).heading)
  const missing = normalize(query).split(/\s+/).filter((word) => word && !heading.includes(word))
  const text = note.body.trim().split(/\s+/)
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
export const noteText = ({ title, body }: Pick<Note, 'title' | 'body'>): string => [title.trim(), body.trim()].filter(Boolean).join('\n\n')

/* ---------- Writing ---------- */

export async function createNote(text: string): Promise<Note> {
  const body = text.trim()
  if (!body) throw new Error('A note needs text')
  const now = nowIso()
  const note: Note = { id: newId(), body, title: '', tags: [], createdAt: now, updatedAt: now }
  await db.transaction('rw', db.notes, db.xpEvents, async () => {
    await db.notes.add(note)
    await recordAction(CREATE_NOTE, note.id)
  })
  return note
}

/** Saves only real changes, so `updatedAt` stays put otherwise. Calls made in sequence are saved in sequence. */
export async function updateNote(id: string, changes: NoteChanges): Promise<void> {
  await db.transaction('rw', db.notes, async () => {
    const note = await db.notes.get(id)
    if (!note) throw new Error('Note not found')
    const next = { ...note, ...changes }
    next.title = next.title.trim()
    next.tags = normalizeTags(next.tags)
    const changed = next.title !== note.title || next.body !== note.body || next.tags.join() !== note.tags.join()
    if (changed) await db.notes.put({ ...next, updatedAt: nowIso() })
  })
}

/** Returns the function that undoes it, or null when it was already gone. */
export async function deleteNote(id: string): Promise<(() => Promise<void>) | null> {
  return db.transaction('rw', db.notes, db.xpEvents, async () => {
    const note = await db.notes.get(id)
    if (!note) return null
    await db.notes.delete(id)
    const events = await removeRecordEvents(id)
    return () =>
      db.transaction('rw', db.notes, db.xpEvents, async () => {
        await db.notes.put(note)
        await restoreEvents(events)
      })
  })
}
