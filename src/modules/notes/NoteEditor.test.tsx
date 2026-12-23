import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { db } from '@/shared/db'
import { createNote, getNote, updateNote } from './data'
import { NoteEditor } from './NoteEditor'

afterEach(() => vi.restoreAllMocks())

const title = () => screen.findByLabelText('Título (opcional)')
const edit = async () => userEvent.click(await screen.findByRole('button', { name: 'Editar nota' }))

it('keeps what was written in another window when a different field is typed here', async () => {
  const { id } = await createNote('texto')
  render(<NoteEditor id={id} />)
  await edit()
  await act(() => updateNote(id, { body: 'texto e mais um parágrafo' }))
  await waitFor(() => expect(screen.getByLabelText('Texto')).toHaveValue('texto e mais um parágrafo'))
  await userEvent.type(await title(), 'Lista')
  await waitFor(async () => expect(await getNote(id)).toMatchObject({ title: 'Lista', body: 'texto e mais um parágrafo' }))
})

it('shows the other window\'s text on coming back to a field typed here before', async () => {
  const { id } = await createNote('texto')
  render(<NoteEditor id={id} />)
  await edit()
  await userEvent.type(screen.getByLabelText('Texto'), '!')
  await waitFor(async () => expect((await getNote(id))!.body).toBe('texto!'))
  await screen.findByText('Salvo')
  act(() => void window.dispatchEvent(new Event('blur')))
  await act(() => updateNote(id, { body: 'outra versão' }))
  await waitFor(() => expect(screen.getByLabelText('Texto')).toHaveValue('outra versão'))
})

it('sends a field whose save failed along with the next change', async () => {
  const { id } = await createNote('texto')
  render(<NoteEditor id={id} />)
  await edit()
  const put = vi.spyOn(db.notes, 'put').mockRejectedValueOnce(new Error('full'))
  await userEvent.type(screen.getByLabelText('Texto'), '!')
  expect(await screen.findByText(/Não foi possível salvar/)).toBeInTheDocument()
  put.mockRestore()
  await userEvent.type(await title(), 'T')
  await waitFor(async () => expect(await getNote(id)).toMatchObject({ title: 'T', body: 'texto!' }))
})

it('keeps the text on screen when its save fails while the app is being left, and repairs it with the next one', async () => {
  const { id } = await createNote('texto')
  render(<NoteEditor id={id} />)
  await edit()
  const put = vi.spyOn(db.notes, 'put').mockRejectedValueOnce(new Error('full'))
  // Both at once: the second is on its way before the first one fails.
  fireEvent.change(screen.getByLabelText('Texto'), { target: { value: 'texto novo' } })
  act(() => void document.dispatchEvent(new Event('visibilitychange')))
  expect(screen.getByLabelText('Texto')).toHaveValue('texto novo')
  fireEvent.change(await title(), { target: { value: 'T' } })
  await waitFor(async () => expect(await getNote(id)).toMatchObject({ title: 'T', body: 'texto novo' }))
  expect(put).toHaveBeenCalledTimes(2)
  expect(await screen.findByText('Salvo')).toBeInTheDocument()
})
