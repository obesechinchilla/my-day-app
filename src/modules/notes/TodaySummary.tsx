import { plural } from '@/shared/lib/text'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { describeNote, listNotes } from './data'

export function TodaySummary() {
  const notes = useLiveQuery(listNotes)
  if (!notes) return <div className="h-19" aria-hidden="true" />
  if (notes.length === 0) return <p>Nenhuma nota ainda. Toque no lápis para anotar uma ideia.</p>
  return (
    <>
      <ul className="space-y-1">
        {notes.slice(0, 2).map((note) => (
          <li key={note.id} className="truncate font-medium">
            {describeNote(note).heading}
          </li>
        ))}
      </ul>
      <p className="text-notes-ink mt-1 text-sm">{plural(notes.length, 'nota', 'notas')}</p>
    </>
  )
}
