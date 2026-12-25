import {
  cameraPosition,
  float,
  normalWorld,
  positionWorld,
  texture,
  uniform,
  vec3,
} from 'three/tsl'
import { frontageSpan, type frontageLight } from './frontageLight'

export function pavementBounce(field?: ReturnType<typeof frontageLight>, facing = false) {
  if (!field) return { apron: float(0), visibility: float(1), light: vec3(0) }
  const offset = positionWorld.xz.sub(uniform(field.origin))
  const edge = positionWorld.xz.sub(cameraPosition.xz).length().smoothstep(73, 100).oneMinus()
  // Probe toward the surface normal on a pedestrian or a painted panel.
  // Faces turned away from the display see less of its radiance.
  const sample = facing ? offset.add(normalWorld.xz.mul(0.93)) : offset
  const raw = texture(field.map, sample.div(frontageSpan).add(0.5)).rgb
  const energy = raw.rg
    .sub(8 / 255)
    .max(0)
    .mul(edge)
  return {
    apron: raw.r.min(raw.g).smoothstep(0.007, 0.029).mul(edge),
    visibility: raw.b.mul(edge).mul(0.62).oneMinus(),
    light: vec3(1, 0.47, 0.174)
      .mul(energy.r)
      .add(vec3(0.515, 0.65, 0.79).mul(energy.g)),
  }
}
