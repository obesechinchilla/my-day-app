import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, type Note } from '@/shared/db'
import { listEvents } from '@/shared/gamification'
import { addTag, collectTags, createNote, deleteNote, describeNote, findExcerpt, getNote, listNotes, normalizeTags, noteText, searchNotes, updateNote } from './data'

const note = (id: string, fields: Partial<Note>): Note => ({
  id,
  body: '',
  title: '',
  tags: [],
  pinned: false,
  reviewedAt: null,
  secret: null,
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
  ...fields,
})

it('shows where a word is, only when the heading does not', () => {
  const long = note('a', { body: 'Viagem\num dois três quatro cinco seis levar o Pão, e mais coisas' })
  expect(findExcerpt(long, 'viagem pao')).toEqual({ before: '… quatro cinco seis levar o', match: 'Pão,', after: 'e mais coisas' })
  expect(findExcerpt(long, 'viagem')).toBeNull()
  expect(findExcerpt(long, ' ')).toBeNull()
  expect(findExcerpt(note('b', { body: 'x', tags: ['Casa'] }), 'casa')).toBeNull()
  expect(findExcerpt(note('c', { title: 'T', body: 'leite e ovos' }), 'leite')).toEqual({ before: '', match: 'leite', after: 'e ovos' })
})

it('joins title and text to send', () => {
  expect(noteText({ title: ' Lista ', body: 'leite\novos\n' })).toBe('Lista\n\nleite\novos')
  expect(noteText({ title: '', body: 'só texto' })).toBe('só texto')
})

describe('searchNotes', () => {
  const notes = [
    note('a', { title: 'Receita', body: 'Pão de açúcar com café', tags: ['Cozinha'] }),
    note('b', { body: 'Comprar café', tags: ['Mercado'] }),
    note('c', { body: 'Ideia de presente', tags: ['Família'] }),
  ]
  const ids = (query: string, tag?: string) => searchNotes(notes, query, tag).map((n) => n.id)

  it('ignores accents and case', () => {
    expect(ids('ACUCAR')).toEqual(['a'])
    expect(ids('café')).toEqual(['a', 'b'])
  })
  it('needs every word, in any field and order', () => {
    expect(ids('  cafe   receita ')).toEqual(['a'])
    expect(ids('cafe presente')).toEqual([])
  })
  it('searches tags, with or without #', () => {
    expect(ids('familia')).toEqual(['c'])
    expect(ids('#familia')).toEqual(['c'])
  })
  it('filters by exact tag together with the text', () => {
    expect(ids('', 'mercado')).toEqual(['b'])
    expect(ids('cafe', 'Cozinha')).toEqual(['a'])
    expect(ids('', 'merc')).toEqual([])
  })
  it('returns everything without filters', () => expect(ids(' ')).toEqual(['a', 'b', 'c']))
})

describe('tags', () => {
  it('trims, drops # and empty ones, and removes duplicates', () => {
    expect(normalizeTags([' #Família ', 'familia', '# ', '', 'casa  nova'])).toEqual(['Família', 'casa nova'])
  })
  it('adds typed text, splitting on commas', () => {
    expect(addTag(['Casa'], '#casa, trabalho,')).toEqual(['Casa', 'trabalho'])
  })
  it('collects tags by use, joining spellings', () => {
    expect(collectTags([note('a', { tags: ['Casa'] }), note('b', { tags: ['Ideia'] }), note('c', { tags: ['ideia'] })])).toEqual(['Ideia', 'Casa'])
  })
})

it('describes notes by title, first line or neutral text', () => {
  expect(describeNote(note('a', { title: 'T', body: 'um\ndois' }))).toEqual({ heading: 'T', preview: 'um\ndois' })
  expect(describeNote(note('a', { body: '\num\ndois' }))).toEqual({ heading: 'um', preview: 'dois' })
  expect(describeNote(note('a', {})).heading).toBe('Nota sem texto')
})

describe('stored notes', () => {
  beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 22, 9) }))
  afterEach(() => vi.useRealTimers())
  const later = () => vi.setSystemTime(Date.now() + 60_000)

  it('creates a trimmed note and gives XP once', async () => {
    const created = await createNote('  ideia \n')
    expect(await getNote(created.id)).toMatchObject({ body: 'ideia', title: '', tags: [] })
    expect(await listEvents()).toMatchObject([{ action: 'notes.create', recordId: created.id }])
  })
  it('rejects empty text', async () => {
    await expect(createNote(' \n ')).rejects.toThrow()
    expect(await db.notes.count()).toBe(0)
    expect(await listEvents()).toEqual([])
  })
  it('edits without XP, normalizing the fields and moving the note to the top', async () => {
    const first = await createNote('um')
    later()
    await createNote('dois')
    later()
    await updateNote(first.id, { title: ' Título ', tags: ['#a', 'A'] })
    const [top] = await listNotes()
    expect(top).toMatchObject({ id: first.id, body: 'um', title: 'Título', tags: ['a'], createdAt: first.createdAt })
    expect(top!.updatedAt > first.updatedAt).toBe(true)
    expect(await listEvents()).toHaveLength(2)
  })
  it('keeps updatedAt when nothing changed', async () => {
    const created = await createNote('um')
    later()
    await updateNote(created.id, { body: 'um', title: ' ', tags: [] })
    expect(await getNote(created.id)).toEqual(created)
  })
  it('keeps an emptied note', async () => {
    const created = await createNote('um')
    await updateNote(created.id, { body: '' })
    expect(await getNote(created.id)).toMatchObject({ body: '' })
  })
  it('never recreates a deleted note by editing it', async () => {
    await expect(updateNote('gone', { body: 'x' })).rejects.toThrow()
    expect(await getNote('gone')).toBeNull()
  })
  it('deletes with its XP and restores both', async () => {
    const created = await createNote('um')
    const events = await listEvents()
    later()
    const undo = await deleteNote(created.id)
    expect(await listNotes()).toEqual([])
    expect(await listEvents()).toEqual([])
    expect(await deleteNote(created.id)).toBeNull()
    await undo!()
    expect(await listNotes()).toEqual([created])
    expect(await listEvents()).toEqual(events)
  })
})
