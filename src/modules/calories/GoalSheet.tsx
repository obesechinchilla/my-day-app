import { useState, type FormEvent } from 'react'
import { formatNumber } from '@/shared/lib/text'
import { Button, Sheet, TextField } from '@/shared/ui'
import { MAX_KCAL, parseKcal, setGoal } from './data'

export function GoalSheet({ goal, onClose }: { goal: number | null; onClose: () => void }) {
  const [text, setText] = useState(goal === null ? '' : String(goal))
  const [error, setError] = useState<string | null>(null)

  async function save(event: FormEvent) {
    event.preventDefault()
    const kcal = parseKcal(text)
    if (!kcal) return setError(`Digite um número de 1 a ${formatNumber(MAX_KCAL)}.`)
    await setGoal(kcal)
    onClose()
  }

  async function remove() {
    await setGoal(null)
    onClose()
  }

  return (
    <Sheet title="Meta diária" onClose={onClose}>
      <form onSubmit={save} className="grid gap-4">
        <TextField
          label="Meta (kcal)"
          inputMode="numeric"
          enterKeyHint="done"
          data-autofocus
          value={text}
          error={error}
          onChange={(e) => {
            setText(e.target.value)
            setError(null)
          }}
        />
        <Button type="submit">Salvar meta</Button>
        {goal !== null && (
          <Button variant="ghost" onClick={remove}>
            Remover meta
          </Button>
        )}
      </form>
    </Sheet>
  )
}
