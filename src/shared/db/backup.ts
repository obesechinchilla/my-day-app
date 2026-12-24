import { nowIso, today } from '@/shared/lib/dates'
import { db } from './database'
import { migrateDump, schemaVersion, type Dump } from './migrations'
import { setSetting } from './settings'
import { isUnfinished, TABLE_NAMES, TABLES } from './tables'

const FORMAT = 'daily-app-backup'

export interface Backup {
  format: typeof FORMAT
  schemaVersion: number
  exportedAt: string
  tables: Dump
}

/** Message is in Portuguese and safe to show. */
export class BackupError extends Error {}

export const LAST_BACKUP_KEY = 'app.lastBackupAt'

export async function createBackup(): Promise<Backup> {
  const tables: Dump = {}
  await db.transaction('r', db.tables, async () => {
    for (const name of TABLE_NAMES) tables[name] = (await db.table(name).toArray()).filter((row) => !isUnfinished(name, row))
  })
  return { format: FORMAT, schemaVersion: schemaVersion(), exportedAt: nowIso(), tables }
}

/** Checks everything before anything is written, so a bad file never touches current data. */
export function parseBackup(text: string): Backup {
  let data: Partial<Backup> | null
  try {
    data = JSON.parse(text)
  } catch {
    throw new BackupError('Este arquivo não é uma cópia do Meu dia.')
  }
  if (data?.format !== FORMAT || typeof data.tables !== 'object' || !data.tables || !Number.isInteger(data.schemaVersion)) {
    throw new BackupError('Este arquivo não é uma cópia do Meu dia.')
  }
  if (data.schemaVersion! > schemaVersion()) {
    throw new BackupError('Esta cópia é de uma versão mais nova do app. Procure uma atualização em Ajustes e tente de novo.')
  }
  if (!Object.values(data.tables).every(Array.isArray)) throw new BackupError('A cópia está danificada. Nada foi alterado.')
  const migrated = migrateDump(data.tables, data.schemaVersion!)
  const tables: Dump = {}
  for (const name of TABLE_NAMES) {
    const rows = migrated[name] ?? []
    if (!Array.isArray(rows) || !rows.every(TABLES[name].isValid)) {
      throw new BackupError('A cópia está danificada. Nada foi alterado.')
    }
    tables[name] = rows
  }
  return { format: FORMAT, schemaVersion: schemaVersion(), exportedAt: String(data.exportedAt ?? ''), tables }
}

/**
 * Replaces all data in one transaction: either everything is imported or nothing changes. What is still being written stays.
 * With `fromFile`, that file counts as the last copy.
 */
export async function restoreBackup(backup: Backup, { fromFile = false } = {}): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    for (const name of TABLE_NAMES) {
      await db.table(name).filter((row) => !isUnfinished(name, row)).delete()
      await db.table(name).bulkPut(backup.tables[name] ?? [])
    }
    if (fromFile && !Number.isNaN(Date.parse(backup.exportedAt))) await setSetting(LAST_BACKUP_KEY, backup.exportedAt)
  })
}

export interface BackupFile {
  file: File
  exportedAt: string
}

export async function createBackupFile(): Promise<BackupFile> {
  const backup = await createBackup()
  const file = new File([JSON.stringify(backup, null, 2)], `meu-dia-${today()}.json`, { type: 'application/json' })
  return { file, exportedAt: backup.exportedAt }
}

/** Opened from the iPhone's Home Screen, where a download may show nothing, or a page with no way back. */
const isInstalledOnIphone = () => (navigator as { standalone?: boolean }).standalone === true

/**
 * Shares the file on the installed iPhone app ("Salvar em Arquivos") and downloads it elsewhere.
 * `needsTap`: too long since the tap for the phone to allow it; call again directly inside a new one.
 */
export async function saveBackupFile({ file, exportedAt }: BackupFile): Promise<'saved' | 'cancelled' | 'needsTap'> {
  if (isInstalledOnIphone() && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
    } catch (error) {
      const name = error instanceof DOMException ? error.name : ''
      if (name === 'AbortError' || name === 'InvalidStateError') return 'cancelled'
      if (name === 'NotAllowedError') return 'needsTap'
      throw error
    }
  } else {
    const url = URL.createObjectURL(file)
    const link = document.createElement('a')
    link.href = url
    link.download = file.name
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
  }
  await setSetting(LAST_BACKUP_KEY, exportedAt)
  return 'saved'
}
