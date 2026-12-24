import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import { createBackup, db, parseBackup, restoreBackup } from '@/shared/db'
import { ToastHost } from '@/shared/ui'
import { createNote, deleteNote, describeNote, getNote, listNotes, lockNote, noteText, unlockNote } from './data'
import { readImage } from './imageFile'
import { addImage, CAPTURE, listImages, removeImage } from './images'
import { imageIds, imageRef, insertImage, withoutImage } from './imageText'
import { QuickCapture } from './QuickCapture'
import { Screen } from './Screen'
import { createKey } from './secret'

vi.mock('./imageFile', async (original) => ({ ...(await original<typeof import('./imageFile')>()), readImage: vi.fn() }))
const SRC = 'data:image/jpeg;base64,AAAA'
beforeEach(() => {
  vi.mocked(readImage).mockResolvedValue(SRC)
})
const photo = () => new File(['x'], 'foto.png', { type: 'image/png' })

it('puts an image below the line of the cursor and takes it out leaving the text as it was', () => {
  const { body, end } = insertImage('um\ndois', 'a1', 1)
  expect(body).toBe('um\n\n![](imagem:a1)\ndois')
  expect(body.slice(0, end)).toBe('um\n\n![](imagem:a1)')
  expect(insertImage('', 'a1', 0).body).toBe('![](imagem:a1)')
  expect(imageIds(insertImage(body, 'b2', end).body)).toEqual(['a1', 'b2'])
  expect(withoutImage(body, 'a1')).toBe('um\ndois')
  expect(withoutImage(body, 'zz')).toBe(body)
  expect(withoutImage('um\n\n![](imagem:a)\n\n![x](imagem:b)')).toBe('um')
  expect(withoutImage('um\n\n![](imagem:a)\n\ndois')).toBe('um\n\ndois')
})

it('names images in lists and in text for other apps', async () => {
  const note = await createNote('![](imagem:a1)\n\n![Esboço](imagem:b2)')
  expect(describeNote(note)).toEqual({ heading: 'Imagem', preview: 'Esboço' })
  expect(noteText(note)).toBe('(imagem)\n\n(Esboço)')
})

it('takes the images away with the note, and brings them back', async () => {
  const note = await createNote('a')
  await addImage(note.id, SRC)
  const undo = await deleteNote(note.id)
  expect(await db.noteImages.count()).toBe(0)
  await undo!()
  expect(await listImages(note.id)).toMatchObject([{ src: SRC }])
})

it('encrypts the images of a locked note', async () => {
  const note = await createNote('a')
  const id = await addImage(note.id, SRC)
  const key = await createKey('senha')
  await lockNote(note.id, key)
  await expect(addImage(note.id, SRC)).rejects.toThrow()
  await addImage(note.id, SRC, key)
  expect(JSON.stringify(await db.noteImages.toArray())).not.toContain('data:image')
  expect(await listImages(note.id)).toEqual([])
  expect(await listImages(note.id, key)).toMatchObject([{ id, src: SRC }, { src: SRC }])
  await unlockNote(note.id, key)
  expect(await listImages(note.id)).toHaveLength(2)
  expect((await db.noteImages.toArray()).every((i) => i.secret === null)).toBe(true)
})

it('goes in the copy of the data', async () => {
  const note = await createNote('a')
  await addImage(note.id, SRC)
  const copy = parseBackup(JSON.stringify(await createBackup()))
  await deleteNote(note.id)
  await restoreBackup(copy)
  expect(await listImages(note.id)).toMatchObject([{ src: SRC }])
})

it('captures a note with only an image, and undo gives it back', async () => {
  const user = userEvent.setup()
  const { container } = render(<><QuickCapture onDone={() => {}} /><ToastHost /></>)
  await user.upload(container.querySelector<HTMLInputElement>('input[type=file]')!, [photo()])
  expect(await screen.findByRole('img', { name: 'Imagem 1' })).toHaveAttribute('src', SRC)
  await user.click(screen.getByRole('button', { name: 'Salvar' }))
  await waitFor(async () => expect(await listNotes()).toHaveLength(1))
  const [note] = await listNotes()
  const [image] = await listImages(note!.id)
  expect(note!.body).toBe(imageRef(image!.id))
  await waitFor(() => expect(screen.queryByRole('img')).toBeNull())
  await user.click(screen.getByRole('button', { name: 'Desfazer' }))
  expect(await screen.findByRole('img', { name: 'Imagem 1' })).toBeVisible()
  expect([await listNotes(), (await listImages(CAPTURE)).length]).toEqual([[], 1])
  expect(screen.getByRole('textbox', { name: 'Nota' })).toHaveValue('')
})

