import type { ComponentType } from 'react'
import type { Achievement, XpAction } from './gamification'
import type { IconProps } from './ui/icons'

/** Colour family of a module. Classes are in `TONES` (shared/ui): soft background, strong fill, readable ink. */
export type Tone = 'planner' | 'calories' | 'workout' | 'notes' | 'sleep' | 'essentials'

/** A card on "Hoje". The app draws the card, title and link around `Summary`. */
export interface TodayCard {
  id: string
  title: string
  tone: Tone
  icon: ComponentType<IconProps>
  /** Where a tap on the card goes. */
  route: string
  Summary: ComponentType
}

/** The only thing `app/` knows about a module. Exported by `src/modules/<name>/index.ts`. */
export interface AppModule {
  id: string
  /** Name in the interface. */
  name: string
  /** Up to 9 characters, for the bottom bar. */
  shortName: string
  tone: Tone
  icon: ComponentType<IconProps>
  /** Starts with "/", e.g. "/notas". */
  route: string
  /** `path` has the segments after `route`: "/notas/abc" gives ["abc"]. */
  Screen: ComponentType<{ path: string[] }>
  /** Content of this module's card on "Hoje". The app draws the card, title and link around it. */
  TodaySummary: ComponentType
  /** Other cards of this module, before its own. */
  extraCards?: TodayCard[]
  /** Optional line above the cards of "Hoje", for something that belongs to an hour of the day. Draws nothing at other times. */
  TodayPrompt?: ComponentType
  /** Width of the card on "Hoje": two "half" cards share a row on phones (about 165px each). */
  todaySize: 'full' | 'half'
  xpActions: XpAction[]
  achievements: Achievement[]
  /**
   * Optional global quick capture, opened by the floating button on every screen.
   * Must focus its field on mount and call `onDone` after saving.
   */
  QuickCapture?: ComponentType<{ onDone: () => void }>
}
