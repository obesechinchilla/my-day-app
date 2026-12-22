import { expect, it } from 'vitest'
import { normalize } from '@/shared/lib/text'
import { EXERCISES, findExercises } from './exercises'

it('has no repeated names', () => {
  expect(new Set(EXERCISES.map(normalize)).size).toBe(EXERCISES.length)
})

it('matches every word, in any order, ignoring case and accents', () => {
  expect(findExercises('CORDA triceps', [])).toEqual(['Tríceps na polia com corda'])
  expect(findExercises('leg 45', [])).toEqual(['Leg press 45°'])
  expect(findExercises('supino xyz', [])).toEqual([])
})

it('puts names that start with the text first, up to five', () => {
  const found = findExercises('elevação', [])
  expect(found).toHaveLength(5)
  expect(findExercises('barra', []).slice(0, 2)).toEqual(['Barra fixa', 'Barra fixa com pegada supinada'])
})

it("puts the user's own names first and in place of the listed one", () => {
  const found = findExercises('remada', ['Minha remada', 'remada BAIXA'])
  expect(found.slice(0, 2)).toEqual(['remada BAIXA', 'Minha remada'])
  expect(found).not.toContain('Remada baixa')
})

it('is empty without text or once the text is one of the names', () => {
  expect(findExercises('  ', ['Supino'])).toEqual([])
  expect(findExercises('supino ', ['Supino'])).toEqual([])
  expect(findExercises('puxada frontal', [])).toEqual([])
})
