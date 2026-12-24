import { isEmoji } from './emoji'
import { ICONS } from './tagIcons'

/** Decorative: the name of the tag goes beside it. Draws nothing for a tag without an icon. */
export function TagSymbol({ icon, size = 16 }: { icon: string | null; size?: number }) {
  if (!icon) return null
  const drawn = ICONS.get(icon)
  if (drawn) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
        <path d={drawn.path} />
      </svg>
    )
  }
  return isEmoji(icon) ? (
    <span aria-hidden="true" className="shrink-0 leading-none" style={{ fontSize: size }}>
      {icon}
    </span>
  ) : null
}
