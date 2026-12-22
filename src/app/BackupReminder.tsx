import { getSetting, LAST_BACKUP_KEY, setSetting } from '@/shared/db'
import { firstEventDay } from '@/shared/gamification'
import { addDays, toDay, type Day } from '@/shared/lib/dates'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { useToday } from '@/shared/lib/useToday'
import { Button } from '@/shared/ui'
import { BackupButton } from './BackupButton'
import { backupDueDay } from './backupDue'

const SNOOZE_KEY = 'app.backupSnoozedUntil'
const SNOOZE_DAYS = 7

/** On "Hoje", only when a copy is due. It never blocks anything and can wait. */
export function BackupReminder() {
  const today = useToday()
  const settings = useLiveQuery(async () => ({
    last: await getSetting<string | null>(LAST_BACKUP_KEY, null),
    snoozedUntil: await getSetting<Day | null>(SNOOZE_KEY, null),
    firstUse: await firstEventDay(),
  }))
  if (!settings) return null
  const due = backupDueDay(settings.last && toDay(new Date(settings.last)), settings.firstUse)
  if (!due || due > today || (settings.snoozedUntil && settings.snoozedUntil > today)) return null

  return (
    <section aria-labelledby="backup-reminder" className="bg-surface rounded-card mt-3 p-4">
      <h2 id="backup-reminder" className="font-bold">
        {settings.last ? 'Hora de uma nova cópia' : 'Guarde uma cópia dos seus dados'}
      </h2>
      <p className="text-muted mt-1">Tudo fica só neste aparelho. Com a cópia, dá para recuperar se algo acontecer.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <BackupButton />
        <Button variant="ghost" onClick={() => setSetting(SNOOZE_KEY, addDays(today, SNOOZE_DAYS))}>
          Lembrar depois
        </Button>
      </div>
    </section>
  )
}
