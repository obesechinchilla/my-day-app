import { normalize } from '@/shared/lib/text'
import type { Food } from './data'
import { EVERYDAY, FOODS } from './foods'

/**
 * Foods with every typed word, in any order. The user's own come first and replace a listed one of the same name;
 * then an exact name, everyday foods and names that begin with the text.
 */
export function findFoods(text: string, own: Food[], limit: number): Food[] {
  const typed = normalize(text)
  const words = typed.split(/\s+/).filter(Boolean)
  if (!words.length) return []
  const rank = ({ food, name }: { food: Food; name: string }) =>
    (name === typed ? 4 : 0) + (EVERYDAY.has(food.name) ? 2 : 0) + (name.startsWith(typed) ? 1 : 0)
  const matching = (foods: Food[]) =>
    foods
      .map((food) => ({ food, name: normalize(food.name) }))
      .filter(({ name }) => words.every((word) => name.includes(word)))
      .sort((a, b) => rank(b) - rank(a))
  const mine = matching(own)
  const names = new Set(mine.map(({ name }) => name))
  return [...mine, ...matching(FOODS).filter(({ name }) => !names.has(name))].slice(0, limit).map(({ food }) => food)
}
