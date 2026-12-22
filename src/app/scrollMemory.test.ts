import { expect, it } from 'vitest'
import { createScrollMemory } from './scrollMemory'

it('returns to the old place only when going back', () => {
  const memory = createScrollMemory()
  const go = (from: string, top: number, to: string) => {
    memory.leave(from, top)
    return memory.enter(to)
  }
  expect(go('/treino', 500, '/historico')).toBe(0)
  expect(go('/historico', 80, '/treino')).toBe(500)
  // Opened again: the history starts at the top.
  expect(go('/treino', 520, '/historico')).toBe(0)
  expect(go('/historico', 0, '/notas')).toBe(0)
  expect(go('/notas', 40, '/historico')).toBe(0)
  expect(go('/historico', 0, '/treino')).toBe(520)
})
