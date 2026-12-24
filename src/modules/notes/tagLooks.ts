import { createContext, use } from 'react'
import { normalize } from '@/shared/lib/text'
import { colorOf, DEFAULT_COLOR } from './tagColors'
import type { TagView } from './tags'

/** Given by the first component of each entrance to the module. */
export const TagLooks = createContext<TagView[]>([])

/** Gives the classes and the icon of a tag by its name. */
export function useTagLook() {
  const looks = new Map(use(TagLooks).map((tag) => [normalize(tag.name), tag]))
  return (name: string) => {
    const look = looks.get(normalize(name))
    const { soft, strong } = colorOf(look?.color ?? DEFAULT_COLOR)
    return { soft, strong, icon: look?.icon ?? null }
  }
}
