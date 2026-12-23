import { Link } from '@/shared/lib/router'

const TABS = [
  ['day', 'Hoje', '/planejamento'],
  ['goals', 'Metas', '/planejamento/metas'],
  ['essentials', 'Essentials', '/planejamento/essentials'],
] as const

export function Tabs({ current }: { current: (typeof TABS)[number][0] }) {
  return (
    <nav aria-label="Partes de Metas" className="bg-surface mb-4 flex flex-wrap rounded-[1.625rem] p-1">
      {TABS.map(([id, label, route]) => (
        <Link
          key={id}
          to={route}
          aria-current={id === current ? 'page' : undefined}
          className="aria-[current=page]:bg-ink aria-[current=page]:text-canvas grid min-h-11 min-w-max flex-[1_0_30%] place-items-center rounded-full px-2 text-sm font-semibold"
        >
          {label}
        </Link>
      ))}
    </nav>
  )
}
