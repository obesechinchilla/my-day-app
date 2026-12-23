import { useContext, type ReactNode } from 'react'
import { BackLink } from '@/shared/lib/router'
import { ChevronLeftIcon } from './icons'
import { ModuleMark } from './moduleMark'
import { TONES } from './tones'

interface PageHeaderProps {
  title: string
  /** Route of the previous level; shows a back button. */
  back?: string
  /** Buttons on the right. */
  children?: ReactNode
}

/** Every screen starts with one; it holds the page's only h1. */
export function PageHeader({ title, back, children }: PageHeaderProps) {
  const mark = useContext(ModuleMark)
  return (
    <header className="mb-4 flex min-h-12 flex-wrap items-center gap-1">
      {back && (
        <BackLink to={back} aria-label="Voltar" className="-ml-2 grid size-11 shrink-0 place-items-center rounded-full">
          <ChevronLeftIcon />
        </BackLink>
      )}
      {!back && mark && (
        <span className={`mr-2 grid size-11 shrink-0 place-items-center rounded-2xl ${TONES[mark.tone].strong} text-on-strong`}>
          <mark.icon size={26} />
        </span>
      )}
      <h1 className="min-w-[min(100%,6rem)] flex-1 hyphens-auto text-3xl font-extrabold tracking-tight break-words">{title}</h1>
      {children}
    </header>
  )
}

interface EmptyStateProps {
  title: string
  /** Says what to do next. */
  children?: ReactNode
}

export function EmptyState({ title, children }: EmptyStateProps) {
  return (
    <div className="border-control rounded-card border border-dashed px-5 py-8 text-center">
      <p className="font-bold">{title}</p>
      {children && <div className="text-muted mt-1">{children}</div>}
    </div>
  )
}

interface ProgressBarProps {
  value: number
  max: number
  label: string
  /** Text for screen readers, e.g. "1200 de 2000 kcal". */
  valueText?: string
  /** Colour classes of the filled part and of the track. */
  fill?: string
  track?: string
}

export function ProgressBar({ value, max, label, valueText, fill = 'bg-ink', track = 'bg-line' }: ProgressBarProps) {
  const ratio = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={Math.min(value, max)}
      aria-valuetext={valueText}
      className={`h-2.5 w-full overflow-hidden rounded-full ${track}`}
    >
      <div className={`h-full rounded-full transition-[width] duration-500 ${fill}`} style={{ width: `${ratio * 100}%` }} />
    </div>
  )
}
