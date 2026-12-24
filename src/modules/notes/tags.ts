import { db } from '@/shared/db'
import { nowIso } from '@/shared/lib/dates'
import { normalize } from '@/shared/lib/text'
import { addTag, countTags, listNotes, normalizeTags } from './data'
import { DEFAULT_COLOR } from './tagColors'

export interface TagLook {
  name: string
  color: string
  icon: string | null
}
export interface TagView extends TagLook {
  /** Notes that have it. */
  count: number
}

/** Tags in use and the ones created without a note yet, most used first. */
export async function listTags(): Promise<TagView[]> {
  const [notes, saved] = await Promise.all([listNotes(), db.tags.toArray()])
  const looks = new Map(saved.map((tag) => [tag.id, tag]))
  const used = countTags(notes).map(({ tag, count }) => {
    const look = looks.get(normalize(tag))
    looks.delete(normalize(tag))
    return { name: look?.name ?? tag, color: look?.color ?? DEFAULT_COLOR, icon: look?.icon ?? null, count }
  })
  const unused = [...looks.values()].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
  return [...used, ...unused.map(({ name, color, icon }) => ({ name, color, icon, count: 0 }))]
}

/**
 * Creates a tag, or changes `current` in every note that has it. False when another tag has that name.
 * Notes keep their date: the text did not change.
 */
export function saveTag(current: string | null, look: TagLook): Promise<boolean> {
  return db.transaction('rw', db.notes, db.tags, async () => {
    // Commas separate tags where they are typed.
    const [name] = normalizeTags([look.name.replace(/,/g, ' ')])
    if (!name) throw new Error('A tag needs a name')
    const id = normalize(name)
    const oldId = current === null ? null : normalize(current)
    const notes = await db.notes.toArray()
    const isTaken = async () => Boolean(await db.tags.get(id)) || notes.some((n) => n.tags.some((t) => normalize(t) === id))
    if (id !== oldId && (await isTaken())) return false

    const saved = oldId === null ? undefined : await db.tags.get(oldId)
    if (oldId !== null) {
      await db.tags.delete(oldId)
      for (const note of notes) {
        const tags = note.tags.map((t) => (normalize(t) === oldId ? name : t))
        if (tags.some((t, i) => t !== note.tags[i])) await db.notes.update(note.id, { tags })
      }
    }
    await db.tags.put({ id, name, color: look.color, icon: look.icon, createdAt: saved?.createdAt ?? nowIso() })
    return true
  })
}

/** Takes the tag out of every note; the notes stay. Returns the undo, or null when there was no such tag. */
export function deleteTag(name: string): Promise<(() => Promise<void>) | null> {
  const id = normalize(name)
  const without = (tags: string[]) => tags.filter((t) => normalize(t) !== id)
  return db.transaction('rw', db.notes, db.tags, async () => {
    const saved = await db.tags.get(id)
    const notes = (await db.notes.toArray()).filter((n) => without(n.tags).length < n.tags.length)
    if (!saved && !notes.length) return null
    await db.tags.delete(id)
    for (const note of notes) await db.notes.update(note.id, { tags: without(note.tags) })
    return () =>
      db.transaction('rw', db.notes, db.tags, async () => {
        // Something may have been created with that name since.
        if (saved && !(await db.tags.get(id))) await db.tags.put(saved)
        for (const { id: noteId, tags } of notes) {
          const now = await db.notes.get(noteId)
          if (!now) continue
          const isSame = now.tags.join() === without(tags).join()
          await db.notes.update(noteId, { tags: isSame ? tags : addTag(now.tags, tags.find((t) => normalize(t) === id)!) })
        }
      })
  })
}
