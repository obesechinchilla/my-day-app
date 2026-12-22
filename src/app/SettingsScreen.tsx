import { useRef, useState } from 'react'
import {
  BackupError, createBackup, getSetting, LAST_BACKUP_KEY, parseBackup, restoreBackup, setSetting, type Backup,
} from '@/shared/db'
import { formatDay, toDay } from '@/shared/lib/dates'
import { plural } from '@/shared/lib/text'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { Button, clearToasts, PageHeader, Sheet, showToast, Switch } from '@/shared/ui'
import { BackupButton } from './BackupButton'
import { playRewardSound, SOUND_KEY } from './sound'
import { UpdateSection } from './UpdateSection'
import { replacedData } from './replacedData'
import { setTheme, useTheme, type Theme } from './theme'

const THEMES: [Theme, string][] = [['system', 'Automático'], ['light', 'Claro'], ['dark', 'Escuro']]

export function SettingsScreen() {
  const theme = useTheme()
  const sound = useLiveQuery(() => getSetting(SOUND_KEY, false))
  const lastBackup = useLiveQuery(() => getSetting<string | null>(LAST_BACKUP_KEY, null))
  const fileInput = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState<Backup | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [importing, setImporting] = useState(false)
  const befores = replacedData.use()
  const replaced = befores.at(-1)
  const [goingBack, setGoingBack] = useState(false)

  async function readFile(file: File) {
    setError(null)
    try {
      setPending(parseBackup(await file.text()))
    } catch (e) {
      setError(e instanceof BackupError ? e.message : 'Não foi possível ler o arquivo.')
    }
  }

  async function putBack(before: Backup) {
    await restoreBackup(before)
    // An undo of something done after the import would write into the data from before.
    clearToasts()
    replacedData.set(befores.slice(0, -1))
    setGoingBack(false)
    showToast('Dados de antes de volta')
  }

  async function confirmImport(backup: Backup) {
    // A second tap would keep the imported data as the "before".
    if (importing) return
    setImporting(true)
    try {
      const before = await createBackup()
      await restoreBackup(backup, { fromFile: true })
      // An undo from before would write into the imported data.
      clearToasts()
      replacedData.set([...replacedData.get(), before])
      showToast('Dados importados')
    } catch {
      setError('Não foi possível importar. Seus dados atuais não mudaram.')
    } finally {
      setPending(null)
      setImporting(false)
    }
  }

  return (
    <>
      <PageHeader title="Ajustes" back="/" />
      <div className="grid max-w-xl grid-cols-1 gap-4">
        <section aria-labelledby="data-title" className="bg-surface rounded-card p-4">
          <h2 id="data-title" className="text-lg font-bold">
            Seus dados
          </h2>
          <p className="text-muted mt-1">
            Tudo fica só neste aparelho. Guarde uma cópia de vez em quando, fora do aparelho se puder: se o navegador for limpo ou o celular trocado, é ela que traz tudo de volta.
          </p>
          <p className="mt-3 font-medium">
            {lastBackup ? `Última cópia: ${formatDay(toDay(new Date(lastBackup))).toLowerCase()}` : 'Nenhuma cópia guardada ainda'}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <BackupButton />
            <Button variant="secondary" onClick={() => fileInput.current?.click()}>
              Importar cópia
            </Button>
            <input
              ref={fileInput}
              type="file"
              accept=".json,application/json"
              aria-label="Arquivo de cópia"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (file) void readFile(file)
              }}
            />
          </div>
          {replaced && (
            <Button variant="ghost" className="mt-2" onClick={() => setGoingBack(true)}>
              Voltar aos dados de antes
            </Button>
          )}
          {error && (
            <p role="alert" className="text-danger mt-3 font-medium">
              {error}
            </p>
          )}
        </section>

        <fieldset className="bg-surface rounded-card p-4">
          <legend className="float-left mb-3 w-full text-lg font-bold">Aparência</legend>
          <div className="bg-canvas clear-both grid grid-cols-[repeat(auto-fit,minmax(min(100%,5rem),1fr))] rounded-3xl p-1">
            {THEMES.map(([value, label]) => (
              <label
                key={value}
                className="has-checked:bg-ink has-checked:text-canvas has-focus-visible:outline-planner-strong grid min-h-11 cursor-pointer place-items-center rounded-full text-sm font-semibold has-focus-visible:outline-3"
              >
                <input type="radio" name="theme" className="sr-only" checked={theme === value} onChange={() => setTheme(value)} />
                {label}
              </label>
            ))}
          </div>
        </fieldset>

        <section className="bg-surface rounded-card p-4">
          <Switch
            label={<span className="text-lg font-bold">Som ao ganhar XP</span>}
            hint="Um toque curto a cada recompensa"
            checked={sound ?? false}
            onChange={async (on) => {
              if (on) void playRewardSound(true)
              await setSetting(SOUND_KEY, on)
            }}
          />
        </section>

        <UpdateSection />
      </div>

      {replaced && goingBack && (
        <Sheet title="Voltar aos dados de antes?" onClose={() => setGoingBack(false)}>
          <p>
            Volta tudo como estava antes da última importação. O que você registrou depois dela sai.
            {befores.length > 1 && ' Depois, dá para voltar também à importação anterior.'}
          </p>
          <div className="mt-5 grid gap-2">
            <Button onClick={() => void putBack(replaced)}>Voltar aos dados de antes</Button>
            <Button variant="ghost" onClick={() => setGoingBack(false)}>
              Cancelar
            </Button>
          </div>
        </Sheet>
      )}
      {pending && (
        <Sheet title="Trocar os dados deste aparelho?" onClose={() => setPending(null)}>
          <p>
            A cópia{pending.exportedAt && !Number.isNaN(Date.parse(pending.exportedAt)) ? ` de ${new Date(pending.exportedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}` : ''} tem{' '}
            {plural(Object.values(pending.tables).reduce((n, rows) => n + rows.length, 0), 'registro', 'registros')}. Ela substitui tudo o que está aqui agora.
          </p>
          {replaced && <p className="mt-2">Até você fechar o app, dá para voltar atrás em cada importação, uma por vez.</p>}
          <div className="mt-5 grid gap-2">
            <Button disabled={importing} onClick={() => void confirmImport(pending)}>Trocar pelos dados da cópia</Button>
            <Button variant="ghost" onClick={() => setPending(null)}>
              Cancelar
            </Button>
          </div>
        </Sheet>
      )}
    </>
  )
}
