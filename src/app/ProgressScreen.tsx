import { achievementStatus, useProgress, type AchievementStatus } from '@/shared/gamification'
import { formatNumber, plural } from '@/shared/lib/text'
import { useToday } from '@/shared/lib/useToday'
import { PageHeader, ProgressBar, TONES, TrophyIcon } from '@/shared/ui'
import { ALL_ACHIEVEMENTS, MODULES } from './modules'
import { WeekByModule } from './WeekByModule'
import { WeekDots } from './WeekDots'

/** Module an achievement belongs to; none for the ones of the whole app. */
const moduleOf = (id: string) => MODULES.find((m) => id.startsWith(`${m.id}.`))

function Badge({ item }: { item: AchievementStatus }) {
  const module = moduleOf(item.id)
  const Icon = module?.icon ?? TrophyIcon
  return (
    <li className={`rounded-card flex min-w-0 flex-col items-center p-3 text-center ${module ? TONES[module.tone].soft : 'bg-hero text-hero-ink'}`}>
      <span className={`mb-2 grid size-12 place-items-center rounded-full ${module ? `${TONES[module.tone].strong} text-on-strong` : 'bg-hero-accent text-hero'}`}>
        <Icon size={26} />
      </span>
      <h3 className="w-full leading-tight font-bold break-words hyphens-auto">
        {item.title}
        <span className="sr-only"> (conquistada)</span>
      </h3>
      <p className="mt-1 w-full text-sm leading-snug break-words hyphens-auto">{item.description}</p>
    </li>
  )
}

function NextItem({ item }: { item: AchievementStatus }) {
  const Icon = moduleOf(item.id)?.icon ?? TrophyIcon
  return (
    <li className="bg-surface rounded-card flex flex-wrap items-center gap-3 p-3">
      <span className="bg-line text-muted grid size-11 shrink-0 place-items-center rounded-full">
        <Icon size={22} />
      </span>
      {/* With large text, below the icon. */}
      <div className="min-w-[min(100%,8rem)] flex-1 break-words hyphens-auto">
        <h3 className="font-bold">
          {item.title}
          <span className="sr-only"> (ainda não conquistada)</span>
        </h3>
        <p className="text-muted text-sm">{item.description}</p>
        {item.target > 1 && (
          <div className="mt-2 flex items-center gap-2">
            <ProgressBar value={item.value} max={item.target} label={item.title} valueText={`${item.value} de ${item.target}`} />
            <span className="text-muted shrink-0 text-xs font-semibold tabular-nums">
              {item.value}/{item.target}
            </span>
          </div>
        )}
      </div>
    </li>
  )
}

/** Shown before "Ver as outras". */
const NEXT = 3

function Achievements({ items }: { items: AchievementStatus[] }) {
  const unlocked = items.filter((a) => a.unlocked)
  // Closest to being earned first.
  const locked = items.filter((a) => !a.unlocked).sort((a, b) => b.value / b.target - a.value / a.target)
  const list = 'grid gap-2 sm:grid-cols-2'
  return (
    <section aria-labelledby="achievements-title">
      <h2 id="achievements-title" className="mb-2 flex items-baseline justify-between text-xl font-bold">
        Conquistas
        <span className="text-muted text-base font-semibold tabular-nums">
          {unlocked.length} de {items.length}
        </span>
      </h2>
      {locked.length > 0 && (
        <>
          <h3 className="mb-2 text-lg font-bold">Mais perto</h3>
          <ul aria-label="Mais perto" className={list}>
            {locked.slice(0, NEXT).map((a) => (
              <NextItem key={a.id} item={a} />
            ))}
          </ul>
        </>
      )}
      {locked.length > NEXT && (
        <details className="mt-2">
          <summary className="flex min-h-11 cursor-pointer items-center font-semibold underline underline-offset-4">Ver as outras {locked.length - NEXT}</summary>
          <ul className={`mt-2 ${list}`}>
            {locked.slice(NEXT).map((a) => (
              <NextItem key={a.id} item={a} />
            ))}
          </ul>
        </details>
      )}
      {unlocked.length > 0 && (
        <ul aria-label="Conquistadas" className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(min(100%,9.5rem),1fr))] gap-2">
          {unlocked.map((a) => (
            <Badge key={a.id} item={a} />
          ))}
        </ul>
      )}
    </section>
  )
}

export function ProgressScreen() {
  const today = useToday()
  const data = useProgress()
  if (!data) return <PageHeader title="Progresso" back="/" />
  const { progress } = data
  const achievements = achievementStatus(ALL_ACHIEVEMENTS, progress)

  return (
    <>
      <PageHeader title="Progresso" back="/" />
      <div className="grid grid-cols-1 gap-6">
        <section aria-label="Nível e sequência" className="bg-hero text-hero-ink rounded-card p-4">
          <p className="text-hero-muted text-sm font-medium">Nível</p>
          <p className="text-6xl leading-none font-extrabold tabular-nums">{progress.level}</p>
          <p className="text-hero-muted mt-3 mb-1.5 text-sm">
            Faltam {formatNumber(progress.levelSize - progress.levelXp)} XP para o nível {progress.level + 1}
          </p>
          <ProgressBar
            value={progress.levelXp}
            max={progress.levelSize}
            label="XP para o próximo nível"
            valueText={`${progress.levelXp} de ${progress.levelSize} XP`}
            fill="bg-hero-accent"
            track="bg-white/20"
          />
          <dl className="my-5 grid grid-cols-[repeat(auto-fit,minmax(min(100%,4.75rem),1fr))] gap-2">
            {[
              ['Sequência', plural(progress.streak, 'dia', 'dias')],
              ['Maior', plural(progress.longestStreak, 'dia', 'dias')],
              ['Total', `${formatNumber(progress.totalXp)} XP`],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-hero-muted text-sm">{label}</dt>
                <dd className="text-lg font-bold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          <WeekDots progress={progress} today={today} />
          <p className="text-hero-muted mt-4 text-sm">
            Você tem uma folga por semana sem perder a sequência.{' '}
            {progress.dayOffAvailable ? 'A desta semana está disponível.' : 'A desta semana já foi usada.'}
          </p>
        </section>

        <WeekByModule events={data.events} today={today} />

        <Achievements items={achievements} />

        <section aria-labelledby="xp-title">
          <h2 id="xp-title" className="mb-2 text-xl font-bold">
            Como ganhar XP
          </h2>
          <ul className="grid gap-2 sm:grid-cols-2">
            {MODULES.map((m) => (
              <li key={m.id} className={`rounded-card p-4 ${TONES[m.tone].soft}`}>
                <div className={`flex flex-wrap items-center gap-x-2 font-bold ${TONES[m.tone].ink}`}>
                  <m.icon size={20} />
                  <h3 className="flex-1">{m.name}</h3>
                  <span className="tabular-nums">{formatNumber(progress.xpByModule[m.id] ?? 0)} XP</span>
                </div>
                {m.xpActions.filter((a) => a.xp > 0).map((a) => (
                  <p key={a.id} className="mt-1 text-sm">
                    {a.label}: {a.xp} XP, até {a.dailyLimit === 1 ? 'uma vez' : `${a.dailyLimit} vezes`} por dia
                  </p>
                ))}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  )
}
