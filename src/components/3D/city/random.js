/** Random numbers from a seed, so each visit shows the same city. */
export function createRandom(seed) {
  let value = seed
  const next = () => {
    value = (value * 16807) % 2147483647
    return value / 2147483647
  }
  return {
    next,
    between: (low, high) => low + (high - low) * next(),
    pick: list => list[Math.floor(next() * list.length)],
    chance: part => next() < part
  }
}
