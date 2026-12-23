import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { listEvents } from '@/shared/gamification'
import { ToastHost } from '@/shared/ui'
import { createNote, getNote, listNotes, updateNote } from './data'
import { QuickCapture } from './QuickCapture'
import { Screen } from './Screen'
import { TodaySummary } from './TodaySummary'

const edit = async () => userEvent.click(await screen.findByRole('button', { name: 'Editar nota' }))
const captureField = () => screen.getByRole('textbox', { name: 'Nota' })

it('captures a note, and undo gives the text back', async () => {
  const user = userEvent.setup()
  const onDone = vi.fn()
  render(<ToastHost />)
  const first = render(<QuickCapture onDone={onDone} />)
  expect(screen.getByRole('button', { name: 'Salvar' })).toBeDisabled()
  await user.type(captureField(), 'comprar pilhas')
  await user.click(screen.getByRole('button', { name: 'Salvar' }))
  await waitFor(() => expect(onDone).toHaveBeenCalledOnce())
  first.unmount()
  expect(await listNotes()).toMatchObject([{ body: 'comprar pilhas' }])

  // Something newer was typed before undoing: both texts are kept.
  const second = render(<QuickCapture onDone={onDone} />)
  expect(captureField()).toHaveValue('')
  await user.type(captureField(), 'outra')
  second.unmount()
  await user.click(screen.getByRole('button', { name: 'Desfazer' }))
  await waitFor(async () => expect(await listNotes()).toEqual([]))
  expect(await listEvents()).toEqual([])
  render(<QuickCapture onDone={onDone} />)
  expect(captureField()).toHaveValue('comprar pilhas\n\noutra')
})

it('loses no text when edited or repeated saves are undone', async () => {
  const user = userEvent.setup()
  render(<ToastHost />)
  for (const text of ['primeira', 'segunda']) {
    const { unmount } = render(<QuickCapture onDone={() => {}} />)
    await user.type(captureField(), text)
    await user.click(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(captureField()).toHaveValue(''))
    unmount()
  }
  const first = (await listNotes()).find((n) => n.body === 'primeira')!
  await updateNote(first.id, { body: 'primeira, com mais coisas' })
  for (let left = 2; left > 0; left--) {
    await user.click(screen.getAllByRole('button', { name: /^Desfazer/ })[0]!)
    await waitFor(async () => expect(await listNotes()).toHaveLength(left - 1))
  }
  render(<QuickCapture onDone={() => {}} />)
  expect((captureField() as HTMLTextAreaElement).value.split('\n\n').sort()).toEqual(['primeira, com mais coisas', 'segunda'])
})

it('keeps the capture draft after closing and saves once with Ctrl+Enter', async () => {
  const user = userEvent.setup()
  const onDone = vi.fn()
  const { unmount } = render(<QuickCapture onDone={onDone} />)
  await user.type(captureField(), 'meia ideia')
  unmount()
  render(<QuickCapture onDone={onDone} />)
  expect(captureField()).toHaveValue('meia ideia')
  fireEvent.keyDown(captureField(), { key: 'Enter', ctrlKey: true })
  fireEvent.keyDown(captureField(), { key: 'Enter', ctrlKey: true })
  await waitFor(() => expect(onDone).toHaveBeenCalled())
  expect(await listNotes()).toHaveLength(1)
})

it('saves edits even when closed right after typing', async () => {
  const note = await createNote('antes')
  const { unmount } = render(<Screen path={[note.id]} />)
  await edit()
  const body = await screen.findByLabelText('Texto')
  fireEvent.change(body, { target: { value: 'depois' } })
  fireEvent.change(body, { target: { value: 'depois de tudo' } })
  unmount()
  await waitFor(async () => expect(await getNote(note.id)).toMatchObject({ body: 'depois de tudo' }))
})

it('does not touch a note that was only opened', async () => {
  const user = userEvent.setup()
  const note = await createNote('igual')
  const { unmount } = render(<Screen path={[note.id]} />)
  await edit()
  await user.click(await screen.findByLabelText('Texto'))
  await user.click(screen.getByLabelText('Tags (opcional)'))
  await user.tab()
  unmount()
  expect(await getNote(note.id)).toEqual(note)
})

