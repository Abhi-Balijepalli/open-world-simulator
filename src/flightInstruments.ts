import type { SuitFrame } from './suitMotion.ts'

export function flightMode(p: SuitFrame) {
  if (p.grounded) {
    if (p.crouch) return 'CROUCH'
    return p.speed > 3 ? 'RUN' : p.speed > 0.1 ? 'WALK' : 'STAND'
  }
  if (p.wet) return p.vy < -0.5 ? 'DIVE' : p.vy > 0.5 ? 'ASCEND' : 'SUBMERGED'
  if (p.braking && p.speed > 0.1) return 'BRAKE'
  if (p.freefall && !p.braking) return 'FREEFALL'
  if (p.speed < 0.1) return p.y < 0.0001 ? 'AFLOAT' : 'HOVER'
  return p.boost ? 'BOOST' : 'FLIGHT'
}

// Vertical projection scale includes both the live field of view and zoom.
export function pitchOffset(radians: number, height: number, scaleY: number) {
  return Math.tan(radians) * height * scaleY * 0.5
}
