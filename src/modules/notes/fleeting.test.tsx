import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { createBackup, db } from '@/shared/db'
import { ToastHost } from '@/shared/ui'
import { createNote, deleteNote, getNote, listNotes, lockNote, obsidianUrl, searchNotes, setPinned, unlockNote, updateLockedNote, updateNote } from './data'
import { lockStore } from './lockStore'
import { QuickCapture } from './QuickCapture'
import { hoursToReview } from './review'
import { Screen } from './Screen'
import { createKey, decrypt, openKey } from './secret'

afterEach(() => act(() => lockStore.set(null)))
const button = (name: string) => screen.findByRole('button', { name })

it('counts 48 hours from the creation, except for pinned and reviewed notes', () => {
  const createdAt = '2026-12-20T12:00:00.000Z'
  const at = (iso: string) => hoursToReview({ pinned: false, reviewedAt: null, createdAt }, Date.parse(iso))
  expect(at('2026-12-20T11:59:30Z')).toBe(48)
  expect(at('2026-12-20T12:00:00Z')).toBe(48)
  expect(at('2026-12-22T11:59:00Z')).toBe(1)
  expect(at('2026-12-22T12:00:00Z')).toBe(0)
  expect(at('2027-01-01T12:00:00Z')).toBe(0)
  expect(hoursToReview({ pinned: true, reviewedAt: null, createdAt }, Date.now())).toBeNull()
  expect(hoursToReview({ pinned: false, reviewedAt: createdAt, createdAt }, Date.now())).toBeNull()
})

it('captures title and tags together, and undo gives everything back', async () => {
  const other = await createNote('x')
  await updateNote(other.id, { tags: ['Casa'] })
  render(<><QuickCapture onDone={() => {}} /><ToastHost /></>)
  await userEvent.type(screen.getByLabelText('Título (opcional)'), 'Lista')
  await userEvent.type(screen.getByLabelText('Nota'), 'pilhas')
  await userEvent.type(screen.getByRole('textbox', { name: /^Tags/ }), 'rua')
  await userEvent.click(await button('Adicionar tag Casa'))
  await userEvent.click(await button('Salvar'))
  await waitFor(async () => expect(await listNotes()).toHaveLength(2))
  expect((await listNotes()).find((n) => n.id !== other.id)).toMatchObject({ title: 'Lista', body: 'pilhas', tags: ['rua', 'Casa'] })
  await userEvent.click(await button('Desfazer'))
  await waitFor(() => expect(screen.getByLabelText('Nota')).toHaveValue('pilhas'))
  expect(screen.getByLabelText('Título (opcional)')).toHaveValue('Lista')
  expect(screen.getByRole('textbox', { name: /^Tags/ })).toHaveValue('rua, Casa')
})

it('keeps pinned notes first without changing when they were edited', async () => {
  const first = await createNote('um')
  await createNote('dois')
  await setPinned(first.id, true)
  expect(await listNotes()).toMatchObject([{ id: first.id, updatedAt: first.updatedAt }, { body: 'dois' }])
})

it('makes an address for Obsidian', async () => {
  const note = await createNote('# A/B: c\ntexto & mais', { tags: ['casa nova'] })
  const url = new URL(obsidianUrl(note))
  expect(url.href).toMatch(/^obsidian:\/\/new\?/)
  expect(url.searchParams.get('name')).toBe('A B c')
  expect(url.searchParams.get('content')).toBe('---\ntags:\n  - "casa-nova"\n---\n\n# A/B: c\ntexto & mais')
})

it('never leaves the text of a locked note readable, and saves edits in order', async () => {
  const note = await createNote('meu segredo')
  const key = await createKey('senha boa')
  // Typed right before locking.
  void updateNote(note.id, { body: 'meu segredo novo' })
  await lockNote(note.id, key)
  expect(JSON.stringify(await createBackup())).not.toContain('segredo')
  expect(searchNotes(await listNotes(), 'segredo')).toEqual([])
  await expect(updateNote(note.id, { body: 'aberto' })).rejects.toThrow()

  const long = 'á'.repeat(200_000)
  await Promise.all([updateLockedNote(note.id, { body: long }, key), updateLockedNote(note.id, { body: 'fim', title: ' T ' }, key)])
  const saved = (await getNote(note.id))!
  expect(saved).toMatchObject({ body: '', title: 'T' })
  expect(await openKey('senha ruim', saved.secret!)).toBeNull()
  expect(await decrypt((await openKey('senha boa', saved.secret!))!, saved.secret!)).toBe('fim')

  const undo = await deleteNote(note.id)
  await undo!()
  await unlockNote(note.id, key)
  expect(await getNote(note.id)).toMatchObject({ body: 'fim', secret: null })
})

