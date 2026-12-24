import { dayToDate, formatLongDay, type Day } from '@/shared/lib/dates'
import { formatMinutes, plural } from '@/shared/lib/text'
import { average, type Point } from './data'

const WIDTH = 340
const [TOP, RIGHT, LEFT] = [22, 18, 30]
/** Room for the letters below. */
const BOTTOM = 24

const weekday = (day: Day) => dayToDate(day).toLocaleDateString('pt-BR', { weekday: 'narrow' })
const shortDate = (day: Day) => `${Number(day.slice(8))}/${Number(day.slice(5, 7))}`
/** "7h30", to fit above a dot. */
const shortTime = (minutes: number) => `${Math.floor(minutes / 60)}h${minutes % 60 ? String(minutes % 60).padStart(2, '0') : ''}`

/** Whole hours around the values, never fewer than four, so a small difference does not look big. */
function hourRange(values: number[]): [low: number, high: number] {
  const low = Math.max(0, Math.floor(Math.min(...values) / 60) - 1)
  return [low, Math.max(low + 4, Math.ceil(Math.max(...values) / 60) + 1)]
}

/** One dot for each registered night, joined in order. The line is dashed over days without one. */
export function SleepChart({ points, height = 200 }: { points: Point[]; height?: number }) {
  const known = points.flatMap(({ day, minutes }, index) => (minutes === null ? [] : [{ day, minutes, index }]))
  if (!known.length) return null
  const [low, high] = hourRange(known.map((p) => p.minutes))
  const y = (minutes: number) => TOP + ((high * 60 - minutes) / ((high - low) * 60)) * (height - TOP - BOTTOM)
  const step = high - low > 6 ? 3 : 2
  const hours = Array.from({ length: Math.floor((high - low) / step) + 1 }, (_, i) => low + i * step)
  const isWeek = points.length <= 7
  /** Room for half of the first label, clear of the hours. */
  const start = LEFT + (isWeek ? 22 : 8)
  const x = (index: number) => start + (index * (WIDTH - start - RIGHT)) / Math.max(1, points.length - 1)
  /** In a valley the lines come from above, so the label goes below, unless it would cover the letters of the days. */
  const isValley = (i: number) => y(known[i]!.minutes) + 21 < height - BOTTOM && [known[i - 1], known[i + 1]].some((p) => p && p.minutes > known[i]!.minutes) && ![known[i - 1], known[i + 1]].some((p) => p && p.minutes < known[i]!.minutes)
  /** Counted from today, so the last day always has its label. */
  const labelEvery = isWeek ? 1 : Math.ceil(points.length / 5)
  const latest = known.at(-1)!

  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${height}`}
      role="img"
      aria-label={`Sono nos últimos ${points.length} dias: ${plural(known.length, 'noite registrada', 'noites registradas')}, média de ${formatMinutes(average(points)!)}. Última: ${formatMinutes(latest.minutes)}, ${formatLongDay(latest.day)}.`}
      className="block w-full text-[13px] tabular-nums"
    >
      {hours.map((hour) => (
        <g key={hour}>
          <line x1={LEFT} x2={WIDTH - 4} y1={y(hour * 60)} y2={y(hour * 60)} className="stroke-line" />
          <text x={LEFT - 6} y={y(hour * 60) + 4} textAnchor="end" className="fill-muted">
            {hour}h
          </text>
        </g>
      ))}
      {points.map(({ day }, i) =>
        (points.length - 1 - i) % labelEvery === 0 ? (
          <text
            key={day}
            x={x(i)}
            y={height - 6}
            textAnchor={!isWeek && i === points.length - 1 ? 'end' : 'middle'}
            className={i === points.length - 1 ? 'fill-ink font-bold' : 'fill-muted'}
          >
            {isWeek ? weekday(day) : shortDate(day)}
          </text>
        ) : null,
      )}
      {known.slice(1).map((point, i) => {
        const before = known[i]!
        return (
          <line
            key={point.day}
            x1={x(before.index)}
            y1={y(before.minutes)}
            x2={x(point.index)}
            y2={y(point.minutes)}
            strokeWidth={isWeek ? 3 : 2}
            strokeLinecap="round"
            strokeDasharray={point.index - before.index > 1 ? '2 6' : undefined}
            className="stroke-sleep-strong"
          />
        )
      })}
      {known.map((point, i) => (
        <g key={point.day}>
          <circle cx={x(point.index)} cy={y(point.minutes)} r={isWeek ? 6 : points.length > 31 ? 2.5 : 4} className="fill-sleep-strong stroke-surface" strokeWidth={isWeek ? 2 : 1} />
          {isWeek && (
            <text x={x(point.index)} y={y(point.minutes) + (isValley(i) ? 21 : -11)} textAnchor="middle" className="fill-ink stroke-surface font-bold" strokeWidth={4} paintOrder="stroke">
              {shortTime(point.minutes)}
            </text>
          )}
        </g>
      ))}
    </svg>
  )
}
