import { useCallback, useEffect, useRef, useState } from 'react'
import { playChime, prepareSound } from '@/shared/lib/sound'
import { useDraft } from '@/shared/lib/useDraft'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { canKeepScreenOn } from '@/shared/lib/useScreenOn'
import { IconButton, SettingsIcon, Sheet, Switch, TONES } from '@/shared/ui'
import { getRestSettings, getScreenOn, setRestSetting, setScreenOn, stepRestSeconds, type RestSettings } from './data'
import { CHIME_LATE_MS, stopRestAway, watchRestAway } from './restAway'
import { formatClock, REST_DURATIONS, REST_MAX, REST_STEP, restStatus, shiftRest } from './rest'

interface Rest {
  sessionId: string
  /** Instant in ms; null when not resting. */
  endsAt: number | null
  /** When it was last changed, so the bar never shows a time older than the change. */
  setAt: number
  /** Set that started it by being marked; missing when it was started by hand. */
  startedBy?: string
}

/** End of the rest as last set, known at once also by a screen that is closing. */
let currentEnd: number | null = null

/** The rest of one workout. Kept on the device, so it survives a reload. */
export function useRest(sessionId: string) {
  const [stored, save] = useDraft<Rest | null>('workout.rest', null)
  const settings = useLiveQuery(getRestSettings)
  const rest = stored?.sessionId === sessionId ? stored : null

  /** Call it inside a tap: phones only allow the sound at the end if it is prepared there. */
  function set(endsAt: number | null, startedBy: string | undefined) {
    if (endsAt !== null && settings?.sound) prepareSound()
    currentEnd = endsAt
    save({ sessionId, endsAt, setAt: Date.now(), startedBy })
  }

  /** Without `seconds`, rests for the time chosen for the whole app. */
  function start(startedBy?: string, seconds?: number | null) {
    if (settings) set(Date.now() + (seconds ?? settings.seconds) * 1000, startedBy)
  }

  return {
    endsAt: rest?.endsAt ?? null,
    setAt: rest?.setAt ?? 0,
    settings,
    set: (endsAt: number | null) => set(endsAt, rest?.startedBy),
    start,
    /** For when that set is unmarked: there is nothing to rest from. */
    cancelFrom: (startedBy: string) => rest?.startedBy === startedBy && set(null, undefined),
  }
}

/** Status of the rest, updated when what is on screen changes. */
function useRestStatus({ endsAt, setAt }: { endsAt: number | null; setAt: number }) {
  const [tick, setTick] = useState(() => Date.now())
  const now = Math.max(tick, setAt)
  const status = restStatus(endsAt, now)
  const { nextMs } = status
  const refresh = useCallback(() => setTick(Date.now()), [])

  useEffect(() => {
    if (nextMs === null) return
    const timer = setTimeout(refresh, nextMs)
    return () => clearTimeout(timer)
  }, [nextMs, now, refresh])

  useEffect(() => {
    document.addEventListener('visibilitychange', refresh)
    return () => document.removeEventListener('visibilitychange', refresh)
  }, [refresh])

  return { ...status, late: endsAt === null ? 0 : now - endsAt }
}

const ACTION = 'min-h-12 shrink-0 rounded-xl text-sm font-semibold whitespace-nowrap disabled:opacity-50'

