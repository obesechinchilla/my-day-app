/**
 * Goes to the weight after a food is chosen, inside the tap, which keeps the keyboard open.
 * Above the keyboard there is room for little: the panel is placed to show the food, the weight and its measures.
 */
export function focusWeight(input: HTMLInputElement | null) {
  input?.focus({ preventScroll: true })
  input?.parentElement?.scrollIntoView({ block: 'start' })
}
