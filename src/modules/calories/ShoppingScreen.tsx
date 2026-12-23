import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import type { ShoppingItem } from '@/shared/db'
import { navigate } from '@/shared/lib/router'
import { useDraft } from '@/shared/lib/useDraft'
import { isTapOnNextRow } from '@/shared/lib/tapGuard'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { Button, CheckIcon, EmptyState, IconButton, PageHeader, PlusIcon, Sheet, showToast, TextField, TrashIcon } from '@/shared/ui'
import { listRecipes } from './recipes'
import { addRecipesToShopping, addShoppingItem, clearChecked, deleteShoppingItem, formatGrams, listShopping, setChecked } from './shopping'
import { Stepper } from './Stepper'
import { Tabs } from './Tabs'

export function ShoppingScreen() {
  const items = useLiveQuery(listShopping)
  const [name, setName, clearName] = useDraft('calories.shopping', '')
  const [choosing, setChoosing] = useState(false)
  const field = useRef<HTMLInputElement>(null)
  const checked = items?.some((i) => i.checkedAt !== null)

  async function add(event: FormEvent) {
    event.preventDefault()
    // Inside the tap, so the phone keeps the keyboard open for the next item.
    field.current?.focus()
    if (!name.trim()) return
    clearName('')
    try {
      const added = await addShoppingItem(name)
      // In a long list the new row is out of sight.
      showToast(added ? 'Item adicionado' : `${name.trim()} já está na lista`)
    } catch {
      // The next item may already be in the field.
      if (!field.current?.value) setName(name)
      showToast(`Não foi possível adicionar ${name.trim()}. Tente de novo.`)
    }
  }

  async function clearBought() {
    const undo = await clearChecked()
    if (undo) showToast('Comprados tirados da lista', { undo })
  }

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Compras" />
      <Tabs current="shopping" />
      <form onSubmit={add} className="mb-3 flex items-center gap-1">
        <TextField
          ref={field}
          label="Novo item"
          hideLabel
          placeholder="Novo item"
          enterKeyHint="done"
          className="flex-1"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <IconButton type="submit" label="Adicionar item" icon={PlusIcon} className="bg-calories-strong text-on-strong" />
      </form>
      <Button variant="secondary" className="mb-4 w-full" onClick={() => setChoosing(true)}>
        Adicionar das receitas
      </Button>
      {items?.length === 0 && <EmptyState title="Nada para comprar">Escreva um item ou traga os ingredientes das receitas da semana.</EmptyState>}
      {!!items?.length && (
        <ul aria-label="Lista de compras" className="bg-surface rounded-card divide-line divide-y">
          {items.map((item) => (
            <ShoppingRow key={item.id} item={item} />
          ))}
        </ul>
      )}
      {checked && (
        <Button variant="ghost" className="mt-3 w-full" onClick={clearBought}>
          Tirar os comprados
        </Button>
      )}
      {choosing && <RecipesSheet onClose={() => setChoosing(false)} />}
    </div>
  )
}

function ShoppingRow({ item }: { item: ShoppingItem }) {
  const done = item.checkedAt !== null

  async function remove() {
    const undo = await deleteShoppingItem(item.id)
    if (undo) showToast('Item excluído', { undo })
  }

  function check(event: ChangeEvent<HTMLInputElement>) {
    if (isTapOnNextRow(item.id, event.target.closest('ul'), event.timeStamp)) return
    void setChecked(item.id, event.target.checked)
  }

  return (
    <li className="flex items-center">
      <label className="has-focus-visible:outline-planner-strong flex min-h-14 min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-2xl py-2 pl-4 has-focus-visible:outline-3">
        <input type="checkbox" className="sr-only" checked={done} onChange={check} />
        <span
          aria-hidden="true"
          className={`grid size-7 shrink-0 place-items-center rounded-full border-2 ${done ? 'bg-calories-strong text-on-strong border-transparent' : 'border-control'}`}
        >
          {done && <CheckIcon size={18} />}
        </span>
        <span className={`min-w-0 flex-1 break-words ${done ? 'text-muted line-through' : 'font-medium'}`}>{item.name}</span>
        {item.grams !== null && <span className="text-muted shrink-0 text-sm tabular-nums">{formatGrams(item.grams)}</span>}
      </label>
      <IconButton
        label={`Excluir ${item.name}`}
        icon={TrashIcon}
        className="text-muted mr-1"
        onClick={(e) => {
          if (!isTapOnNextRow(item.id, e.currentTarget.closest('ul, ol'), e.timeStamp)) void remove()
        }}
      />
    </li>
  )
}

function RecipesSheet({ onClose }: { onClose: () => void }) {
  const recipes = useLiveQuery(listRecipes)
  const [times, setTimes] = useState<Record<string, number>>({})
  const [saving, setSaving] = useState(false)
  const choices = (recipes ?? []).map((recipe) => ({ recipe, times: times[recipe.id] ?? 0 })).filter((c) => c.times > 0)

  async function add() {
    setSaving(true)
    try {
      const undo = await addRecipesToShopping(choices)
      onClose()
      showToast('Ingredientes na lista de compras', { undo })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Sheet title="Receitas da semana" onClose={onClose}>
      {recipes?.length === 0 ? (
        <EmptyState title="Você ainda não tem receitas">
          <Button variant="secondary" className="mt-3" onClick={() => navigate('/calorias/receitas/nova')}>
            Criar receita
          </Button>
        </EmptyState>
      ) : (
        <>
          <p className="text-muted mb-2">Quantas vezes você vai fazer cada uma?</p>
          <ul>
            {recipes?.map((recipe) => (
              <li key={recipe.id} className="flex items-center justify-between gap-2 py-1">
                <span className="min-w-0 font-medium break-words">{recipe.name}</span>
                <Stepper label={`vezes de ${recipe.name}`} value={times[recipe.id] ?? 0} min={0} max={20} onChange={(n) => setTimes({ ...times, [recipe.id]: n })} />
              </li>
            ))}
          </ul>
          <Button className="mt-4 w-full" disabled={saving || !choices.length} onClick={add}>
            Pôr na lista de compras
          </Button>
        </>
      )}
    </Sheet>
  )
}
