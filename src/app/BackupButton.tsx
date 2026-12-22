import { useRef, useState } from 'react'
import { createBackupFile, saveBackupFile, type BackupFile } from '@/shared/db'
import { Button, showToast } from '@/shared/ui'

const FAILED = 'Não foi possível guardar a cópia. Tente de novo.'

/** Only says it is saved when the device says so; cancelling is not an error. */
export function BackupButton({ variant }: { variant?: 'primary' | 'secondary' }) {
  // Kept when the phone asks for a new tap, so that tap has nothing to wait for.
  const [ready, setReady] = useState<BackupFile | null>(null)
  const busy = useRef(false)

  async function save() {
    if (busy.current) return
    busy.current = true
    try {
      const backup = ready ?? (await createBackupFile())
      const result = await saveBackupFile(backup)
      const askAgain = result === 'needsTap' && !ready
      setReady(askAgain ? backup : null)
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
