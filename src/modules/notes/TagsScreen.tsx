import { use, useState } from 'react'
import { plural } from '@/shared/lib/text'
import { Button, EmptyState, PageHeader, PencilIcon, PlusIcon } from '@/shared/ui'
import { colorOf } from './tagColors'
import { TagLooks } from './tagLooks'
import type { TagView } from './tags'
import { TagSheet } from './TagSheet'
import { TagSymbol } from './TagSymbol'

/** Every tag: create, change the name, colour and icon, delete. */
export function TagsScreen() {
  const tags = use(TagLooks)
  const [sheet, setSheet] = useState<{ tag?: TagView } | null>(null)
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Tags" back="/notas" />
      <Button icon={PlusIcon} className="mb-4 w-full" onClick={() => setSheet({})}>
        Nova tag
      </Button>
      {tags.length === 0 ? (
        <EmptyState title="Nenhuma tag ainda">Crie uma aqui, ou escreva uma tag em qualquer nota.</EmptyState>
      ) : (
        <ul className="bg-surface rounded-card divide-line divide-y">
          {tags.map((tag) => (
            <li key={tag.name}>
              <button type="button" aria-label={`Editar tag ${tag.name}`} className="flex min-h-16 w-full items-center gap-3 px-4 py-2 text-left" onClick={() => setSheet({ tag })}>
                <span className="min-w-0 flex-1">
                  <span className={`inline-flex max-w-full items-center gap-2 rounded-full px-3 py-1 font-semibold ${colorOf(tag.color).soft}`}>
                    <TagSymbol icon={tag.icon} size={20} />
                    <span className="truncate">{tag.name}</span>
                  </span>
                </span>
                <span className="text-muted shrink-0 text-sm">{tag.count ? plural(tag.count, 'nota', 'notas') : 'Sem notas'}</span>
                <PencilIcon size={18} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {sheet && <TagSheet tag={sheet.tag} onClose={() => setSheet(null)} />}
    </div>
  )
}
