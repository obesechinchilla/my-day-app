import { DayScreen } from './DayScreen'
import { GoalScreen } from './GoalScreen'
import { GoalsScreen } from './GoalsScreen'

export function Screen({ path }: { path: string[] }) {
  const [section, id] = path
  if (section !== 'metas') return <DayScreen asked={section} />
  if (id === 'historico') return <GoalsScreen closed />
  return id ? <GoalScreen key={id} id={id} /> : <GoalsScreen />
}
