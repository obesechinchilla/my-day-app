import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import { ToastHost } from '@/shared/ui'
import { createNote, getNote } from './data'
import { lastEmoji } from './emoji'
import { Screen } from './Screen'
import { ICON_GROUPS, ICONS } from './tagIcons'
import { deleteTag, listTags, saveTag } from './tags'

const LOOK = { name: 'Arte', color: 'blue', icon: 'palette' }

it('renames a tag in every note, whatever its spelling, without changing their date', async () => {
  const a = await createNote('a', { tags: ['ideia', 'arte'] })
  const b = await createNote('b', { tags: ['ARTE'] })
  expect(await saveTag('arte', { ...LOOK, name: ' #Ateliê ' })).toBe(true)
  expect(await getNote(a.id)).toEqual({ ...a, tags: ['ideia', 'Ateliê'] })
  expect((await getNote(b.id))!.tags).toEqual(['Ateliê'])
  expect((await listTags())[0]).toEqual({ name: 'Ateliê', color: 'blue', icon: 'palette', count: 2 })
  expect(await saveTag('Ateliê', { ...LOOK, name: 'Ideia' })).toBe(false)
  expect(await saveTag(null, { ...LOOK, name: 'atelie' })).toBe(false)
  expect(await saveTag('Ateliê', { ...LOOK, name: 'ATELIÊ' })).toBe(true)
  await expect(saveTag(null, { ...LOOK, name: ' #, ' })).rejects.toThrow()
})

it('creates a tag without notes and never makes two with a comma', async () => {
  await saveTag(null, { ...LOOK, name: 'a, b' })
  expect(await listTags()).toEqual([{ ...LOOK, name: 'a b', count: 0 }])
})

it('deletes a tag from the notes and puts it back', async () => {
  const a = await createNote('a', { tags: ['Arte', 'ideia'] })
  const b = await createNote('b', { tags: ['Arte'] })
  await saveTag('Arte', LOOK)
  const undo = await deleteTag('arte')
  expect([(await getNote(a.id))!.tags, (await getNote(b.id))!.tags]).toEqual([['ideia'], []])
  expect(await deleteTag('arte')).toBeNull()
  await undo!()
  expect(await getNote(a.id)).toEqual(a)
  expect((await listTags())[0]).toEqual({ ...LOOK, count: 2 })
})

it('has a lot of icons, each with its own key and name', () => {
  const all = ICON_GROUPS.flatMap((g) => g.icons)
  expect(all.length).toBeGreaterThan(150)
  expect(ICONS.size).toBe(all.length)
  expect(new Set(all.map(([, words]) => words)).size).toBe(all.length)
})

it('keeps a whole emoji', () => {
  expect([lastEmoji('👩‍🎨'), lastEmoji('a🎨🇧🇷'), lastEmoji('1️⃣'), lastEmoji('abc 1')]).toEqual(['👩‍🎨', '🇧🇷', '1️⃣', null])
})

it('creates, changes and deletes tags on the screen', async () => {
  const user = userEvent.setup()
  const note = await createNote('a', { tags: ['arte'] })
  render(<><Screen path={['tags']} /><ToastHost /></>)
  await user.click(await screen.findByRole('button', { name: 'Editar tag arte' }))
  expect(screen.getByLabelText('Nome')).toHaveValue('arte')
  await user.clear(screen.getByLabelText('Nome'))
  await user.click(screen.getByRole('button', { name: 'Salvar' }))
  expect(await screen.findByText('Escreva o nome da tag.')).toBeVisible()
  await user.type(screen.getByLabelText('Nome'), 'pintura')
  await user.click(screen.getByRole('button', { name: 'Azul' }))
  await user.type(screen.getByLabelText('Buscar ícone'), 'paleta{Enter}')
  const icons = within(screen.getByRole('group', { name: 'Arte e mídia' })).getAllByRole('button')
  expect(icons).toHaveLength(1)
  await user.click(icons[0]!)
  await user.click(screen.getByRole('button', { name: 'Salvar' }))
  await waitFor(async () => expect(await listTags()).toEqual([{ name: 'pintura', color: 'blue', icon: 'palette', count: 1 }]))

  await user.click(await screen.findByRole('button', { name: 'Nova tag' }))
  await user.type(screen.getByLabelText('Nome'), 'Pintura{Enter}')
  expect(await screen.findByText('Já existe uma tag com esse nome.')).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Fechar' }))

  await user.click(screen.getByRole('button', { name: 'Editar tag pintura' }))
  await user.click(screen.getByRole('button', { name: 'Excluir' }))
  expect(await screen.findByText('Nenhuma tag ainda')).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Desfazer' }))
  await waitFor(async () => expect((await getNote(note.id))!.tags).toEqual(['pintura']))
})
