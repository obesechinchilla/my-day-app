import { Link } from '@/shared/lib/router'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { EmptyState, PageHeader } from '@/shared/ui'
import { getPlan, getSession } from './data'
import { HomeScreen } from './HomeScreen'
import { PlanEditor } from './PlanEditor'
import { SessionScreen } from './SessionScreen'

export function Screen({ path }: { path: string[] }) {
  const [section, id] = path
  if (!section) return <HomeScreen />
  if (section === 'ficha' && id === 'nova') return <PlanEditor key="nova" />
  if (section === 'ficha' && id) return <EditPlan key={id} id={id} />
  if (section === 'treino' && id) return <OpenSession key={id} id={id} />
  return <NotFound title="Página não encontrada" />
}

function EditPlan({ id }: { id: string }) {
  const plan = useLiveQuery(() => getPlan(id), id)
  if (plan === undefined) return null
  return plan ? <PlanEditor plan={plan} /> : <NotFound title="Esta ficha não existe mais" />
}

function OpenSession({ id }: { id: string }) {
  const session = useLiveQuery(() => getSession(id), id)
  if (session === undefined) return null
  return session ? <SessionScreen session={session} /> : <NotFound title="Este treino não existe mais" />
}

function NotFound({ title }: { title: string }) {
  return (
    <>
      <PageHeader title="Academia" back="/academia" />
      <EmptyState title={title}>
        <Link to="/academia" className="inline-flex min-h-11 items-center font-bold underline">
          Ver fichas e treinos
        </Link>
      </EmptyState>
    </>
  )
}
