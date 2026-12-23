import { useRef, useState } from 'react'
import { createBackupFile, saveBackupFile, type BackupFile } from '@/shared/db'
import { Button, showToast } from '@/shared/ui'

const FAILED = 'Não foi possível guardar a cópia. Tente de novo.'

/** After this long, something may have been registered since: the next tap makes a new file. */
const READY_MS = 30_000

/** Only says it is saved when the device says so; cancelling is not an error. */
export function BackupButton({ variant }: { variant?: 'primary' | 'secondary' }) {
  // Kept when the phone asks for a new tap, so that tap has nothing to wait for.
  const [ready, setReady] = useState<{ backup: BackupFile; at: number } | null>(null)
  const busy = useRef(false)

  async function save() {
    if (busy.current) return
    busy.current = true
    try {
      const kept = ready && Date.now() - ready.at < READY_MS ? ready.backup : null
      const backup = kept ?? (await createBackupFile())
      const result = await saveBackupFile(backup)
      const askAgain = result === 'needsTap' && !kept
      setReady(askAgain ? { backup, at: Date.now() } : null)
      if (result === 'saved') showToast('Cópia guardada')
      else if (result === 'needsTap') showToast(askAgain ? 'Cópia pronta. Toque de novo para guardar.' : FAILED)
    } catch {
      setReady(null)
      showToast(FAILED)
    } finally {
      busy.current = false
    }
  }

  return (
    <Button variant={variant} onClick={save}>
      Guardar cópia
    </Button>
  )
}
