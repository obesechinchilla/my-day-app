import { useRef, useState } from 'react'
import {
  BackupError, createBackup, downloadBackup, getSetting, LAST_BACKUP_KEY, parseBackup, restoreBackup, setSetting, type Backup,
} from '@/shared/db'
import { formatDay, toDay } from '@/shared/lib/dates'
import { plural } from '@/shared/lib/text'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { Button, PageHeader, Sheet, showToast } from '@/shared/ui'
import { playRewardSound, SOUND_KEY } from './sound'
import { setTheme, useTheme, type Theme } from './theme'

const THEMES: [Theme, string][] = [['system', 'Automático'], ['light', 'Claro'], ['dark', 'Escuro']]

export function SettingsScreen() {
  const theme = useTheme()
  const sound = useLiveQuery(() => getSetting(SOUND_KEY, false))
  const lastBackup = useLiveQuery(() => getSetting<string | null>(LAST_BACKUP_KEY, null))
  const fileInput = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState<Backup | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function readFile(file: File) {
    setError(null)
    try {
      setPending(parseBackup(await file.text()))
    } catch (e) {
      setError(e instanceof BackupError ? e.message : 'Não foi possível ler o arquivo.')
    }
  }

  async function confirmImport(backup: Backup) {
    try {
      const before = await createBackup()
      await restoreBackup(backup)
      setPending(null)
      showToast('Dados importados', { undo: () => restoreBackup(before) })
    } catch {
      setPending(null)
      setError('Não foi possível importar. Seus dados atuais não mudaram.')
    }
  }

  return (
    <>
      <PageHeader title="Ajustes" back="/" />
      <div className="grid max-w-xl gap-4">
        <section aria-labelledby="data-title" className="bg-surface rounded-card p-4">
          <h2 id="data-title" className="text-lg font-bold">
            Seus dados
          </h2>
          <p className="text-muted mt-1">
            Tudo fica só neste aparelho. Baixe uma cópia de vez em quando: se o navegador for limpo ou o celular trocado, é ela que traz tudo de volta.
          </p>
          <p className="mt-3 font-medium">
            {lastBackup ? `Última cópia: ${formatDay(toDay(new Date(lastBackup))).toLowerCase()}` : 'Nenhuma cópia baixada ainda'}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              onClick={async () => {
                await downloadBackup()
                showToast('Cópia baixada')
              }}
            >
              Baixar cópia
            </Button>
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
          {error && (
            <p role="alert" className="text-danger mt-3 font-medium">
              {error}
            </p>
          )}
        </section>

        <fieldset className="bg-surface rounded-card p-4">
          <legend className="float-left mb-3 w-full text-lg font-bold">Aparência</legend>
          <div className="bg-canvas clear-both grid grid-cols-3 rounded-full p-1">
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
          <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4">
            <span>
              <span className="block text-lg font-bold">Som ao ganhar XP</span>
              <span className="text-muted">Um toque curto a cada recompensa</span>
            </span>
            <input
              type="checkbox"
              role="switch"
              checked={sound ?? false}
              onChange={async (e) => {
                const on = e.target.checked
                await setSetting(SOUND_KEY, on)
                if (on) void playRewardSound(true)
              }}
              className="border-control bg-canvas before:bg-control checked:bg-ink checked:before:bg-canvas h-8 w-14 shrink-0 cursor-pointer appearance-none rounded-full border p-1 before:block before:size-5.5 before:rounded-full before:transition-transform checked:before:translate-x-6"
            />
          </label>
        </section>
      </div>

      {pending && (
        <Sheet title="Trocar os dados deste aparelho?" onClose={() => setPending(null)}>
          <p>
            A cópia{pending.exportedAt && !Number.isNaN(Date.parse(pending.exportedAt)) ? ` de ${new Date(pending.exportedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}` : ''} tem{' '}
            {plural(Object.values(pending.tables).reduce((n, rows) => n + rows.length, 0), 'registro', 'registros')}. Ela substitui tudo o que está aqui agora.
          </p>
          <div className="mt-5 grid gap-2">
            <Button onClick={() => void confirmImport(pending)}>Trocar pelos dados da cópia</Button>
            <Button variant="ghost" onClick={() => setPending(null)}>
              Cancelar
            </Button>
          </div>
        </Sheet>
      )}
    </>
  )
}
