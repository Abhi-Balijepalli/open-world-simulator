// Joint distances in meters for a nominal 1.75 m adult. The instance matrix
// applies a single scale to the entire rig and the distance traveled per step.
export const femur = 0.426
export const shin = 0.408
export const stride = 1.217
const stance = 0.556
export function walkCycle(phase: number) {
  const p = phase - Math.floor(phase)
  const swing = Math.max(0, (p - stance) / (1 - stance))
  // The supporting foot travels backward at exactly the body's velocity.
  // Complete the airborne return using a smooth toe-off and heel strike.
  const forward = stride * (stance * 0.5 - p + swing * swing * (3 - 2 * swing))
  const lift = 0.101 * Math.sin(swing * Math.PI) ** 2
  const hip = 0.861 - 0.033 * Math.cos(4 * Math.PI * (p - 0.034))
  const ankle = 0.081 + lift
  return { forward, hip, ankle, swing }
}

export function kneeFlex(down: number, forward: number) {
  const distance = Math.max(1e-5, Math.hypot(down, forward))
  const cosine = (femur * femur + distance * distance - shin * shin) / (2 * femur * distance)
  const thigh = Math.atan2(forward, down) + Math.acos(Math.max(-1, Math.min(1, cosine)))
  const kneeDown = femur * Math.cos(thigh)
  const kneeForward = femur * Math.sin(thigh)
  const calf = Math.atan2(forward - kneeForward, down - kneeDown)
  return { thigh, kneeDown, kneeForward, calf }
}
