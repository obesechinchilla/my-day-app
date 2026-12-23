import { useRef, useState, type FormEvent } from 'react'
import type { NoteSecret } from '@/shared/db'
import { Button, TextField } from '@/shared/ui'
import { createKey, openKey, type LockKey } from './secret'

const MIN_LENGTH = 6

/** Asks for the password that opens `secret`, or for a new one when there is none. */
export function PasswordForm({ secret, action, onKey }: { secret: NoteSecret | null; action: string; onKey: (key: LockKey) => unknown }) {
  const [password, setPassword] = useState('')
  const [repeated, setRepeated] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [working, setWorking] = useState(false)
  const busy = useRef(false)
  const isNew = secret === null

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy.current) return
    if (isNew && password.length < MIN_LENGTH) return setError(`Use pelo menos ${MIN_LENGTH} letras ou números.`)
    if (isNew && password !== repeated) return setError('As duas senhas estão diferentes.')
    busy.current = true
    setWorking(true)
    setError(null)
    try {
      const key = secret ? await openKey(password, secret) : await createKey(password)
      if (key) await onKey(key)
      else setError('Senha errada. Tente de novo.')
    } catch {
      setError('Não deu certo. Nada foi alterado, tente de novo.')
    } finally {
      busy.current = false
      setWorking(false)
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <TextField
        label={isNew ? 'Nova senha' : 'Senha'}
        type="password"
        autoComplete={isNew ? 'new-password' : 'current-password'}
        data-autofocus
        enterKeyHint={isNew ? 'next' : 'go'}
        value={password}
        error={error}
        onChange={(e) => {
          setPassword(e.target.value)
          setError(null)
        }}
      />
      {isNew && (
        <>
          <TextField
            label="Repita a senha"
            type="password"
            autoComplete="new-password"
            enterKeyHint="go"
            value={repeated}
            onChange={(e) => setRepeated(e.target.value)}
          />
          <div className="bg-notes text-notes-ink grid gap-2 rounded-2xl p-4 text-sm">
            <p className="font-bold">Se você esquecer esta senha, o texto não pode ser recuperado.</p>
            <p>Ela vale para todas as notas travadas. O título e as tags continuam visíveis. Cópias dos dados feitas antes de travar ainda têm o texto aberto.</p>
          </div>
        </>
      )}
      <Button type="submit" disabled={!password || working}>
        {working ? 'Só um instante' : action}
      </Button>
    </form>
  )
}
