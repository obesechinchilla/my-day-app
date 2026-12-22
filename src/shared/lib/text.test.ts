import { expect, it } from 'vitest'
import { normalize, parseDecimal } from './text'

it('normalizes accents and case', () => expect(normalize(' Pão de AÇÚCAR ')).toBe('pao de acucar'))
it('parses decimals written the Brazilian way', () => {
  expect(parseDecimal('62,5')).toBe(62.5)
  expect(parseDecimal('62.5')).toBe(62.5)
  expect(parseDecimal('0')).toBe(0)
  for (const bad of ['', '-1', 'abc', '1,2,3']) expect(parseDecimal(bad)).toBeNull()
})
