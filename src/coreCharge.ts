// Suit energy is spent once, on discharge. Releasing X between animation
// frames must still produce exactly one hit, even at low frame rates.
export const fullCost = 55
export const chargeSeconds = 1.45
export function coreCharge() {
  let held = false,
    queued = false,
    amount = 0,
    age = Infinity,
    power = 0,
    cooldown = 0
  const duration = () => 0.28 + 0.46 * power
  function cancel() {
    held = queued = false
    amount = 0
  }
  return {
    begin(energy: number) {
      if (held || queued || cooldown > 0 || energy < fullCost) return false
      held = true
      return true
    },
    release() {
      if (held) queued = true
      held = false
    },
    cancel,
    reset() {
      cancel()
      age = Infinity
      power = cooldown = 0
    },
    advance(dt: number) {
      age += dt
      cooldown = Math.max(0, cooldown - dt)
      if (held) amount = Math.min(1, amount + dt / chargeSeconds)
      if (!queued) return 0
      power = Math.max(0.08, amount)
      cancel()
      age = 0
      cooldown = duration() + 0.53
      return Math.round(14 + (fullCost - 14) * power)
    },
    get charging() {
      return held || queued
    },
    get locked() {
      return held || queued || age < duration()
    },
    get amount() {
      return amount
    },
    get power() {
      return power
    },
    get age() {
      return age
    },
    get cooldown() {
      return cooldown
    },
    get blast() {
      const v = Math.min(1, age / duration())
      return 1 - v * (0.7 + v * 0.3)
    },
  }
}
