import { useRef, useState, type FormEvent } from 'react'
import { normalize } from '@/shared/lib/text'
import { useDraft } from '@/shared/lib/useDraft'
import { Button, CheckIcon, Sheet, showFailedSave, showToast, TextField, TrashIcon, UnsavedEdits } from '@/shared/ui'
import { isEmoji, lastEmoji } from './emoji'
import { colorOf, DEFAULT_COLOR, TAG_COLORS } from './tagColors'
import { ICON_GROUPS } from './tagIcons'
import { deleteTag, saveTag, type TagLook, type TagView } from './tags'
import { TagSymbol } from './TagSymbol'

/** Creates a tag, or edits `tag`. */
export function TagSheet({ tag, onClose }: { tag?: TagView; onClose: () => void }) {
  const saved: TagLook = { name: tag?.name ?? '', color: tag?.color ?? DEFAULT_COLOR, icon: tag?.icon ?? null }
  const [look, setLook, clearLook] = useDraft<TagLook>(`notes.tag.${tag ? normalize(tag.name) : 'new'}`, saved)
  const [error, setError] = useState<string | null>(null)
  const busy = useRef(false)
  const change = (changes: Partial<TagLook>) => setLook({ ...look, ...changes })

  /** A second tap before the panel closes must not run anything again. False keeps it open. */
  async function once(action: () => Promise<boolean>) {
    if (busy.current) return
    busy.current = true
    try {
      if (await action()) {
        clearLook(saved)
        onClose()
      } else busy.current = false
    } catch {
      busy.current = false
      showFailedSave()
    }
  }

  function save(event: FormEvent) {
    event.preventDefault()
    if (!look.name.replace(/[#,\s]/g, '')) return setError('Escreva o nome da tag.')
    void once(async () => {
      const done = await saveTag(tag?.name ?? null, look)
      if (!done) setError('Já existe uma tag com esse nome.')
      else showToast(tag ? 'Tag salva' : 'Tag criada')
      return done
    })
  }

  const remove = (name: string) =>
    once(async () => {
      const undo = await deleteTag(name)
      if (undo) showToast('Tag excluída. As notas continuam.', { undo })
      return true
    })

  return (
    <Sheet title={tag ? 'Editar tag' : 'Nova tag'} onClose={onClose}>
      <form onSubmit={save} noValidate className="grid gap-4">
        {tag && (
          <UnsavedEdits
            value={look}
            saved={saved}
            onDiscard={() => {
              clearLook(saved)
              setError(null)
            }}
            onRestore={setLook}
          />
        )}
        <div className="bg-surface rounded-card grid min-h-16 place-items-center p-3" aria-hidden="true">
          <span className={`inline-flex max-w-full items-center gap-2 rounded-full px-4 py-1.5 font-semibold ${colorOf(look.color).soft}`}>
            <TagSymbol icon={look.icon} size={20} />
            <span className="truncate">{look.name.trim() || 'Sua tag'}</span>
          </span>
        </div>
        <TextField
          label="Nome"
          autoCapitalize="none"
          enterKeyHint="done"
          data-autofocus={tag ? undefined : true}
          value={look.name}
          error={error}
          onChange={(e) => {
            change({ name: e.target.value })
            setError(null)
          }}
        />
        <div role="group" aria-label="Cor">
          <p className="mb-1 text-sm font-semibold" aria-hidden="true">
            Cor
          </p>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))]">
            {Object.entries(TAG_COLORS).map(([key, { name, soft }]) => (
              <button
                key={key}
                type="button"
                aria-label={name}
                aria-pressed={look.color === key}
                onClick={() => change({ color: key })}
                className="grid size-11 place-items-center justify-self-center rounded-full"
              >
                <span className={`grid size-9 place-items-center rounded-full border-2 border-current ${soft}`}>{look.color === key && <CheckIcon size={20} />}</span>
              </button>
            ))}
          </div>
        </div>
        <IconPicker value={look.icon} selected={colorOf(look.color).strong} onChange={(icon) => change({ icon })} />
        <div className="flex flex-wrap gap-3">
          {tag && (
            <Button variant="danger" icon={TrashIcon} onClick={() => remove(tag.name)}>
              Excluir
            </Button>
          )}
          <Button type="submit" className="flex-1">
            {tag ? 'Salvar' : 'Criar tag'}
          </Button>
        </div>
      </form>
    </Sheet>
  )
}

function IconPicker({ value, selected, onChange }: { value: string | null; selected: string; onChange: (icon: string | null) => void }) {
  const [query, setQuery] = useState('')
  const wanted = normalize(query).trim()
  const groups = ICON_GROUPS.map(({ name, icons }) => ({
    name,
    icons: normalize(name).includes(wanted) ? icons : icons.filter(([, words]) => normalize(words).includes(wanted)),
  })).filter((group) => group.icons.length > 0)
  return (
    <div role="group" aria-label="Ícone" className="grid gap-2">
      <div className="flex min-h-11 items-center justify-between gap-2">
        <p className="text-sm font-semibold" aria-hidden="true">
          Ícone (opcional)
        </p>
        {value && (
          <button type="button" className="min-h-11 px-2 text-sm font-bold underline underline-offset-4" onClick={() => onChange(null)}>
            Tirar ícone
          </button>
        )}
      </div>
      <div className="grid grid-cols-[1fr_7.5rem] gap-2">
        <TextField
          label="Buscar ícone"
          hideLabel
          type="search"
          placeholder="Buscar ícone"
          enterKeyHint="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          // The search key must not save the tag.
          onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
        />
        <TextField
          label="Ou um emoji do teclado"
          hideLabel
          placeholder="Ou emoji"
          value={value && isEmoji(value) ? value : ''}
          onChange={(e) => {
            const emoji = lastEmoji(e.target.value)
            if (emoji) onChange(emoji)
            else if (!e.target.value) onChange(null)
          }}
        />
      </div>
      <div className="bg-surface max-h-64 overflow-y-auto rounded-xl p-2">
        {groups.map(({ name, icons }) => (
          <div key={name} role="group" aria-label={name}>
            <p className="text-muted px-1 pt-1 text-sm" aria-hidden="true">
              {name}
            </p>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))]">
              {icons.map(([key, words]) => (
                <button
                  key={key}
                  type="button"
                  aria-label={words}
                  aria-pressed={value === key}
                  onClick={() => onChange(key)}
                  className={`grid size-11 place-items-center justify-self-center rounded-xl ${value === key ? selected : ''}`}
                >
                  <TagSymbol icon={key} size={24} />
                </button>
              ))}
            </div>
          </div>
        ))}
        {groups.length === 0 && <p className="text-muted p-3">Nenhum ícone com esse nome. Tente outra palavra ou use um emoji.</p>}
      </div>
    </div>
  )
}