it('adds, shows and removes an image while editing', async () => {
  const user = userEvent.setup()
  const note = await createNote('antes\ndepois')
  const { container } = render(<><Screen path={[note.id]} /><ToastHost /></>)
  await user.click(await screen.findByRole('button', { name: 'Editar nota' }))
  await user.upload(container.querySelector<HTMLInputElement>('input[type=file]')!, [photo()])
  await waitFor(async () => expect(imageIds((await getNote(note.id))!.body)).toHaveLength(1))
  await user.click(screen.getByRole('button', { name: 'Ver nota' }))
  expect(await screen.findByRole('img', { name: 'Imagem da nota' })).toHaveAttribute('src', SRC)
  await user.click(screen.getByRole('button', { name: 'Editar nota' }))
  await user.click(await screen.findByRole('button', { name: 'Remover imagem 1' }))
  await waitFor(async () => expect((await getNote(note.id))!.body).toBe('antes\ndepois'))
  expect(await listImages(note.id)).toEqual([])
  await user.click(screen.getByRole('button', { name: 'Desfazer' }))
  await waitFor(async () => expect(imageIds((await getNote(note.id))!.body)).toHaveLength(1))
  expect(await listImages(note.id)).toHaveLength(1)
})

it('still shows an image whose mark was erased from the text, and tells when one cannot be opened', async () => {
  const user = userEvent.setup()
  const note = await createNote('texto')
  await addImage(note.id, SRC)
  const { container } = render(<><Screen path={[note.id]} /><ToastHost /></>)
  expect(await screen.findByRole('img', { name: 'Imagem da nota' })).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Editar nota' }))
  vi.mocked(readImage).mockRejectedValue(new Error('x'))
  await user.upload(container.querySelector<HTMLInputElement>('input[type=file]')!, [photo()])
  expect(await screen.findByText('Não deu para abrir esta imagem.')).toBeVisible()
  expect(await removeImage('nada')).toBeNull()
})

it('waits for photos still loading, so none goes to the next note', async () => {
  let finish: (src: string) => void = () => {}
  vi.mocked(readImage).mockReturnValueOnce(new Promise((resolve) => (finish = resolve)))
  const user = userEvent.setup()
  const onDone = vi.fn()
  render(<QuickCapture onDone={onDone} />)
  await user.type(screen.getByLabelText('Nota'), 'praia')
  await user.upload(screen.getByLabelText('Escolher imagens'), photo())
  await user.click(screen.getByRole('button', { name: 'Salvar' }))
  expect(screen.getByRole('button', { name: 'Salvando' })).toBeInTheDocument()
  await user.type(screen.getByLabelText('Nota'), ' cedo')
  expect(onDone).not.toHaveBeenCalled()
  finish(SRC)
  await waitFor(() => expect(onDone).toHaveBeenCalledOnce())
  const [note] = await listNotes()
  expect(note!.body).toMatch(/^praia cedo\n\n!\[]\(imagem:/)
  expect([await listImages(note!.id), await listImages(CAPTURE)].map((l) => l.length)).toEqual([1, 0])
})

it('leaves the photo of an unfinished note out of the copy, and on the device', async () => {
  await createNote('salva')
  await addImage(CAPTURE, SRC)
  const copy = await createBackup()
  expect(copy.tables.noteImages).toEqual([])
  await restoreBackup(copy)
  expect(await listImages(CAPTURE)).toHaveLength(1)
})

it('keeps a tag half typed when the phone goes back, and writes at the end', async () => {
  const note = await createNote('Começo')
  const user = userEvent.setup()
  const page = render(<Screen path={[note.id]} />)
  await user.click(await screen.findByRole('button', { name: 'Editar nota' }))
  await user.keyboard(' e fim')
  await user.type(screen.getByLabelText('Tags (opcional)'), 'escultura')
  page.unmount()
  await waitFor(async () => expect(await getNote(note.id)).toMatchObject({ body: 'Começo e fim', tags: ['escultura'] }))
})
