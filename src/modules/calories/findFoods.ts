import { normalize } from '@/shared/lib/text'
import type { Food } from './data'
import { EVERYDAY, FOODS } from './foods'

/**
 * Foods with every typed word, in any order. The user's own come first and replace a listed one of the same name;
 * then an exact name, everyday foods and names that begin with the text.
 * Raw foods go after the cooked ones, or before them with `preferRaw`, for cooking.
 */
export function findFoods(text: string, own: Food[], limit: number, preferRaw = false): Food[] {
  const typed = normalize(text)
  const words = typed.split(/\s+/).filter(Boolean)
  if (!words.length) return []
  const rawRank = (original: string, name: string) => {
    if (!/\bcrua?$/.test(name)) return 0
    if (preferRaw) return 4
    return EVERYDAY.has(original) ? 0 : -2
  }
  const rank = ({ food, name }: { food: Food; name: string }) =>
    (name === typed ? 8 : 0) + rawRank(food.name, name) + (EVERYDAY.has(food.name) ? 2 : 0) + (name.startsWith(typed) ? 1 : 0)
  const matching = (foods: Food[]) =>
    foods
      .map((food) => ({ food, name: normalize(food.name) }))
      .filter(({ name }) => words.every((word) => name.includes(word)))
      .sort((a, b) => rank(b) - rank(a))
  const mine = matching(own).map((mine) => {
    if (mine.food.macrosPer100g) return mine
    // Typing the same calories by hand drops the macros; the listed food still has them.
    const listed = FOODS.find((f) => f.kcalPer100g === mine.food.kcalPer100g && normalize(f.name) === mine.name)
    return listed ? { ...mine, food: listed } : mine
  })
  const names = new Set(mine.map(({ name }) => name))
  return [...mine, ...matching(FOODS).filter(({ name }) => !names.has(name))].slice(0, limit).map(({ food }) => food)
}
