import { useEffect, useRef, useState } from 'react'
import { achievementStatus, useProgress } from '@/shared/gamification'
import { TrophyIcon } from '@/shared/ui'
import { ALL_ACHIEVEMENTS } from './modules'
import { playRewardSound } from './sound'

interface Reward {
  id: string
  /** What it is for. */
  events: string[]
  xp: number
  level: number | null
  achievements: string[]
}

/** Older events (import, undo of a deletion) don't celebrate again. */
const RECENT_MS = 5000

/**
 * Watches the event history and shows what was just earned.
 * Never blocks touches and goes away by itself.
 */
export function Rewards() {
  const data = useProgress()
  const previous = useRef<{ ids: Set<string>; level: number; unlocked: Set<string> }>(null)
  const [reward, setReward] = useState<Reward | null>(null)

  useEffect(() => {
    if (!data) return
    const { events, progress } = data
    const unlocked = achievementStatus(ALL_ACHIEVEMENTS, progress).filter((a) => a.unlocked)
    const before = previous.current
    previous.current = {
      ids: new Set(events.map((e) => e.id)),
      level: progress.level,
      unlocked: new Set(unlocked.map((a) => a.id)),
    }
    if (!before) return
    const now = Date.now()
    const fresh = events.filter((e) => !before.ids.has(e.id) && now - Date.parse(e.at) < RECENT_MS)
    if (fresh.length === 0) {
      // Undone while still on screen: there is nothing to celebrate any more.
      const now = new Set(events.map((e) => e.id))
      setReward((shown) => (shown?.events.some((id) => !now.has(id)) ? null : shown))
      return
    }
    const next: Reward = {
      id: `${fresh[0]!.id}@${now}`,
      events: fresh.map((e) => e.id),
      xp: fresh.reduce((sum, e) => sum + (progress.xpByEvent.get(e.id) ?? 0), 0),
      level: progress.level > before.level ? progress.level : null,
      achievements: unlocked.filter((a) => !before.unlocked.has(a.id)).map((a) => a.title),
    }
    if (!next.xp && !next.level && next.achievements.length === 0) return
    setReward(next)
    void playRewardSound()
  }, [data])

  useEffect(() => {
    if (!reward) return
    const timer = setTimeout(() => setReward(null), reward.level || reward.achievements.length ? 4500 : 1800)
    return () => clearTimeout(timer)
  }, [reward])

  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 top-[max(0.75rem,env(safe-area-inset-top))] z-40 flex justify-center px-4">
      {reward && (
        <div key={reward.id} className="animate-drop bg-hero text-hero-ink flex max-w-sm items-center justify-center gap-x-3 rounded-3xl max-[19rem]:flex-wrap px-5 py-2.5 shadow-lg ring-1 ring-white/20">
          {reward.xp > 0 && <span className="text-hero-accent shrink-0 text-lg font-extrabold tabular-nums">+{reward.xp} XP</span>}
          {(reward.level || reward.achievements.length > 0) && (
            <span className="min-w-0 text-sm font-semibold">
              {reward.level && <span className="block">Você chegou ao nível {reward.level}</span>}
              {reward.achievements.length > 0 && (
                <span className="flex items-center gap-1.5">
                  <TrophyIcon size={16} />
                  {reward.achievements.slice(0, 2).join(', ')}
                  {reward.achievements.length > 2 && ` e mais ${reward.achievements.length - 2}`}
                </span>
              )}
            </span>
          )}
        </div>
      )}
    </div>
  )
}