it('locks a note on screen, asks for the password on coming back and refuses a wrong one', async () => {
  const user = userEvent.setup()
  const note = await createNote('**segredo**')
  render(<><Screen path={[note.id]} /><ToastHost /></>)
  expect((await screen.findByText('segredo')).tagName).toBe('STRONG')
  await user.click(await button('Travar com senha'))
  await user.type(await screen.findByLabelText('Nova senha'), 'senha boa')
  await user.type(screen.getByLabelText('Repita a senha'), 'senha bao')
  await user.click(await button('Travar nota'))
  expect(await screen.findByText('As duas senhas estão diferentes.')).toBeVisible()
  await user.clear(screen.getByLabelText('Repita a senha'))
  await user.type(screen.getByLabelText('Repita a senha'), 'senha boa')
  await user.click(await button('Travar nota'))
  expect(await screen.findByText('Nota travada')).toBeVisible()
  expect((await getNote(note.id))!.secret).not.toBeNull()
  // The screen of the locked note takes the place of the open one.
  await button('Tirar senha')
  expect(await screen.findByText('segredo')).toBeInTheDocument()

  const hidden = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
  act(() => void document.dispatchEvent(new Event('visibilitychange')))
  hidden.mockRestore()
  expect(screen.queryByText('segredo')).not.toBeInTheDocument()
  await user.type(await screen.findByLabelText('Senha'), 'errada{Enter}')
  expect(await screen.findByText(/Senha errada/)).toBeVisible()
  await user.clear(screen.getByLabelText('Senha'))
  await user.type(screen.getByLabelText('Senha'), 'senha boa{Enter}')
  await user.click(await button('Editar nota'))
  await user.type(screen.getByLabelText('Texto'), ' novo')
  await screen.findByText('Salvo')
  await waitFor(async () => expect(await decrypt(lockStore.get()!, (await getNote(note.id))!.secret!)).toBe('**segredo** novo'))
  await user.click(await button('Tirar senha'))
  await waitFor(async () => expect(await getNote(note.id)).toMatchObject({ body: '**segredo** novo', secret: null }))
})

it('checks a task while reading, and marks the note as reviewed with undo', async () => {
  const user = userEvent.setup()
  const note = await createNote('- [ ] pagar')
  await db.notes.update(note.id, { createdAt: '2026-01-01T10:00:00.000Z' })
  const list = render(<Screen path={[]} />)
  await user.click(await button('1 nota para revisar'))
  expect(screen.getByRole('listitem')).toHaveTextContent('Hora de revisar')
  list.unmount()

  render(<><Screen path={[note.id]} /><ToastHost /></>)
  await user.click(await screen.findByRole('checkbox', { name: 'pagar' }))
  await waitFor(async () => expect((await getNote(note.id))!.body).toBe('- [x] pagar'))
  await user.click(await button('Já revisei'))
  await waitFor(() => expect(screen.queryByRole('region', { name: 'Revisão' })).not.toBeInTheDocument())
  await user.click(await button('Desfazer'))
  expect(await screen.findByRole('region', { name: 'Revisão' })).toBeVisible()
})

function leaveAndReturn() {
  const hidden = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
  act(() => void document.dispatchEvent(new Event('visibilitychange')))
  hidden.mockRestore()
  act(() => void document.dispatchEvent(new Event('visibilitychange')))
}

it('does not open a locked note when the app left the screen while the password was checked', async () => {
  const user = userEvent.setup()
  const note = await createNote('segredo')
  await lockNote(note.id, await createKey('senha boa'))
  render(<Screen path={[note.id]} />)
  await user.type(await screen.findByLabelText('Senha'), 'senha boa{Enter}')
  leaveAndReturn()
  expect(await screen.findByText(/O app saiu da tela/)).toBeVisible()
  expect(lockStore.get()).toBeNull()
  expect(screen.queryByText('segredo')).toBeNull()
})

it('locks the text on screen even when its save had failed, and goes to the second field with Enter', async () => {
  const user = userEvent.setup()
  const note = await createNote('antes')
  render(<Screen path={[note.id]} />)
  await user.click(await button('Editar nota'))
  const put = vi.spyOn(db.notes, 'put').mockRejectedValueOnce(new Error('full'))
  await user.type(screen.getByLabelText('Texto'), '!')
  await screen.findByText(/^Não foi possível salvar/)
  put.mockRestore()
  await user.click(await button('Travar com senha'))
  await user.type(await screen.findByLabelText('Nova senha'), 'senha boa{Enter}')
  expect(screen.getByLabelText('Repita a senha')).toHaveFocus()
  await user.keyboard('senha boa{Enter}')
  await waitFor(async () => expect((await getNote(note.id))!.secret).not.toBeNull())
  const { secret } = (await getNote(note.id))!
  expect(await decrypt((await openKey('senha boa', secret!))!, secret!)).toBe('antes!')
})

it('makes the Obsidian address of a name cut at an emoji', async () => {
  const note = await createNote('a'.repeat(79) + '😀 resto \ud83d')
  expect(new URL(obsidianUrl(note)).searchParams.get('name')).toBe('a'.repeat(79) + '😀')
})

it('takes the whole title to Obsidian when its name was cut', async () => {
  const title = 'Série: ' + 'azul '.repeat(20).trim()
  const url = new URL(obsidianUrl(await createNote('texto', { title, tags: [] })))
  expect(url.searchParams.get('content')).toBe(`# ${title}\n\ntexto`)
  expect(new URL(obsidianUrl(await createNote('texto', { title: 'Curto', tags: [] }))).searchParams.get('content')).toBe('texto')
})
