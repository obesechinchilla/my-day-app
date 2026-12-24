const EMOJI = /\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3/u

export const isEmoji = (text: string) => EMOJI.test(text)

/** The last emoji typed, whole even when made of several characters. */
export function lastEmoji(text: string): string | null {
  const parts = [...new Intl.Segmenter('pt-BR', { granularity: 'grapheme' }).segment(text)].map((s) => s.segment)
  return parts.findLast(isEmoji) ?? null
}
