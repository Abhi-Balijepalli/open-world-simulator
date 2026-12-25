// Keep every hull clear of the Duwamish breakwaters and the north shore.
// Each lane is in the local grid, with z increasing toward the southeast.
export const crossing = { first: -1250, spacing: 190, lanes: 7, start: -1200, end: 2810 }
export function ferryZ(t: number, speed: number, phase: number, sign: number) {
  const progress = (t * speed + phase) % (crossing.end - crossing.start)
  return sign > 0 ? crossing.start + progress : crossing.end - progress
}
