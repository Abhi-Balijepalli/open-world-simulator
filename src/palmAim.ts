import * as T from 'three'
import { aimDirection } from './reticle.ts'

// For a prone pilot the chest is rotated almost a quarter turn from the
// standing discharge clip. Steer each arm after sampling the authored pose,
// keeping the twist and finger tracks, then restore it before the next mix.
export function palmAim(body: T.Object3D, camera: T.Camera) {
  const forward = new T.Vector3(),
    up = new T.Vector3(),
    right = new T.Vector3()
  const desired = new T.Vector3(),
    axis = new T.Vector3(),
    inverse = new T.Quaternion(),
    delta = new T.Quaternion()
  const links = ['L', 'R'].flatMap((side, i) => {
    const sign = i === 0 ? -1 : 1
    return ['UpperArm', 'Forearm'].flatMap((part, j) => {
      const joint = body.getObjectByName(part + '_' + side)
      const child = body.getObjectByName((j === 0 ? 'Forearm' : 'Hand') + '_' + side)
      if (!joint?.parent || !child || child.parent !== joint || child.position.lengthSq() < 1e-9)
        return []
      return [{ joint, sign, upper: j === 0, child, rest: new T.Quaternion() }]
    })
  })
  let weighted = false,
    prior = 0,
    mix = 0,
    age = Infinity
  function prepare() {
    if (!weighted) return
    for (const { joint, rest } of links) joint.quaternion.copy(rest)
    weighted = false
  }
  return {
    prepare,
    fire() {
      prior = mix
      age = 0
    },
    reset() {
      prepare()
      age = Infinity
      mix = prior = 0
    },
    tick(dt: number) {
      age += dt
      // A repeat shot can arrive before both elbows have relaxed.
      mix =
        T.MathUtils.lerp(prior, 1, T.MathUtils.smoothstep(age, 0.018, 0.197)) *
        (1 - T.MathUtils.smoothstep(age, 0.34, 0.6))
      if (!mix) return
      aimDirection(camera, forward)
      up.setFromMatrixColumn(camera.matrixWorld, 1)
      right.setFromMatrixColumn(camera.matrixWorld, 0)
      weighted = true
      for (const { joint, sign, upper, child, rest } of links) {
        rest.copy(joint.quaternion)
        const parent = joint.parent!
        parent.getWorldQuaternion(inverse).invert()
        desired
          .copy(forward)
          .addScaledVector(right, sign * (upper ? 0.46 : 0.095))
          .addScaledVector(up, upper ? -0.19 : 0.16)
          .normalize()
          .applyQuaternion(inverse)
        axis.copy(child.position).normalize().applyQuaternion(rest)
        delta.setFromUnitVectors(axis, desired).multiply(rest)
        joint.quaternion.slerp(delta, mix)
      }
    },
  }
}
