import { normalize } from '@/shared/lib/text'

/** Common gym exercises, one name per movement. In each group, the most usual come first. */
export const EXERCISES = [
  // Chest
  'Supino reto com barra',
  'Supino reto com halteres',
  'Supino inclinado com halteres',
  'Supino inclinado com barra',
  'Supino reto na máquina',
  'Supino inclinado na máquina',
  'Supino reto no Smith',
  'Supino inclinado no Smith',
  'Supino declinado com barra',
  'Crucifixo reto com halteres',
  'Crucifixo inclinado com halteres',
  'Crucifixo na máquina (peck deck)',
  'Crossover na polia alta',
  'Crossover na polia baixa',
  'Flexão de braços',
  'Paralelas',
  'Pullover com halter',
  // Back
  'Puxada frontal',
  'Puxada frontal com triângulo',
  'Puxada frontal com pegada supinada',
  'Barra fixa',
  'Barra fixa com pegada supinada',
  'Barra fixa no graviton',
  'Remada baixa',
  'Remada baixa com pegada aberta',
  'Remada curvada com barra',
  'Remada curvada com halteres',
  'Remada unilateral com halter',
  'Remada cavalinho',
  'Remada na máquina',
  'Remada invertida',
  'Pulldown com braços estendidos',
  'Levantamento terra',
  'Extensão lombar no banco romano',
  'Encolhimento com halteres',
  'Encolhimento com barra',
  // Shoulders
  'Desenvolvimento com halteres',
  'Desenvolvimento com barra',
  'Desenvolvimento na máquina',
  'Desenvolvimento no Smith',
  'Desenvolvimento Arnold',
  'Elevação lateral',
  'Elevação lateral na polia',
  'Elevação lateral na máquina',
  'Elevação frontal com halteres',
  'Elevação frontal na polia',
  'Crucifixo inverso com halteres',
  'Crucifixo inverso na máquina',
  'Face pull',
  'Remada alta com barra',
  'Rotação externa na polia',
  // Biceps and forearms
  'Rosca direta com barra',
  'Rosca direta com barra W',
  'Rosca direta com halteres',
  'Rosca direta na polia',
  'Rosca alternada com halteres',
  'Rosca martelo com halteres',
  'Rosca martelo na polia com corda',
  'Rosca Scott com barra W',
  'Rosca Scott na máquina',
  'Rosca inclinada com halteres',
  'Rosca concentrada',
  'Rosca inversa com barra',
  'Rosca de punho com barra',
  // Triceps
  'Tríceps na polia com corda',
  'Tríceps na polia com barra',
  'Tríceps na polia com pegada inversa',
  'Tríceps testa com barra W',
  'Tríceps francês com halter',
  'Tríceps francês na polia',
  'Tríceps coice com halter',
  'Tríceps coice na polia',
  'Tríceps na máquina',
  'Supino fechado com barra',
  'Mergulho no banco',
  // Legs and glutes
  'Agachamento livre',
  'Agachamento no Smith',
  'Agachamento no hack',
  'Agachamento búlgaro',
  'Agachamento goblet',
  'Agachamento sumô com halter',
  'Leg press 45°',
  'Leg press horizontal',
  'Cadeira extensora',
  'Cadeira flexora',
  'Mesa flexora',
  'Cadeira adutora',
  'Cadeira abdutora',
  'Stiff com barra',
  'Stiff com halteres',
  'Levantamento terra sumô',
  'Afundo com halteres',
  'Passada com halteres',
  'Subida no banco',
  'Elevação pélvica com barra',
  'Elevação pélvica na máquina',
  'Glúteo na polia',
  'Glúteo na máquina',
  'Abdução de quadril na polia',
  // Calves
  'Panturrilha em pé na máquina',
  'Panturrilha sentado',
  'Panturrilha no leg press',
  // Abs
  'Abdominal supra',
  'Abdominal infra',
  'Abdominal oblíquo',
  'Abdominal bicicleta',
  'Abdominal na máquina',
  'Abdominal na polia com corda',
  'Elevação de pernas na barra fixa',
  'Prancha',
  'Prancha lateral',
  'Roda abdominal',
]

/**
 * Names with every typed word, in any order: the user's own first, each part beginning with those that
 * start with the text. Empty once the text already is one of the names.
 */
export function findExercises(text: string, own: string[], limit = 5): string[] {
  const typed = normalize(text)
  if (!typed) return []
  const words = typed.split(/\s+/)
  const seen = new Set<string>()
  const matching = (names: string[]) => {
    const found = names
      .map((name) => ({ name, key: normalize(name) }))
      .filter(({ key }) => !seen.has(key) && words.every((word) => key.includes(word)))
    for (const { key } of found) seen.add(key)
    return found.sort((a, b) => Number(b.key.startsWith(typed)) - Number(a.key.startsWith(typed)))
  }
  const found = [...matching(own), ...matching(EXERCISES)]
  return seen.has(typed) ? [] : found.slice(0, limit).map(({ name }) => name)
}

/** First words that say how it is done, not which muscle works. */
const VAGUE = new Set(['cadeira', 'mesa', 'elevacao', 'extensao'])
const firstWord = (name: string) => normalize(name).split(/\s+/)[0]!

/**
 * Before anything is typed: the same movement done another way when there is one to replace ("Supino reto"
 * gives the other presses), else the latest used. The user's own come first.
 */
export function suggestExercises(own: string[], like?: string): string[] {
  if (like === undefined || VAGUE.has(firstWord(like))) return own
  const seen = new Set([normalize(like)])
  const similar = [...own, ...EXERCISES].filter((name) => {
    const key = normalize(name)
    return firstWord(name) === firstWord(like) && !seen.has(key) && seen.add(key)
  })
  return similar.length ? similar : own
}

const LISTED = new Set(EXERCISES.map(normalize))
/** Words that many exercises share, so they say nothing about which one it is. */
const EQUIPMENT = new Set(['barra', 'halteres', 'halter', 'maquina', 'polia', 'corda', 'para', 'casa'])
const mainWords = (name: string) =>
  normalize(name)
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length > 3 && !EQUIPMENT.has(word))

/** Two names of the list are always two exercises, chosen or typed. */
export const areTwoListed = (a: string, b: string): boolean => normalize(a) !== normalize(b) && LISTED.has(normalize(a)) && LISTED.has(normalize(b))

/**
 * Whether a name chosen from the suggestions is only a better spelling of the old one ("Leg press 45", "Supno reto").
 * Two different names of the list are always two exercises, even "Prancha" and "Prancha lateral".
 */
export function isSameExercise(before: string, after: string): boolean {
  if (normalize(before) === normalize(after)) return true
  if (areTwoListed(before, after)) return false
  // The start of the word forgives most typing mistakes. In doubt, the history stays.
  return mainWords(before).some((a) => mainWords(after).some((b) => a.slice(0, 3) === b.slice(0, 3)))
}
