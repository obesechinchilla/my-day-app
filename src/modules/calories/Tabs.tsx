import { Link } from '@/shared/lib/router'

const TABS = [
  ['day', 'Dia', '/calorias'],
  ['recipes', 'Receitas', '/calorias/receitas'],
  ['shopping', 'Compras', '/calorias/compras'],
] as const

export function Tabs({ current }: { current: (typeof TABS)[number][0] }) {
  return (
    <nav aria-label="Partes de Calorias" className="bg-surface mb-4 grid grid-cols-3 rounded-full p-1">
      {TABS.map(([id, label, route]) => (
        <Link
          key={id}
          to={route}
          aria-current={id === current ? 'page' : undefined}
          className="aria-[current=page]:bg-ink aria-[current=page]:text-canvas grid min-h-11 place-items-center rounded-full text-sm font-semibold"
        >
          {label}
        </Link>
      ))}
    </nav>
  )
}
