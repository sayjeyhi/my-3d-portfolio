/** How close the visitor passed people at speed. The display reads it. */
export const nearMiss = { count: 0, best: Infinity, last: 0, at: -Infinity }

/** `gap` is the space in metres between the handlebar and the other one. */
export function addNearMiss(gap, now) {
  nearMiss.last = Math.max(0.02, gap)
  nearMiss.best = Math.min(nearMiss.best, nearMiss.last)
  nearMiss.count++
  nearMiss.at = now
}
