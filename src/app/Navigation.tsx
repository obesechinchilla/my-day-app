import { useState, type ComponentType } from 'react'
import { Link, matchRoute, usePath } from '@/shared/lib/router'
import type { AppModule } from '@/shared/module'
import { MoreIcon, Sheet, SunIcon, TONES, type IconProps } from '@/shared/ui'

/** The bottom bar fits five items; with more modules, the last one becomes "Mais". The side bar of wide screens fits them all. */
const MAX_MODULES = 4

const ITEM = 'flex min-h-14 w-full flex-col items-center justify-center gap-0.5 rounded-2xl text-[min(0.75rem,3.75vw)] font-semibold'

function Item({ icon: Icon, label, active, pill }: { icon: ComponentType<IconProps>; label: string; active: boolean; pill: string }) {
  return (
    <>
      <span className={`grid h-8 w-full max-w-14 place-items-center rounded-full transition-colors ${active ? pill : ''}`}>
        <Icon size={22} />
      </span>
      {label}
    </>
  )
}

export function Navigation({ modules }: { modules: AppModule[] }) {
  const path = usePath()
  /** Screen on which "Mais" was opened. Going back closes it. */
  const [moreOn, setMoreOn] = useState<string | null>(null)
  if (moreOn !== null && moreOn !== path) setMoreOn(null)
  const overflow = modules.length > MAX_MODULES
  const hidden = overflow ? modules.slice(MAX_MODULES - 1) : []
  const isActive = (route: string) => (route === '/' ? path === '/' : matchRoute(path, route) !== null)
  const hiddenActive = hidden.some((m) => isActive(m.route))

  return (
    <nav
      aria-label="Principal"
      className="bg-surface border-line fixed inset-x-0 bottom-0 z-20 border-t pr-16 pb-[env(safe-area-inset-bottom)] md:pr-0 md:inset-y-0 md:right-auto md:w-24 md:border-t-0 md:border-r md:overflow-y-auto md:pt-6"
    >
      <ul className="mx-auto flex max-w-lg md:flex-col md:gap-3 md:px-2">
        <li className="flex-1">
          <Link to="/" aria-current={isActive('/') ? 'page' : undefined} className={ITEM}>
            <Item icon={SunIcon} label="Hoje" active={isActive('/')} pill="bg-ink text-canvas" />
          </Link>
        </li>
        {modules.map((m) => (
          <li key={m.id} className={`flex-1 ${hidden.includes(m) ? 'hidden md:block' : ''}`}>
            <Link to={m.route} aria-current={isActive(m.route) ? 'page' : undefined} className={ITEM}>
              <Item icon={m.icon} label={m.shortName} active={isActive(m.route)} pill={`${TONES[m.tone].soft} ${TONES[m.tone].ink}`} />
            </Link>
          </li>
        ))}
        {overflow && (
          <li className="flex-1 md:hidden">
            <button type="button" aria-haspopup="dialog" aria-current={hiddenActive ? 'true' : undefined} onClick={() => setMoreOn(path)} className={ITEM}>
              <Item icon={MoreIcon} label="Mais" active={hiddenActive} pill="bg-ink text-canvas" />
            </button>
          </li>
        )}
      </ul>
      {moreOn === path && (
        <Sheet title="Mais módulos" onClose={() => setMoreOn(null)}>
          <ul className="grid gap-2">
            {hidden.map((m) => (
              <li key={m.id}>
                <Link
                  to={m.route}
                  aria-current={isActive(m.route) ? 'page' : undefined}
                  onClick={() => setMoreOn(null)}
                  className={`flex min-h-14 items-center gap-3 rounded-2xl px-4 font-semibold ${TONES[m.tone].soft} ${TONES[m.tone].ink}`}
                >
                  <m.icon />
                  {m.name}
                </Link>
              </li>
            ))}
          </ul>
        </Sheet>
      )}
    </nav>
  )
}
