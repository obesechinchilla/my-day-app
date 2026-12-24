import { CAPTURE_ID, db, type NoteImage } from '@/shared/db'
import { nowIso } from '@/shared/lib/dates'
import { newId } from '@/shared/lib/id'
import { decrypt, encrypt, type LockKey } from './secret'

/** Owner of the images of a note still being written in the quick capture. */
export const CAPTURE = CAPTURE_ID

export interface OpenImage {
  id: string
  /** `data:image/...` */
  src: string
}

/** Oldest first. The images of a locked note need its key. */
export async function listImages(noteId: string, key?: LockKey): Promise<OpenImage[]> {
  const rows = await db.noteImages.where('noteId').equals(noteId).toArray()
  rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  const open = async ({ id, data, secret }: NoteImage) => ({ id, src: secret && key ? await decrypt(key, secret).catch(() => '') : data })
  return (await Promise.all(rows.map(open))).filter((image) => image.src !== '')
}

export async function addImage(noteId: string, src: string, key?: LockKey): Promise<string> {
  const secret = key ? await encrypt(key, src) : null
  // Short, because it is seen in the text.
  const id = newId().slice(0, 8)
  await db.transaction('rw', db.notes, db.noteImages, async () => {
    if (noteId !== CAPTURE) {
      const note = await db.notes.get(noteId)
      if (!note || note.secret?.salt !== key?.salt) throw new Error('The note was deleted, locked or unlocked meanwhile')
    }
    await db.noteImages.add({ id, noteId, data: key ? '' : src, secret, createdAt: nowIso() })
  })
  return id
}

/** Returns the undo, or null when it was already gone. */
export function removeImage(id: string): Promise<(() => Promise<void>) | null> {
  return db.transaction('rw', db.noteImages, async () => {
    const image = await db.noteImages.get(id)
    if (!image) return null
    await db.noteImages.delete(id)
    return async () => {
      await db.noteImages.put(image)
    }
  })
}
