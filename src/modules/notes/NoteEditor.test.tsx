import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { db } from '@/shared/db'
import { createNote, getNote, updateNote } from './data'
import { NoteEditor } from './NoteEditor'

afterEach(() => vi.restoreAllMocks())

const title = () => screen.findByLabelText('Título (opcional)')

it('keeps what was written in another window when a different field is typed here', async () => {
  const { id } = await createNote('texto')
  render(<NoteEditor id={id} />)
  await title()
  await act(() => updateNote(id, { body: 'texto e mais um parágrafo' }))
  await waitFor(() => expect(screen.getByLabelText('Texto')).toHaveValue('texto e mais um parágrafo'))
  await userEvent.type(await title(), 'Lista')
  await waitFor(async () => expect(await getNote(id)).toMatchObject({ title: 'Lista', body: 'texto e mais um parágrafo' }))
})

it('shows the other window\'s text on coming back to a field typed here before', async () => {
  const { id } = await createNote('texto')
  render(<NoteEditor id={id} />)
  await title()
  await userEvent.type(screen.getByLabelText('Texto'), '!')
  await waitFor(async () => expect((await getNote(id))!.body).toBe('texto!'))
  const state = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
  act(() => void document.dispatchEvent(new Event('visibilitychange')))
  state.mockRestore()
  await act(() => updateNote(id, { body: 'outra versão' }))
  await waitFor(() => expect(screen.getByLabelText('Texto')).toHaveValue('outra versão'))
})

it('sends a field whose save failed along with the next change', async () => {
  const { id } = await createNote('texto')
  render(<NoteEditor id={id} />)
  await title()
  const put = vi.spyOn(db.notes, 'put').mockRejectedValueOnce(new Error('full'))
  await userEvent.type(screen.getByLabelText('Texto'), '!')
  expect(await screen.findByText(/Não foi possível salvar/)).toBeInTheDocument()
  put.mockRestore()
  await userEvent.type(await title(), 'T')
  await waitFor(async () => expect(await getNote(id)).toMatchObject({ title: 'T', body: 'texto!' }))
})
