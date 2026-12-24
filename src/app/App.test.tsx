import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { createBackup, db } from '@/shared/db'
import { recordAction, undoAction } from '@/shared/gamification'
import { nowIso } from '@/shared/lib/dates'
import { navigate } from '@/shared/lib/router'
import { showToast, ToastHost } from '@/shared/ui'
import { App } from './App'
import { ErrorBoundary } from './ErrorBoundary'
import { MODULES } from './modules'

const action = { id: 'planner.complete', moduleId: 'planner', label: '', xp: 10, dailyLimit: 6 }
const note = (id: string) => ({ id, body: 'Guardada', title: '', tags: [], pinned: false, reviewedAt: null, secret: null, createdAt: nowIso(), updatedAt: nowIso() })

describe('navigation', () => {
  it('opens every module and marks it as current', async () => {
    render(<App />)
    const nav = screen.getByRole('navigation', { name: 'Principal' })
    for (const m of MODULES) {
      const link = within(nav).getByRole('link', { name: m.shortName })
      await userEvent.click(link)
      // Loading may replace the heading.
      await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: m.name })).toBeVisible())
      expect(link).toHaveAttribute('aria-current', 'page')
    }
  })
  it('opens from "Mais" the modules that do not fit in the bar', async () => {
    render(<App />)
    for (const m of MODULES.slice(3)) {
      await userEvent.click(screen.getByRole('button', { name: 'Mais' }))
      await userEvent.click(within(await screen.findByRole('dialog', { name: 'Mais módulos' })).getByRole('link', { name: m.name }))
      await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: m.name })).toBeVisible())
      expect(screen.queryByRole('dialog')).toBeNull()
    }
  })
  it('closes "Mais" when going back, and tells where the open module is', async () => {
    window.location.hash = '/sono'
    render(<App />)
    const more = screen.getByRole('button', { name: 'Mais' })
    await waitFor(() => expect(more).toHaveAttribute('aria-current', 'true'))
    await userEvent.click(more)
    expect(within(await screen.findByRole('dialog')).getByRole('link', { name: 'Sono' })).toHaveAttribute('aria-current', 'page')
    act(() => navigate('/planejamento'))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    // The opener stays, or the screen gets the focus: never the page.
    expect(document.activeElement).not.toBe(document.body)
  })
  it('shows a way back from an unknown address', async () => {
    window.location.hash = '/nada'
    render(<App />)
    expect(await screen.findByRole('link', { name: 'Ir para Hoje' })).toBeVisible()
  })
  it('closes quick capture when the screen changes, keeping the text', async () => {
    window.location.hash = '/calorias'
    render(<App />)
    await userEvent.click(await screen.findByRole('button', { name: 'Anotar uma ideia' }))
    await userEvent.keyboard('meia ideia')
    act(() => navigate('/notas'))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await userEvent.click(screen.getByRole('button', { name: 'Anotar uma ideia' }))
    expect(screen.getByRole('textbox', { name: 'Nota' })).toHaveValue('meia ideia')
  })
  it('opens quick capture with one tap from any screen, focused on the text', async () => {
    window.location.hash = '/ajustes'
    render(<App />)
    await userEvent.click(screen.getByRole('button', { name: 'Anotar uma ideia' }))
    expect(within(screen.getByRole('dialog')).getByRole('textbox', { name: 'Nota' })).toHaveFocus()
  })
})

describe('rewards', () => {
  it('announces new XP and achievements, but not history already there', async () => {
    await recordAction(action, 'old')
    render(<App />)
    await screen.findByText('10 de 100 XP')
    expect(screen.queryByText(/^\+\d+ XP$/)).toBeNull()
    await act(() => recordAction({ ...action, xp: 90 }, 'new'))
    expect(await screen.findByText('+90 XP')).toBeInTheDocument()
    expect(screen.getByText('Você chegou ao nível 2')).toBeInTheDocument()
  })
})

