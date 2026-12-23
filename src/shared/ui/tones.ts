import type { Tone } from '@/shared/module'

/** Full class names, so Tailwind can find them. */
export const TONES: Record<Tone, { soft: string; strong: string; ink: string; strongText: string }> = {
  planner: { soft: 'bg-planner', strong: 'bg-planner-strong', ink: 'text-planner-ink', strongText: 'text-planner-strong' },
  calories: { soft: 'bg-calories', strong: 'bg-calories-strong', ink: 'text-calories-ink', strongText: 'text-calories-strong' },
  workout: { soft: 'bg-workout', strong: 'bg-workout-strong', ink: 'text-workout-ink', strongText: 'text-workout-strong' },
  notes: { soft: 'bg-notes', strong: 'bg-notes-strong', ink: 'text-notes-ink', strongText: 'text-notes-strong' },
  essentials: { soft: 'bg-essentials', strong: 'bg-essentials-strong', ink: 'text-essentials-ink', strongText: 'text-essentials-strong' },
  sleep: { soft: 'bg-sleep', strong: 'bg-sleep-strong', ink: 'text-sleep-ink', strongText: 'text-sleep-strong' },
}
