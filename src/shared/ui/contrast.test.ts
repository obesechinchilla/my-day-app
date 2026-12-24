import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

const css = readFileSync('src/index.css', 'utf8')
const tokens = Object.fromEntries(
  [...css.matchAll(/--color-([\w-]+): light-dark\((#\w{6}), (#\w{6})\)/g)].map((m) => [m[1]!, [m[2]!, m[3]!] as const]),
)
const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]
  return (hi + 0.05) / (lo + 0.05)
}

const TONES = ['planner', 'calories', 'workout', 'notes', 'sleep', 'essentials', 'teal', 'red', 'brown', 'gray']
const text: [string, string][] = [
  ['ink', 'canvas'], ['ink', 'surface'], ['muted', 'canvas'], ['muted', 'surface'], ['danger', 'canvas'], ['danger', 'surface'],
  ['hero-ink', 'hero'], ['hero-muted', 'hero'], ['hero-accent', 'hero'],
  ...TONES.flatMap((t): [string, string][] => [
    [`${t}-ink`, t], [`${t}-ink`, 'canvas'], [`${t}-ink`, 'surface'], ['ink', t], ['on-strong', `${t}-strong`],
  ]),
]
const graphics: [string, string][] = [
  ['control', 'canvas'], ['control', 'surface'],
  ...TONES.flatMap((t): [string, string][] => [[`${t}-strong`, 'surface'], [`${t}-strong`, 'canvas'], [`${t}-strong`, t]]),
]

it.each(text)('%s on %s has 4.5:1 in both themes', (fg, bg) => {
  for (const i of [0, 1] as const) expect(contrast(tokens[fg]![i], tokens[bg]![i])).toBeGreaterThanOrEqual(4.5)
})
it.each(graphics)('%s on %s has 3:1 in both themes', (fg, bg) => {
  for (const i of [0, 1] as const) expect(contrast(tokens[fg]![i], tokens[bg]![i])).toBeGreaterThanOrEqual(3)
})
