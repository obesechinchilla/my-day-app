import { db, type Recipe, type ShoppingItem } from '@/shared/db'
import { nowIso } from '@/shared/lib/dates'
import { newId } from '@/shared/lib/id'
import { formatNumber, normalize } from '@/shared/lib/text'

/** "800 g", "1,5 kg", "1,125 kg": to the gram, as it is weighed. */
export const formatGrams = (grams: number): string =>
  grams < 1000 ? `${formatNumber(grams)} g` : `${(grams / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 3 })} kg`

/** What is still to buy first, each part in the order it was added. */
export async function listShopping(): Promise<ShoppingItem[]> {
  const items = await db.shoppingItems.toArray()
  return items.sort(
    (a, b) => Number(a.checkedAt !== null) - Number(b.checkedAt !== null) || a.createdAt.localeCompare(b.createdAt) || a.name.localeCompare(b.name, 'pt-BR'),
  )
}

const round = (grams: number) => Math.round(grams * 10) / 10

/** Takes back only the weight that was added, so anything written, summed or checked since then stays. */
const removeAdded = (added: ShoppingItem[], before: Map<string, ShoppingItem>) => () =>
  db.transaction('rw', db.shoppingItems, async () => {
    for (const { id, grams } of added) {
      const item = await db.shoppingItems.get(id)
      if (!item) continue
      const old = before.get(id)
      const left = round((item.grams ?? 0) - ((grams ?? 0) - (old?.grams ?? 0)))
      if (left > 0 || old) await db.shoppingItems.update(id, { grams: left > 0 ? left : null })
      else await db.shoppingItems.delete(id)
    }
  })

/** Adds weights to what is already to buy with the same name. Returns the undo. */
export async function addToShopping(entries: { name: string; grams: number | null }[]): Promise<() => Promise<void>> {
  return db.transaction('rw', db.shoppingItems, async () => {
    const before = await db.shoppingItems.toArray()
    const open = new Map(before.filter((i) => i.checkedAt === null).map((i) => [normalize(i.name), i]))
    const added = new Map<string, ShoppingItem>()
    for (const { name, grams } of entries) {
      const key = normalize(name)
      if (!key) continue
      const item = open.get(key) ?? { id: newId(), name: name.trim(), grams: null, checkedAt: null, createdAt: nowIso() }
      const sum = grams === null ? item.grams : round((item.grams ?? 0) + grams)
      const next = { ...item, grams: sum }
      open.set(key, next)
      added.set(key, next)
    }
    await db.shoppingItems.bulkPut([...added.values()])
    return removeAdded([...added.values()], new Map(before.map((i) => [i.id, i])))
  })
}

/** Adds one typed item. False when it is already there to buy, and nothing changes. */
export function addShoppingItem(name: string): Promise<boolean> {
  return db.transaction('rw', db.shoppingItems, async () => {
    const known = await db.shoppingItems.filter((i) => i.checkedAt === null && normalize(i.name) === normalize(name)).count()
    if (known) return false
    await addToShopping([{ name, grams: null }])
    return true
  })
}

/** `times` is how many times each recipe will be made. */
export const addRecipesToShopping = (choices: { recipe: Recipe; times: number }[]) =>
  addToShopping(choices.flatMap(({ recipe, times }) => recipe.ingredients.map((i) => ({ name: i.name, grams: i.grams * times }))))

export async function setChecked(id: string, checked: boolean): Promise<void> {
  await db.shoppingItems.update(id, { checkedAt: checked ? nowIso() : null })
}

/** Returns the undo, or null when it was already deleted. */
export async function deleteShoppingItem(id: string): Promise<(() => Promise<void>) | null> {
  return db.transaction('rw', db.shoppingItems, async () => {
    const item = await db.shoppingItems.get(id)
    if (!item) return null
    await db.shoppingItems.delete(id)
    return async () => {
      await db.shoppingItems.put(item)
    }
  })
}

/** Returns the undo, or null when nothing was checked. */
export async function clearChecked(): Promise<(() => Promise<void>) | null> {
  return db.transaction('rw', db.shoppingItems, async () => {
    const checked = (await db.shoppingItems.toArray()).filter((i) => i.checkedAt !== null)
    if (!checked.length) return null
    await db.shoppingItems.bulkDelete(checked.map((i) => i.id))
    return async () => {
      await db.shoppingItems.bulkPut(checked)
    }
  })
}
