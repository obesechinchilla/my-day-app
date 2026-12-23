import { useProgress } from '@/shared/gamification'
import { formatLongDay } from '@/shared/lib/dates'
import { Link } from '@/shared/lib/router'
import { formatNumber, plural } from '@/shared/lib/text'
import { useToday } from '@/shared/lib/useToday'
import type { AppModule, TodayCard } from '@/shared/module'
import { ChevronRightIcon, ProgressBar, SettingsIcon, TONES } from '@/shared/ui'
import { BackupReminder } from './BackupReminder'
import { ErrorBoundary } from './ErrorBoundary'
import { MODULES } from './modules'
import { WeekDots } from './WeekDots'

function ProgressBlock() {
  const today = useToday()
  const data = useProgress()
  if (!data) return <div className="bg-hero rounded-card h-52" aria-hidden="true" />
  const { progress } = data
  return (
    <section aria-label="Seu progresso" className="bg-hero text-hero-ink rounded-card relative p-4">
      <div className="flex flex-wrap items-end justify-between gap-x-3">
        <Link to="/progresso" className="after:absolute after:inset-0 after:rounded-[inherit]">
          <span className="text-hero-muted block text-sm font-medium">Nível</span>
          <span className="block text-5xl leading-none font-extrabold tabular-nums">{progress.level}</span>
          <span className="sr-only">Ver progresso e conquistas</span>
        </Link>
        <p className="text-right">
          <span className="text-hero-muted block text-sm font-medium">Sequência</span>
          <span className="text-hero-accent text-2xl leading-tight font-bold tabular-nums">{plural(progress.streak, 'dia', 'dias')}</span>
        </p>
      </div>
      <div className="mt-3 mb-4">
        <ProgressBar
          value={progress.levelXp}
          max={progress.levelSize}
          label="XP para o próximo nível"
          valueText={`${progress.levelXp} de ${progress.levelSize} XP`}
          fill="bg-hero-accent"
          track="bg-white/20"
        />
        <p className="text-hero-muted mt-1.5 flex flex-wrap justify-between gap-x-3 text-sm tabular-nums">
          <span>
            {formatNumber(progress.levelXp)} de {formatNumber(progress.levelSize)} XP
          </span>
          <span>+{progress.xpToday} hoje</span>
        </p>
      </div>
      <WeekDots progress={progress} today={today} />
    </section>
  )
}

/** The cards of a module: the extra ones, then its own. */
const cardsOf = (m: AppModule): (TodayCard & { isHalf?: boolean })[] => [
  ...(m.extraCards ?? []),
  { id: m.id, title: m.name, tone: m.tone, icon: m.icon, route: m.route, Summary: m.TodaySummary, isHalf: m.todaySize === 'half' },
]

function ModuleCard({ card }: { card: ReturnType<typeof cardsOf>[number] }) {
  const tone = TONES[card.tone]
  return (
    <section
      aria-label={card.title}
      className={`rounded-card relative flex min-w-0 flex-col p-4 ${tone.soft} ${card.isHalf ? '' : 'col-span-2'}`}
    >
      <h2 className={`mb-2 ${tone.ink}`}>
        {/* The link covers the card; controls inside the summary need `relative z-10`. */}
        <Link to={card.route} className="flex items-center gap-2 font-bold after:absolute after:inset-0 after:rounded-[inherit]">
          <card.icon size={20} />
          <span className="min-w-0 flex-1 truncate">{card.title}</span>
          <ChevronRightIcon size={18} className={card.isHalf ? 'hidden sm:block' : ''} />
        </Link>
      </h2>
      <div className="flex-1">
        <ErrorBoundary>
          <card.Summary />
        </ErrorBoundary>
      </div>
    </section>
  )
}

export function TodayScreen() {
  const today = useToday()
  return (
    <>
      <header className="mb-4 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-3xl font-extrabold tracking-tight">Hoje</h1>
          <p className="text-muted first-letter:uppercase">{formatLongDay(today)}</p>
        </div>
        <Link to="/ajustes" aria-label="Ajustes" className="-mr-2 grid size-11 place-items-center rounded-full">
          <SettingsIcon />
        </Link>
      </header>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-start">
        <div className="grid gap-3">
          <ProgressBlock />
          {MODULES.map(
            (m) =>
              m.TodayPrompt && (
                <ErrorBoundary key={m.id}>
                  <m.TodayPrompt />
                </ErrorBoundary>
              ),
          )}
        </div>
        <div className="grid grid-cols-2 gap-3">
          {MODULES.flatMap(cardsOf).map((card) => (
            <ModuleCard key={card.id} card={card} />
          ))}
        </div>
      </div>
      <BackupReminder />
    </>
  )
}
