/** Everyday names, without accents, and how the list calls the same food. Never a food that is only similar. */
const SYNONYMS: [everyday: string, listed: string[]][] = [
  ['strogonoff', ['estrogonofe']],
  ['strogonofe', ['estrogonofe']],
  ['estrogonoff', ['estrogonofe']],
  ['file de frango', ['peito de frango']],
  ['bife', ['contrafile', 'patinho', 'alcatra', 'coxao mole']],
  ['peixe', ['merluza', 'pescada', 'salmao', 'sardinha', 'atum', 'bacalhau']],
  ['aipim', ['mandioca']],
  ['macaxeira', ['mandioca']],
  ['jerimum', ['abobora']],
  ['mexerica', ['tangerina']],
  ['bergamota', ['tangerina']],
  ['mucarela', ['mussarela']],
  ['muzarela', ['mussarela']],
  ['pao de sal', ['pao frances']],
  ['cacetinho', ['pao frances']],
  ['coca-cola', ['refrigerante de cola']],
  ['coca cola', ['refrigerante de cola']],
  ['espaguete', ['macarrao']],
]

/** The normalized text, and the same text with each everyday name changed to the listed ones. */
export function withSynonyms(typed: string): string[] {
  const others = SYNONYMS.flatMap(([everyday, listed]) => {
    const whole = new RegExp(`(^|\\s)${everyday}(?=\\s|$)`)
    return whole.test(typed) ? listed.map((name) => typed.replace(whole, `$1${name}`)) : []
  })
  return [typed, ...others]
}
