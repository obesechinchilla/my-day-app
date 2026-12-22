import { useRef, useState, type FormEvent } from 'react'
import type { Day } from '@/shared/lib/dates'
import { formatNumber } from '@/shared/lib/text'
import { useDraft } from '@/shared/lib/useDraft'
import { Button, Sheet, TextField } from '@/shared/ui'
import { registerWater } from './registerWater'
import { MAX_WATER_ML, parseMl } from './water'

export function WaterSheet({ day, onClose }: { day: Day; onClose: () => void }) {
  const [text, setText, clearText] = useDraft('calories.water', '')
  const [error, setError] = useState<string | null>(null)
  const saving = useRef(false)

  async function save(event: FormEvent) {
    event.preventDefault()
    if (saving.current) return
    const ml = parseMl(text)
    if (ml === null) return setError(`Digite um número de 1 a ${formatNumber(MAX_WATER_ML)}.`)
    saving.current = true
    try {
      await registerWater(day, ml)
      clearText('')
      onClose()
    } finally {
      saving.current = false
    }
  }

  return (
    <Sheet title="Registrar água" onClose={onClose}>
      <form onSubmit={save} className="grid gap-4">
        <TextField
          label="Quantidade (ml)"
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
        <Button type="submit">Salvar</Button>
      </form>
    </Sheet>
  )
}