describe('settings', () => {
  const upload = async (text: string) => {
    window.location.hash = '/ajustes'
    render(<App />)
    await userEvent.upload(await screen.findByLabelText('Arquivo de cópia'), new File([text], 'b.json', { type: 'application/json' }))
  }
  it('imports a backup after confirmation and can undo it', async () => {
    await db.notes.add(note('from-backup'))
    const text = JSON.stringify(await createBackup())
    await db.notes.clear()
    await db.notes.add(note('current'))
    await upload(text)
    await userEvent.click(await screen.findByRole('button', { name: 'Trocar pelos dados da cópia' }))
    await waitFor(async () => expect(await db.notes.toCollection().primaryKeys()).toEqual(['from-backup']))
    // Looking around first does not take the way back away.
    act(() => navigate('/'))
    await screen.findByRole('heading', { level: 1, name: 'Hoje' })
    act(() => navigate('/ajustes'))
    await userEvent.click(await screen.findByRole('button', { name: 'Voltar aos dados de antes' }))
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Voltar aos dados de antes' }))
    await waitFor(async () => expect(await db.notes.toCollection().primaryKeys()).toEqual(['current']))
  })
  it('goes back to the own data after a wrong file and then another, dropping undos made in between', async () => {
    const undo = vi.fn()
    const file = async (id: string) => {
      await db.notes.clear()
      await db.notes.add(note(id))
      return new File([JSON.stringify(await createBackup())], 'b.json', { type: 'application/json' })
    }
    const [wrong, right] = [await file('wrong'), await file('right')]
    await file('own')
    window.location.hash = '/ajustes'
    render(<><App /><ToastHost /></>)
    for (const [f, id] of [[wrong, 'wrong'], [right, 'right']] as const) {
      await userEvent.upload(await screen.findByLabelText('Arquivo de cópia'), f)
      await userEvent.click(await screen.findByRole('button', { name: 'Trocar pelos dados da cópia' }))
      await waitFor(async () => expect(await db.notes.toCollection().primaryKeys()).toEqual([id]))
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    }
    await db.notes.add(note('written-after'))
    act(() => showToast('Nota excluída', { undo }))
    // One import at a time, so what is in between is never skipped.
    for (const id of ['wrong', 'own']) {
      await userEvent.click(await screen.findByRole('button', { name: 'Voltar aos dados de antes' }))
      await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Voltar aos dados de antes' }))
      await waitFor(async () => expect(await db.notes.toCollection().primaryKeys()).toEqual([id]))
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    }
    expect(screen.queryByRole('button', { name: 'Voltar aos dados de antes' })).toBeNull()
    await waitFor(() => expect(screen.queryByRole('button', { name: /Desfazer/ })).toBeNull())
  })
  it('explains a bad file and changes nothing', async () => {
    await db.notes.add(note('current'))
    await upload('oops')
    expect(await screen.findByRole('alert')).toHaveTextContent('não é uma cópia do Meu dia')
    expect(await db.notes.count()).toBe(1)
  })
  it('remembers the theme', async () => {
    window.location.hash = '/ajustes'
    render(<App />)
    await userEvent.click(screen.getByRole('radio', { name: 'Escuro' }))
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(localStorage.getItem('theme')).toBe('dark')
    await userEvent.click(screen.getByRole('radio', { name: 'Automático' }))
    expect(document.documentElement.dataset.theme).toBeUndefined()
  })
})

it('contains a failing screen and recovers on navigation', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const Broken = () => {
    throw new Error('boom')
  }
  const { rerender } = render(<ErrorBoundary resetKey="a"><Broken /></ErrorBoundary>)
  expect(screen.getByText('Esta parte não abriu')).toBeVisible()
  rerender(<ErrorBoundary resetKey="b"><p>Tudo certo</p></ErrorBoundary>)
  expect(screen.getByText('Tudo certo')).toBeVisible()
})

it('takes the reward away when what it was for is undone', async () => {
  render(<App />)
  await screen.findByText(/de 100 XP/)
  await recordAction({ id: 'notes.create', moduleId: 'notes', xp: 5, dailyLimit: 3 } as Parameters<typeof recordAction>[0], 'n1')
  expect(await screen.findByText('+5 XP')).toBeInTheDocument()
  await undoAction({ id: 'notes.create' } as Parameters<typeof undoAction>[0], 'n1')
  await waitFor(() => expect(screen.queryByText('+5 XP')).toBeNull())
})
