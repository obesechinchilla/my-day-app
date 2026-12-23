import { useEffect, useRef, useState } from 'react'
import { Link, matchRoute, usePath } from '@/shared/lib/router'
import { EmptyState, ModuleMark, PageHeader, PencilIcon, Sheet } from '@/shared/ui'
import { ErrorBoundary } from './ErrorBoundary'
import { MODULES } from './modules'
import { Navigation } from './Navigation'
import { ProgressScreen } from './ProgressScreen'
import { Rewards } from './Rewards'
import { useScrollMemory } from './scrollMemory'
import { SettingsScreen } from './SettingsScreen'
import { TodayScreen } from './TodayScreen'

const Capture = MODULES.find((m) => m.QuickCapture)?.QuickCapture

function resolve(path: string) {
  if (path === '/') return { title: 'Hoje', screen: <TodayScreen /> }
  if (path === '/progresso') return { title: 'Progresso', screen: <ProgressScreen /> }
  if (path === '/ajustes') return { title: 'Ajustes', screen: <SettingsScreen /> }
  for (const m of MODULES) {
    const rest = matchRoute(path, m.route)
    if (rest) return { title: m.name, screen: <ModuleMark value={m}><m.Screen path={rest} /></ModuleMark> }
  }
  return {
    title: 'Página não encontrada',
    screen: (
      <>
        <PageHeader title="Página não encontrada" />
        <EmptyState title="Este endereço não existe no app">
          <Link to="/" className="inline-flex min-h-11 items-center font-bold underline">
            Ir para Hoje
          </Link>
        </EmptyState>
      </>
    ),
  }
}

export function App() {
  const path = usePath()
  const main = useRef<HTMLElement>(null)
  const lastPath = useRef(path)
  /** Screen on which the quick note was opened. Going back closes it, and the text stays as a draft. */
  const [capturingOn, setCapturingOn] = useState<string | null>(null)
  if (capturingOn !== null && capturingOn !== path) setCapturingOn(null)
  const { title, screen } = resolve(path)
  useScrollMemory(path)

  useEffect(() => {
    document.title = title === 'Hoje' ? 'Meu dia' : `${title} | Meu dia`
  }, [title])

  useEffect(() => {
    if (lastPath.current === path) return
    lastPath.current = path
    // Keep focus where the new screen put it (e.g. an autofocused field).
    if (!main.current?.contains(document.activeElement)) main.current?.focus({ preventScroll: true })
  }, [path])

  return (
    <>
      <Navigation modules={MODULES} />
      <main
        ref={main}
        tabIndex={-1}
        className="px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[calc(6.5rem+env(safe-area-inset-bottom))] md:pt-8 md:pb-28 md:pl-32"
      >
        <div className="mx-auto max-w-5xl">
          <ErrorBoundary key={title} resetKey={path}>
            {screen}
          </ErrorBoundary>
        </div>
      </main>
      {/* On phones it sits in the bar, beside the modules, so it never covers what is on screen. */}
      {Capture && (
        <button
          type="button"
          aria-label="Anotar uma ideia"
          aria-haspopup="dialog"
          onClick={() => setCapturingOn(path)}
          className="bg-ink text-canvas fixed right-3 bottom-[calc(0.25rem+env(safe-area-inset-bottom))] z-20 grid size-12 place-items-center rounded-2xl transition-transform active:scale-95 md:right-8 md:bottom-8 md:size-14 md:shadow-lg"
        >
          <PencilIcon size={26} />
        </button>
      )}
      {Capture && capturingOn === path && (
        <Sheet title="Anotar uma ideia" onClose={() => setCapturingOn(null)}>
          <Capture onDone={() => setCapturingOn(null)} />
        </Sheet>
      )}
      <ErrorBoundary silent resetKey={path}>
        <Rewards />
      </ErrorBoundary>
    </>
  )
}