it('adds, suggests and removes tags', async () => {
  const user = userEvent.setup()
  const other = await createNote('outra')
  await updateNote(other.id, { tags: ['Trabalho'] })
  const note = await createNote('texto')
  render(<Screen path={[note.id]} />)
  await edit()
  const field = await screen.findByLabelText('Tags (opcional)')
  await user.type(field, '#casa{Enter}')
  await user.type(field, 'rua,')
  await user.type(field, 'tra')
  await user.click(await screen.findByRole('button', { name: 'Adicionar tag Trabalho' }))
  await user.click(screen.getByRole('button', { name: 'Remover tag rua' }))
  expect(field).toHaveValue('')
  expect(await screen.findByText('Salvo')).toBeInTheDocument()
  await waitFor(async () => expect((await getNote(note.id))!.tags).toEqual(['casa', 'Trabalho']))
  await user.type(field, 'solta')
  await user.click(screen.getByLabelText('Texto'))
  await waitFor(async () => expect((await getNote(note.id))!.tags).toEqual(['casa', 'Trabalho', 'solta']))
})

it('deletes from the editor, returns to the list and offers undo', async () => {
  const user = userEvent.setup()
  const note = await createNote('texto')
  window.location.hash = `/notas/${note.id}`
  render(
    <>
      <Screen path={[note.id]} />
      <ToastHost />
    </>,
  )
  await user.click(await screen.findByRole('button', { name: 'Excluir nota' }))
  expect(await screen.findByText('Nota excluída')).toBeInTheDocument()
  expect(window.location.hash).toBe('#/notas')
  expect(await getNote(note.id)).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Desfazer' }))
  await waitFor(async () => expect(await getNote(note.id)).toEqual(note))
})

it('shows a way back for an unknown note', async () => {
  render(<Screen path={['nada']} />)
  expect(await screen.findByRole('link', { name: 'Ver todas as notas' })).toHaveAttribute('href', '#/notas')
})

it('lists, searches and filters notes, keeping the search when coming back', async () => {
  const user = userEvent.setup()
  const { unmount } = render(<Screen path={[]} />)
  expect(await screen.findByText('Nenhuma nota ainda')).toBeInTheDocument()
  const bread = await createNote('Pão\ncom manteiga')
  await updateNote(bread.id, { tags: ['cozinha'] })
  await createNote('Ligar para o banco')
  await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(2))

  await user.type(screen.getByRole('searchbox', { name: 'Buscar notas' }), 'pao')
  const card = within(screen.getByRole('listitem'))
  expect(card.getByRole('heading', { name: 'Pão' })).toBeInTheDocument()
  expect(card.getByRole('link')).toHaveAttribute('href', `#/notas/${bread.id}`)
  unmount()
  render(<Screen path={[]} />)
  expect(await screen.findByRole('searchbox')).toHaveValue('pao')

  await user.type(screen.getByRole('searchbox'), ' xyz')
  await user.click(screen.getByRole('button', { name: 'Limpar busca' }))
  await user.click(screen.getByRole('button', { name: 'cozinha' }))
  expect(screen.getByRole('button', { name: 'cozinha' })).toHaveAttribute('aria-pressed', 'true')
  expect(screen.getAllByRole('listitem')).toHaveLength(1)
  await user.click(screen.getByRole('button', { name: 'cozinha' }))
  expect(screen.getAllByRole('listitem')).toHaveLength(2)
})

it('summarizes the two latest notes', async () => {
  render(<TodaySummary />)
  expect(await screen.findByText(/Nenhuma nota ainda/)).toBeInTheDocument()
  for (const text of ['um', 'dois', 'três']) await createNote(text)
  expect(await screen.findByText('3 notas')).toBeInTheDocument()
  expect(screen.getAllByRole('listitem')).toHaveLength(2)
})

it('sends a note to another app, and closing the share sheet is not an error', async () => {
  const user = userEvent.setup()
  const note = await createNote('comprar pilhas')
  const share = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new DOMException('', 'AbortError')).mockRejectedValueOnce(new Error('x'))
  Object.defineProperty(navigator, 'share', { value: share, configurable: true })
  try {
    render(<><Screen path={[note.id]} /><ToastHost /></>)
    const button = await screen.findByRole('button', { name: 'Compartilhar nota' })
    await user.click(button)
    expect(share).toHaveBeenCalledWith({ text: 'comprar pilhas' })
    await user.click(button)
    expect(screen.queryByText(/Não deu para compartilhar/)).not.toBeInTheDocument()
    await user.click(button)
    expect(await screen.findByText(/Não deu para compartilhar/)).toBeInTheDocument()
  } finally {
    Reflect.deleteProperty(navigator, 'share')
  }
})

it('shows where the searched word is', async () => {
  await createNote('Viagem\numa linha\noutra\nmais uma\nlevar carregador')
  render(<Screen path={[]} />)
  await userEvent.type(await screen.findByRole('searchbox', { name: 'Buscar notas' }), 'carreg')
  expect((await screen.findByText('carregador')).tagName).toBe('MARK')
  await userEvent.clear(screen.getByRole('searchbox', { name: 'Buscar notas' }))
})
