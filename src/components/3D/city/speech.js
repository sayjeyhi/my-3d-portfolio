/** Places of the lines with a special use in `PEOPLE`. The lines after them fit at any time. */
export const [MEET, BACK, RAIN, FRIGHT] = [0, 1, 2, 3]
const OTHER = 4

/** What a person remembers of the visitor. The line at the place `first` is the first of the other lines. */
export const createMemory = (first = OTHER) => ({
  visit: null,
  saidRain: false,
  next: Math.max(0, first - OTHER)
})

/**
 * The place of the line that a person says to the visitor. `visit` counts how often the visitor came to the
 * group. Everybody greets a visitor who is new or comes back, and says one thing about each shower. The other
 * lines come one after another, so nobody repeats a line before all of them are used.
 */
export function chooseLine(memory, count, { visit, isRaining }) {
  const isNew = memory.visit === null
  const isBack = !isNew && memory.visit !== visit
  memory.visit = visit
  if (!isRaining) memory.saidRain = false
  if (isNew) return MEET
  if (isRaining && !memory.saidRain) {
    memory.saidRain = true
    return RAIN
  }
  if (isBack) return BACK
  return OTHER + (memory.next++ % (count - OTHER))
}
