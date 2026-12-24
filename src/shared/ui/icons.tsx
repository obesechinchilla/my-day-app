import type { ReactNode } from 'react'

export interface IconProps {
  /** Size in pixels. */
  size?: number
  className?: string
}

/** Decorative: the text or `label` beside the icon gives its meaning. */
const icon = (paths: ReactNode) =>
  function Icon({ size = 24, className }: IconProps) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className={`shrink-0 ${className ?? ''}`}
      >
        {paths}
      </svg>
    )
  }

export const SunIcon = icon(<><circle cx="12" cy="12" r="4" /><path d="M12 3v1.5M12 19.5V21M3 12h1.5M19.5 12H21M5.6 5.6l1.1 1.1M17.3 17.3l1.1 1.1M5.6 18.4l1.1-1.1M17.3 6.7l1.1-1.1" /></>)
export const PlannerIcon = icon(<><path d="M4 6.5 5.5 8 8 5M4 16.5 5.5 18 8 15M12 7h8M12 17h8" /></>)
export const CaloriesIcon = icon(<><path d="M7 3v7a2.5 2.5 0 0 1-5 0V3M4.500 3v18M17 21v-7M17 14c-2.500 0-3.500-2-3.500-5s1.500-6 3.500-6 3.500 3 3.500 6-1 5-3.500 5Z" /></>)
export const WaterIcon = icon(<path d="M12 3.500c3.500 4 6 7 6 10.500a6 6 0 0 1-12 0c0-3.500 2.500-6.500 6-10.500Z" />)
export const WorkoutIcon = icon(<path d="M6.500 7v10M3.500 9.500v5M17.500 7v10M20.500 9.500v5M6.500 12h11" />)
export const NotesIcon = icon(<path d="M5 4h14v10l-6 6H5ZM19 14h-6v6M9 9h6" />)
export const SleepIcon = icon(<path d="M19.500 14.500A8 8 0 0 1 9.500 4.500a8 8 0 1 0 10 10ZM15 4h4.500L15 9h4.500" />)
export const StarIcon = icon(<path d="m12 3.500 2.600 5.400 5.900.8-4.300 4.100 1 5.900-5.200-2.900-5.200 2.900 1-5.900L3.500 9.700l5.900-.8Z" />)
export const TagIcon = icon(<path d="M3 3h9l9 9-9 9-9-9ZM8 8v.01" />)
export const ImageIcon = icon(<path d="M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM8.5 9.5v.01M4 18l5-5 3 3 4-5 5 5.5" />)
export const PlusIcon = icon(<path d="M12 5v14M5 12h14" />)
export const MinusIcon = icon(<path d="M5 12h14" />)
export const CheckIcon = icon(<path d="m5 12.500 4.500 4.500L19 7.500" />)
export const CloseIcon = icon(<path d="M6 6l12 12M18 6 6 18" />)
export const TrashIcon = icon(<path d="M4 7h16M9 7V4h6v3M6.500 7l1 13h9l1-13M10 11v5M14 11v5" />)
export const PencilIcon = icon(<path d="M4 20l1-4.500L16 4.500l3.500 3.500L8.500 19ZM13.500 7l3.500 3.500" />)
export const ArrowRightIcon = icon(<path d="M5 12h14M13 6l6 6-6 6" />)
export const ChevronRightIcon = icon(<path d="m9 5 7 7-7 7" />)
export const ChevronLeftIcon = icon(<path d="m15 5-7 7 7 7" />)
export const SettingsIcon = icon(<><path d="M4 7h9M19 7h1M4 17h1M11 17h9" /><circle cx="16" cy="7" r="2.500" /><circle cx="8" cy="17" r="2.500" /></>)
export const TrophyIcon = icon(<path d="M7 4h10v6a5 5 0 0 1-10 0ZM7 6H4c0 3 1 5 3.500 5M17 6h3c0 3-1 5-3.500 5M12 15v5M8.500 20h7" />)
export const RepeatIcon = icon(<path d="M4 11a7 7 0 0 1 12-4.500L19 9M19 4v5h-5M20 13a7 7 0 0 1-12 4.500L5 15M5 20v-5h5" />)
export const ClockIcon = icon(<><circle cx="12" cy="12" r="8.500" /><path d="M12 7.500V12l3 2" /></>)
export const ShareIcon = icon(<path d="M12 15V3.500M8 7l4-3.500L16 7M7 11H5v9h14v-9h-2" />)
export const MoreIcon = icon(<path strokeWidth={4} d="M5 12h.01M12 12h.01M19 12h.01" />)
export const TargetIcon = icon(<path d="M12 3a9 9 0 1 0 9 9M12 7.500a4.500 4.500 0 1 0 4.500 4.500M12 12l8-8M17 4v3h3" />)
export const PinIcon = icon(<path d="M9 4h6l-1 6 3 3H7l3-3ZM12 13v7" />)
export const LockIcon = icon(<path d="M6 11h12v9H6ZM8.500 11V8a3.500 3.500 0 0 1 7 0v3" />)
