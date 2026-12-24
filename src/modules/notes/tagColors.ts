/** Full class names, so Tailwind can find them. The keys are saved in tags: never rename one. */
export const TAG_COLORS: Record<string, { name: string; soft: string; strong: string }> = {
  yellow: { name: 'Amarelo', soft: 'bg-notes text-notes-ink', strong: 'bg-notes-strong text-on-strong' },
  orange: { name: 'Laranja', soft: 'bg-calories text-calories-ink', strong: 'bg-calories-strong text-on-strong' },
  red: { name: 'Vermelho', soft: 'bg-red text-red-ink', strong: 'bg-red-strong text-on-strong' },
  pink: { name: 'Rosa', soft: 'bg-essentials text-essentials-ink', strong: 'bg-essentials-strong text-on-strong' },
  purple: { name: 'Roxo', soft: 'bg-sleep text-sleep-ink', strong: 'bg-sleep-strong text-on-strong' },
  blue: { name: 'Azul', soft: 'bg-planner text-planner-ink', strong: 'bg-planner-strong text-on-strong' },
  teal: { name: 'Turquesa', soft: 'bg-teal text-teal-ink', strong: 'bg-teal-strong text-on-strong' },
  green: { name: 'Verde', soft: 'bg-workout text-workout-ink', strong: 'bg-workout-strong text-on-strong' },
  brown: { name: 'Marrom', soft: 'bg-brown text-brown-ink', strong: 'bg-brown-strong text-on-strong' },
  gray: { name: 'Cinza', soft: 'bg-gray text-gray-ink', strong: 'bg-gray-strong text-on-strong' },
}
export const DEFAULT_COLOR = 'yellow'
export const colorOf = (key: string) => TAG_COLORS[key] ?? TAG_COLORS[DEFAULT_COLOR]!
