import { normalize } from '@/shared/lib/text'
import type { Food } from './data'
import { EVERYDAY, FOODS } from './foods'
import { withSynonyms } from './foodSynonyms'

const isRaw = (name: string) => /\bcrua?\)?$/.test(name)

/**
 * Foods with every typed word, in any order. The user's own come first and replace a listed one of the same name;
 * then an exact name, everyday foods and names that begin with the text.
 * Raw foods go after the cooked ones. With `preferRaw`, for cooking, they go before everything else, even the user's own:
 * a cooked food eaten before would give the wrong calories for what goes in the pan.
 */
export function findFoods(text: string, own: Food[], limit: number, preferRaw = false): Food[] {
  const typed = normalize(text)
  if (!typed) return []
  const searches = withSynonyms(typed).map((text) => text.split(/\s+/))
  const rawRank = (original: string, name: string) => {
    if (preferRaw || !isRaw(name)) return 0
    return EVERYDAY.has(original) ? 0 : -2
  }
  const rank = ({ food, name }: { food: Food; name: string }) =>
    (name === typed ? 8 : 0) + rawRank(food.name, name) + (EVERYDAY.has(food.name) ? 2 : 0) + (name.startsWith(typed) ? 1 : 0)
  const matching = (foods: Food[]) =>
    foods
      .map((food) => ({ food, name: normalize(food.name) }))
      .filter(({ name }) => searches.some((words) => words.every((word) => name.includes(word))))
      .sort((a, b) => rank(b) - rank(a))
  const mine = matching(own).map((mine) => {
    if (mine.food.macrosPer100g) return mine
    // Typing the same calories by hand drops the macros; the listed food still has them.
    const listed = FOODS.find((f) => f.kcalPer100g === mine.food.kcalPer100g && normalize(f.name) === mine.name)
    return listed ? { ...mine, food: listed } : mine
  })
  const names = new Set(mine.map(({ name }) => name))
  const found = [...mine, ...matching(FOODS).filter(({ name }) => !names.has(name))]
  // The sort keeps the order of equals, so the user's own still come first among the raw and among the others.
  if (preferRaw) found.sort((a, b) => Number(isRaw(b.name)) - Number(isRaw(a.name)))
  const shown = found.slice(0, limit)
  const [first] = mine
  // Many raw ones must not push out what the person has eaten.
  if (first && !shown.some((f) => mine.includes(f))) shown[shown.length - 1] = first
  return shown.map(({ food }) => food)
}
