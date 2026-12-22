import { downloadBackup, getSetting, LAST_BACKUP_KEY, setSetting } from '@/shared/db'
import { useProgress } from '@/shared/gamification'
import { addDays, toDay, type Day } from '@/shared/lib/dates'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { useToday } from '@/shared/lib/useToday'
import { Button, showToast } from '@/shared/ui'
import { backupDueDay } from './backupDue'

const SNOOZE_KEY = 'app.backupSnoozedUntil'
const SNOOZE_DAYS = 7

/** On "Hoje", only when a copy is due. It never blocks anything and can wait. */
export function BackupReminder() {
  const today = useToday()
  const history = useProgress()
  const settings = useLiveQuery(async () => ({
    last: await getSetting<string | null>(LAST_BACKUP_KEY, null),
    snoozedUntil: await getSetting<Day | null>(SNOOZE_KEY, null),
  }))
  if (!history || !settings) return null
  const firstUse = history.events.reduce<Day | null>((first, e) => (first === null || e.day < first ? e.day : first), null)
  const due = backupDueDay(settings.last && toDay(new Date(settings.last)), firstUse)
  if (!due || due > today || (settings.snoozedUntil && settings.snoozedUntil > today)) return null

  async function save() {
    try {
      await downloadBackup()
      showToast('Cópia baixada')
    } catch {
      showToast('Não foi possível baixar a cópia. Tente de novo.')
    }
  }

  return (
    <section aria-labelledby="backup-reminder" className="bg-surface rounded-card mt-3 p-4">
      <h2 id="backup-reminder" className="font-bold">
        {settings.last ? 'Hora de uma nova cópia' : 'Guarde uma cópia dos seus dados'}
      </h2>
      <p className="text-muted mt-1">Tudo fica só neste aparelho. Com a cópia, dá para recuperar se algo acontecer.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button onClick={save}>Baixar cópia</Button>
        <Button variant="ghost" onClick={() => setSetting(SNOOZE_KEY, addDays(today, SNOOZE_DAYS))}>
          Lembrar depois
        </Button>
      </div>
    </section>
  )
}
