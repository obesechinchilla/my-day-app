import { formatNumber, plural } from '@/shared/lib/text'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { describeNote, listNotes } from './data'
import { isDue, useNow } from './review'

export function TodaySummary() {
  const notes = useLiveQuery(listNotes)
  const now = useNow()
  if (!notes) return <div className="h-19" aria-hidden="true" />
  if (notes.length === 0) return <p>Nenhuma nota ainda. Toque no lápis para anotar uma ideia.</p>
  const due = notes.filter((note) => isDue(note, now)).length
  return (
    <>
      <ul className="space-y-1">
        {notes.slice(0, 2).map((note) => (
          <li key={note.id} className="truncate font-medium">
            {describeNote(note).heading}
          </li>
        ))}
      </ul>
      <p className="text-notes-ink mt-1 text-sm">{plural(notes.length, 'nota', 'notas') + (due > 0 ? `, ${formatNumber(due)} para revisar` : '')}</p>
    </>
  )
}
