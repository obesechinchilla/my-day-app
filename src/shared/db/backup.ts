import { nowIso, today } from '@/shared/lib/dates'
import { db } from './database'
import { migrateDump, schemaVersion, type Dump } from './migrations'
import { setSetting } from './settings'
import { TABLE_NAMES, TABLES } from './tables'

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
    for (const name of TABLE_NAMES) tables[name] = await db.table(name).toArray()
  })
  return { format: FORMAT, schemaVersion: schemaVersion(), exportedAt: nowIso(), tables }
}

/** Checks everything before anything is written, so a bad file never touches current data. */
export function parseBackup(text: string): Backup {
  let data: Partial<Backup> | null
  try {
    data = JSON.parse(text)
  } catch {
    throw new BackupError('Este arquivo não é um JSON válido.')
  }
  if (data?.format !== FORMAT || typeof data.tables !== 'object' || !data.tables || !Number.isInteger(data.schemaVersion)) {
    throw new BackupError('Este arquivo não é um backup deste app.')
  }
  if (data.schemaVersion! > schemaVersion()) {
    throw new BackupError('Este backup foi feito por uma versão mais nova do app. Atualize o app e tente de novo.')
  }
  const migrated = migrateDump(data.tables, data.schemaVersion!)
  const tables: Dump = {}
  for (const name of TABLE_NAMES) {
    const rows = migrated[name] ?? []
    if (!Array.isArray(rows) || !rows.every(TABLES[name].isValid)) {
      throw new BackupError(`O backup tem dados inválidos em "${name}". Nada foi alterado.`)
    }
    tables[name] = rows
  }
  return { format: FORMAT, schemaVersion: schemaVersion(), exportedAt: String(data.exportedAt ?? ''), tables }
}

/** Replaces all data in one transaction: either everything is imported or nothing changes. */
export async function restoreBackup(backup: Backup): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    for (const name of TABLE_NAMES) {
      await db.table(name).clear()
      await db.table(name).bulkPut(backup.tables[name] ?? [])
    }
  })
}

export async function downloadBackup(): Promise<void> {
  const backup = await createBackup()
  const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `meu-dia-${today()}.json`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  await setSetting(LAST_BACKUP_KEY, backup.exportedAt)
}
