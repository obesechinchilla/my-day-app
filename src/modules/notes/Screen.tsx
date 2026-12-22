import type { Note } from '@/shared/db'
import { Link } from '@/shared/lib/router'
import { createStore } from '@/shared/lib/store'
import { normalize, plural } from '@/shared/lib/text'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { useToday } from '@/shared/lib/useToday'
import { Button, EmptyState, PageHeader, TextField } from '@/shared/ui'
import { collectTags, describeNote, findExcerpt, listNotes, searchNotes } from './data'
import { formatInstant } from './formatInstant'
import { NoteEditor } from './NoteEditor'

const PAGE = 50
const NO_FILTER = { query: '', tag: null as string | null, limit: PAGE }
/** Outside the component so the list is the same when coming back from a note. */
const filterStore = createStore(NO_FILTER)

export function Screen({ path }: { path: string[] }) {
  const id = path[0]
  return id ? <NoteEditor key={id} id={id} /> : <NoteList />
}

function NoteList() {
  const notes = useLiveQuery(listNotes)
  const filter = filterStore.use()

  if (!notes) return <PageHeader title="Notas" />
  if (notes.length === 0) {
    return (
      <>
        <PageHeader title="Notas" />
        <EmptyState title="Nenhuma nota ainda">Toque no botão com o lápis, no canto da tela, para anotar a primeira ideia.</EmptyState>
      </>
    )
  }

  const tags = collectTags(notes)
  // The chosen tag may have been removed from its last note.
  const activeTag = tags.find((t) => filter.tag !== null && normalize(t) === normalize(filter.tag)) ?? null
  const found = searchNotes(notes, filter.query, activeTag)
  const filtering = filter.query.trim() !== '' || activeTag !== null

  return (
    <>
      <PageHeader title="Notas" />
      <TextField
        label="Buscar notas"
        hideLabel
        type="search"
        enterKeyHint="search"
        placeholder="Buscar notas"
        value={filter.query}
        onChange={(e) => filterStore.set({ ...filter, query: e.target.value, limit: PAGE })}
      />
      {tags.length > 0 && (
        <div role="group" aria-label="Filtrar por tag" className="-mx-4 mt-2 flex gap-2 overflow-x-auto px-4 py-1">
          {tags.map((tag) => {
            const active = tag === activeTag
            return (
              <button
                key={tag}
                type="button"
                aria-pressed={active}
                onClick={() => filterStore.set({ ...filter, tag: active ? null : tag, limit: PAGE })}
                className={`min-h-11 max-w-60 shrink-0 truncate rounded-full px-4 text-sm font-semibold ${active ? 'bg-notes-strong text-on-strong' : 'bg-notes text-notes-ink'}`}
              >
                {tag}
              </button>
            )
          })}
        </div>
      )}
      <p role="status" className="text-muted mt-3 mb-2 text-sm">
        {filtering ? `${found.length} de ${plural(notes.length, 'nota', 'notas')}` : plural(notes.length, 'nota', 'notas')}
      </p>
      {found.length === 0 ? (
        <EmptyState title="Nada encontrado">
          <p>Tente outra palavra ou veja todas as notas.</p>
          <Button variant="secondary" className="mt-4" onClick={() => filterStore.set(NO_FILTER)}>
            Limpar busca
          </Button>
        </EmptyState>
      ) : (
        <>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {found.slice(0, filter.limit).map((note) => (
              <NoteCard key={note.id} note={note} query={filter.query} />
            ))}
          </ul>
          {found.length > filter.limit && (
            <Button variant="ghost" className="mt-2 w-full" onClick={() => filterStore.set({ ...filter, limit: filter.limit + PAGE })}>
              Ver mais
            </Button>
          )}
        </>
      )}
    </>
  )
}

function NoteCard({ note, query }: { note: Note; query: string }) {
  const today = useToday()
  const { heading, preview } = describeNote(note)
  const excerpt = findExcerpt(note, query)
  return (
    <li className="min-w-0">
      <Link to={`/notas/${note.id}`} className="bg-surface rounded-card flex h-full flex-col p-4">
        <h2 className="line-clamp-2 font-bold break-words">{heading}</h2>
        {excerpt ? (
          <p className="text-muted mt-1 line-clamp-3 break-words">
            {excerpt.before} <mark className="bg-notes text-notes-ink rounded px-0.5 font-semibold">{excerpt.match}</mark> {excerpt.after}
          </p>
        ) : (
          preview && <p className="text-muted mt-1 line-clamp-3 break-words">{preview}</p>
        )}
        <p className="text-muted mt-auto flex flex-wrap items-center gap-x-2 gap-y-1 pt-2 text-sm">
          <time className="inline-block first-letter:uppercase" dateTime={note.updatedAt}>{formatInstant(note.updatedAt, today)}</time>
          {note.tags.map((tag) => (
            <span key={tag} className="bg-notes text-notes-ink max-w-full truncate rounded-full px-2.5 py-0.5 font-medium">
              {tag}
            </span>
          ))}
        </p>
      </Link>
    </li>
  )
}