/** Always the same height, resting or not, so the sets below never move under the finger. */
export function RestBar({ rest }: { rest: ReturnType<typeof useRest> }) {
  const { endsAt, settings } = rest
  const { phase, seconds, late } = useRestStatus(rest)
  const [adjusting, setAdjusting] = useState(false)
  const sound = settings?.sound ?? false

  const previousPhase = useRef(phase)
  useEffect(() => {
    if (previousPhase.current === 'running' && phase === 'done' && sound && late < CHIME_LATE_MS) playChime()
    previousPhase.current = phase
  }, [phase, sound, late])

  useEffect(() => {
    currentEnd = endsAt
  }, [endsAt])
  useEffect(() => {
    stopRestAway()
    return () => {
      if (currentEnd !== null) watchRestAway(currentEnd, sound)
    }
  }, [sound])

  const running = phase === 'running'
  const done = phase === 'done'
  const shown = running ? seconds : settings?.seconds

  function step(amount: number) {
    if (running && endsAt !== null) rest.set(shiftRest(endsAt, Date.now(), amount))
    else void stepRestSeconds(amount)
  }

  return (
    <section
      aria-label="Descanso"
      className={`rounded-card top-[max(0.5rem,env(safe-area-inset-top))] [@media(min-height:30rem)]:sticky z-10 mb-3 flex min-h-15 flex-wrap items-center justify-end gap-1 border p-1.5 shadow-md md:max-w-sm ${
        phase === 'idle' ? 'bg-surface border-line' : `${TONES.workout.soft} ${TONES.workout.ink} border-transparent`
      }`}
    >
      {!done && (
        <p role="timer" className="min-w-min flex-1 pl-1.5 leading-tight">
          <span className="block text-xs font-semibold">Descanso</span>{' '}
          <span className="block text-xl font-bold tabular-nums">{shown === undefined ? '' : formatClock(shown)}</span>
        </p>
      )}
      {/* Always in the page, so screen readers announce the end, and only the end. */}
      <p role="status" className={done ? 'min-w-min flex-1 pl-1.5 font-bold' : 'sr-only'}>
        {done && 'Descanso concluído'}
      </p>
      <IconButton
        label="Ajustes do descanso"
        icon={SettingsIcon}
        aria-haspopup="dialog"
        disabled={!settings}
        onClick={() => setAdjusting(true)}
      />
      {!done && (
        <>
          <button
            type="button"
            aria-label="-15 s de descanso"
            className={`${ACTION} w-12`}
            disabled={!running && shown === REST_STEP}
            onClick={() => step(-REST_STEP)}
          >
            -15 s
          </button>
          <button
            type="button"
            aria-label="+15 s de descanso"
            className={`${ACTION} w-12`}
            disabled={!running && shown === REST_MAX}
            onClick={() => step(REST_STEP)}
          >
            +15 s
          </button>
        </>
      )}
      <button
        type="button"
        aria-label={running ? 'Pular descanso' : done ? 'Fechar aviso de descanso' : 'Iniciar descanso'}
        className={`${ACTION} w-14`}
        onClick={() => (phase === 'idle' ? rest.start() : rest.set(null))}
      >
        {running ? 'Pular' : done ? 'Fechar' : 'Iniciar'}
      </button>
      {adjusting && settings && <RestSheet settings={settings} onClose={() => setAdjusting(false)} />}
    </section>
  )
}

function RestSheet({ settings, onClose }: { settings: RestSettings; onClose: () => void }) {
  const screenOn = useLiveQuery(getScreenOn)
  return (
    <Sheet title="Descanso" onClose={onClose}>
      <label className="block">
        <span className="mb-1.5 block text-sm font-semibold">Duração</span>
        <select
          value={settings.seconds}
          onChange={(e) => setRestSetting('seconds', Number(e.target.value))}
          className="border-control bg-surface text-ink h-12 w-full rounded-xl border px-3.5 text-base"
        >
          {REST_DURATIONS.map((seconds) => (
            <option key={seconds} value={seconds}>
              {formatClock(seconds)}
            </option>
          ))}
        </select>
      </label>
      <div className="mt-3 grid gap-1">
        <Switch
          label="Começar ao marcar a série"
          checked={settings.auto}
          onChange={(on) => setRestSetting('auto', on)}
        />
        <Switch
          label="Som no fim"
          hint="Com a tela bloqueada, o celular não toca o som."
          checked={settings.sound}
          onChange={(on) => {
            if (on) playChime()
            return setRestSetting('sound', on)
          }}
        />
        {canKeepScreenOn() && screenOn !== undefined && (
          <Switch
            label="Tela acesa no treino"
            hint="Depois de 15 minutos sem toque, ela apaga como sempre."
            checked={screenOn}
            onChange={setScreenOn}
          />
        )}
      </div>
    </Sheet>
  )
}
