import { achievementStatus, useProgress, type AchievementStatus } from '@/shared/gamification'
import { formatNumber, plural } from '@/shared/lib/text'
import { useToday } from '@/shared/lib/useToday'
import { LockIcon, PageHeader, ProgressBar, TONES, TrophyIcon } from '@/shared/ui'
import { ALL_ACHIEVEMENTS, MODULES } from './modules'
import { WeekDots } from './WeekDots'

function AchievementItem({ item }: { item: AchievementStatus }) {
  return (
    <li className={`rounded-card flex items-center gap-3 p-3 ${item.unlocked ? 'bg-surface' : 'border-line border'}`}>
      <span className={`grid size-11 shrink-0 place-items-center rounded-full ${item.unlocked ? 'bg-hero text-hero-accent' : 'bg-line text-muted'}`}>
        {item.unlocked ? <TrophyIcon size={22} /> : <LockIcon size={20} />}
      </span>
      <div className="min-w-0 flex-1">
        <h3 className="font-bold">
          {item.title}
          <span className="sr-only">{item.unlocked ? ' (conquistada)' : ' (ainda não conquistada)'}</span>
        </h3>
        <p className="text-muted text-sm">{item.description}</p>
        {!item.unlocked && item.target > 1 && (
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

export function ProgressScreen() {
  const today = useToday()
  const data = useProgress()
  if (!data) return <PageHeader title="Progresso" back="/" />
  const { progress } = data
  const achievements = achievementStatus(ALL_ACHIEVEMENTS, progress)
  const unlocked = achievements.filter((a) => a.unlocked)
  // Closest to being earned first.
  const locked = achievements.filter((a) => !a.unlocked).sort((a, b) => b.value / b.target - a.value / a.target)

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

        <section aria-labelledby="achievements-title">
          <h2 id="achievements-title" className="mb-2 flex items-baseline justify-between text-xl font-bold">
            Conquistas
            <span className="text-muted text-base font-semibold tabular-nums">
              {unlocked.length} de {achievements.length}
            </span>
          </h2>
          <ul className="grid gap-2 sm:grid-cols-2">
            {[...unlocked, ...locked].map((a) => (
              <AchievementItem key={a.id} item={a} />
            ))}
          </ul>
        </section>
      </div>
    </>
  )
}
