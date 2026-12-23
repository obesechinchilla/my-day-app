import { useRef, useState, type FormEvent } from 'react'
import type { Essential } from '@/shared/db'
import { useDraft } from '@/shared/lib/useDraft'
import { Button, CloseIcon, Sheet, showFailedSave, showToast, TextField, UnsavedEdits } from '@/shared/ui'
import { addEssential, endEssential, renameEssential } from './essentials'

/** Adds a habit, or edits `essential`. */
export function EssentialSheet({ essential, onClose }: { essential?: Essential; onClose: () => void }) {
  const saved = essential?.name ?? ''
  const [name, setName, clearName] = useDraft(`planner.essential.${essential?.id ?? 'new'}`, saved)
  const [error, setError] = useState<string | null>(null)
  const busy = useRef(false)

  /** A second tap before the panel closes must not run anything again. False keeps it open. */
  async function once(action: () => Promise<boolean>) {
    if (busy.current) return
    busy.current = true
    try {
      if (await action()) {
        clearName(saved)
        onClose()
      } else busy.current = false
    } catch {
      busy.current = false
      showFailedSave()
    }
  }

  function save(event: FormEvent) {
    event.preventDefault()
    if (!name.trim()) return setError('Escreva o nome do hábito.')
    void once(async () => {
      const done = essential ? await renameEssential(essential.id, name) : await addEssential(name)
      if (!done) setError('Este hábito já está nos Essentials.')
      else if (!essential) showToast('Hábito adicionado')
      return done
    })
  }

  const end = (id: string) =>
    once(async () => {
      const undo = await endEssential(id)
      if (undo) showToast('Hábito tirado da lista', { undo })
      return true
    })

  return (
    <Sheet title={essential ? 'Editar hábito' : 'Novo hábito essencial'} onClose={onClose}>
      <form onSubmit={save} noValidate className="grid gap-4">
        {essential && (
          <UnsavedEdits
            value={name}
            saved={saved}
            onDiscard={() => {
              clearName(saved)
              setError(null)
            }}
            onRestore={setName}
          />
        )}
        <TextField
          label="Hábito"
          placeholder="Ex.: Tomar a vitamina"
          hint={essential ? undefined : 'Aparece todos os dias em Hoje, pronto para marcar.'}
          enterKeyHint="done"
          data-autofocus={essential ? undefined : true}
          value={name}
          error={error}
          onChange={(e) => {
            setName(e.target.value)
            setError(null)
          }}
        />
        <div className="flex flex-wrap gap-3">
          {essential && (
            <Button variant="danger" icon={CloseIcon} onClick={() => end(essential.id)}>
              Tirar da lista
            </Button>
          )}
          <Button type="submit" className="flex-1">
            {essential ? 'Salvar' : 'Adicionar'}
          </Button>
        </div>
      </form>
    </Sheet>
  )
}
