import type { Note } from '@/shared/db'
import { Link } from '@/shared/lib/router'
import { createStore } from '@/shared/lib/store'
import { normalize, plural } from '@/shared/lib/text'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { useToday } from '@/shared/lib/useToday'
import { Button, EmptyState, ImageIcon, LockIcon, PageHeader, PinIcon, TagIcon, TextField } from '@/shared/ui'
import { collectTags, describeNote, findExcerpt, listNotes, searchNotes } from './data'
import { formatInstant } from './formatInstant'
import { imageIds } from './imageText'
import { NoteEditor } from './NoteEditor'
import { hoursToReview, isDue, reviewLabel, useNow } from './review'
import { TagLooks, useTagLook } from './tagLooks'
import { listTags } from './tags'
import { TagsScreen } from './TagsScreen'
import { TagSymbol } from './TagSymbol'

const PAGE = 50
const NO_FILTER = { query: '', tag: null as string | null, due: false, limit: PAGE }
/** Outside the component so the list is the same when coming back from a note. */
const filterStore = createStore(NO_FILTER)

export function Screen({ path }: { path: string[] }) {
  const id = path[0]
  const tags = useLiveQuery(listTags)
  return <TagLooks value={tags ?? []}>{id === 'tags' ? tags && <TagsScreen /> : id ? <NoteEditor key={id} id={id} /> : <NoteList />}</TagLooks>
}

function ListHeader() {
  return (
    <PageHeader title="Notas Fugazes">
      <Link to="/notas/tags" aria-label="Organizar tags" className="-mr-2 grid size-11 shrink-0 place-items-center rounded-full">
        <TagIcon size={22} />
      </Link>
    </PageHeader>
  )
}

function NoteList() {
  const notes = useLiveQuery(listNotes)
  const filter = filterStore.use()
  const now = useNow()
  const look = useTagLook()

  if (!notes) return <PageHeader title="Notas Fugazes" />
  if (notes.length === 0) {
    return (
      <>
        <ListHeader />
        <EmptyState title="Nenhuma nota ainda">Toque no botão com o lápis, no canto da tela, para anotar a primeira ideia.</EmptyState>
      </>
    )
  }

  const tags = collectTags(notes)
  // The chosen tag may have been removed from its last note.
  const activeTag = tags.find((t) => filter.tag !== null && normalize(t) === normalize(filter.tag)) ?? null
  const due = notes.filter((note) => isDue(note, now)).length
  // With nothing left to review, everything is shown again.
  const onlyDue = filter.due && due > 0
  const found = searchNotes(notes, filter.query, activeTag).filter((note) => !onlyDue || isDue(note, now))
  const filtering = filter.query.trim() !== '' || activeTag !== null || onlyDue

  return (
    <>
      <ListHeader />
      <TextField
        label="Buscar notas"
        hideLabel
        type="search"
        enterKeyHint="search"
        placeholder="Buscar notas"
        value={filter.query}
        onChange={(e) => filterStore.set({ ...filter, query: e.target.value, limit: PAGE })}
      />
      {due > 0 && (
        <button
          type="button"
          aria-pressed={onlyDue}
          onClick={() => filterStore.set({ ...filter, due: !onlyDue, limit: PAGE })}
          className={`mt-2 min-h-12 w-full rounded-2xl px-4 py-2 text-left font-semibold ${onlyDue ? 'bg-notes-strong text-on-strong' : 'bg-notes text-notes-ink'}`}
        >
          {onlyDue ? 'Mostrando só as notas para revisar' : `${plural(due, 'nota', 'notas')} para revisar`}
        </button>
      )}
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
                className={`inline-flex min-h-11 max-w-60 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-semibold ${active ? look(tag).strong : look(tag).soft}`}
              >
                <TagSymbol icon={look(tag).icon} />
                <span className="truncate">{tag}</span>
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
  const hours = hoursToReview(note, useNow())
  const { heading, preview } = describeNote(note)
  const excerpt = findExcerpt(note, query)
  const look = useTagLook()
  return (
    <li className="min-w-0">
      <Link to={`/notas/${note.id}`} className="bg-surface rounded-card flex h-full flex-col p-4">
        <div className="flex items-start gap-2">
          <h2 className="line-clamp-2 min-w-0 flex-1 font-bold break-words">{heading}</h2>
          {imageIds(note.body).length > 0 && (
            <span className="text-muted shrink-0">
              <ImageIcon size={18} />
              <span className="sr-only">Com imagem</span>
            </span>
          )}
          {note.pinned && (
            <span className="text-notes-ink shrink-0">
              <PinIcon size={18} />
              <span className="sr-only">Fixada</span>
            </span>
          )}
          {note.secret && (
            <span className="text-muted shrink-0">
              <LockIcon size={18} />
              <span className="sr-only">Com senha</span>
            </span>
          )}
        </div>
        {excerpt ? (
          <p className="text-muted mt-1 line-clamp-3 break-words">
            {excerpt.before} <mark className="bg-notes text-notes-ink rounded px-0.5 font-semibold">{excerpt.match}</mark> {excerpt.after}
          </p>
        ) : (
          preview && <p className="text-muted mt-1 line-clamp-3 break-words">{preview}</p>
        )}
        <p className="text-muted mt-auto flex flex-wrap items-center gap-x-2 gap-y-1 pt-2 text-sm">
          <time className="inline-block first-letter:uppercase" dateTime={note.updatedAt}>{formatInstant(note.updatedAt, today)}</time>
          {hours !== null && <span>{reviewLabel(hours)}</span>}
          {note.tags.map((tag) => (
            <span key={tag} className={`inline-flex max-w-full items-center gap-1 rounded-full px-2.5 py-0.5 font-medium ${look(tag).soft}`}>
              <TagSymbol icon={look(tag).icon} size={14} />
              <span className="truncate">{tag}</span>
            </span>
          ))}
        </p>
      </Link>
    </li>
  )
}
