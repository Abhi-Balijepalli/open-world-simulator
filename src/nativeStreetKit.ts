import { lampEnergy, lampResponse } from './nativeLamp'
import type { frontageLight } from './frontageLight'
import { pavementBounce } from './nativeFrontageLight'
import { DataTexture, type InstancedMesh, type Texture } from 'three'
import { MeshStandardNodeMaterial, type NodeBuilder } from 'three/webgpu'
import {
  diffuseColor,
  equirectUV,
  float,
  mix,
  normalView,
  normalWorld,
  positionWorld,
  positionViewDirection,
  reflectVector,
  select,
  texture,
  uniform,
  uv,
  vec2,
  vec3,
  vertexColor,
} from 'three/tsl'
import { skyUniforms } from './climate'
import { lightState } from './urbanRoutes'

// The standard material multiplies every vertex by the instance tint. Only
// negative roughness tags identify dyed cloth on the Needle terrace visitors.
class StreetMaterial extends MeshStandardNodeMaterial {
  override setupDiffuseColor(builder: NodeBuilder) {
    super.setupDiffuseColor(builder)
    if ((builder.object as InstancedMesh).instanceColor)
      diffuseColor.rgb.assign(select(uv().x.lessThan(0), diffuseColor.rgb, vertexColor().rgb))
  }
  pools?: Texture
  fronts?: ReturnType<typeof frontageLight>

  // Finish the glass and local bounce before Three applies atmospheric
  // attenuation. Tinting a fogged output leaves windows visible in cloud.
  override setupLighting(builder: NodeBuilder) {
    const outgoing = vec3(super.setupLighting(builder))
    const pools = this.pools
    const mode = uv().y,
      chrome = mode.lessThan(-2.5),
      glass = mode.lessThan(-1.5)
    // Branch only on the tint coefficient. Putting the lighting result
    // inside select() makes Three r180 emit a second BRDF with uninitialized
    // shadow and indirect-light values on the opaque branch.
    const tint = select(glass.and(chrome.not()), 1, 0)
    let shaded = outgoing
      .mul(mix(vec3(1), vec3(0.57, 0.632, 0.72), tint))
      .add(vec3(0.006, 0.009, 0.013).mul(tint))
    if (pools) {
      const warmth = lampEnergy(pools)
      const gloss = uv().x.abs().oneMinus()
      const direct = lampResponse(pools, gloss)
      const downlight = normalWorld.y.max(0).mul(0.68).add(0.32)
      const bounce = vec3(0.066, 0.077, 0.102).mul(normalWorld.y.mul(-0.27).add(0.61))
      const lampColor = vec3(1, 0.626, 0.337)
      const illumination = lampColor
        .mul(warmth.mul(downlight).mul(0.56).add(direct.x.mul(0.99)))
        .add(bounce)
      const displays = pavementBounce(this.fronts, true).light
      const cloth = diffuseColor.rgb.mul(1.43).add(0.019)
      const scatter = diffuseColor.rgb.mul(illumination).add(cloth.mul(displays))
      const paint = displays.mul(0.116).add(lampColor.mul(direct.x).mul(diffuseColor.rgb).mul(0.48))
      const glint = lampColor.mul(direct.y).mul(gloss).mul(gloss)
      shaded = shaded.add(
        select(
          mode.abs().lessThan(0.5),
          scatter.add(glint.mul(0.32)),
          select(mode.lessThan(-0.5), paint.add(glint.mul(2.2)), vec3(0)),
        ),
      )
    }

    return shaded
  }
}

const lens = { green: 5, amber: 4, red: 3 }

// One graph serves every static fixture, pedestrian and vehicle instance.
// StreetKit packs roughness and the finish channel in the existing UV pair.
export function nativeStreetKit(
  time: { value: number },
  pools?: Texture,
  fronts?: ReturnType<typeof frontageLight>,
) {
  const material = new StreetMaterial({ vertexColors: true })
  material.userData.streetKit = time
  const rough = uv().x.abs(),
    mode = uv().y
  const chrome = mode.lessThan(-2.5),
    glass = mode.lessThan(-1.5),
    lacquer = mode.lessThan(-0.5)
  material.roughnessNode = rough
  material.metalnessNode = select(
    chrome,
    0.88,
    select(glass, 0.37, select(lacquer, 0.54, select(rough.lessThan(0.32), 0.58, 0.12))),
  )

  // Follow the same simulation clock as vehicle braking, including pauses.
  const signal = (phase: number) =>
    uniform(0).onRenderUpdate(() => lens[lightState(time.value, phase)] + phase * 3)
  const lit = mode
    .sub(select(mode.greaterThan(5.5), signal(1), signal(0)))
    .abs()
    .lessThan(0.2)
  const inactive = mode.greaterThan(2.5).and(lit.not())
  material.colorNode = vec3(select(inactive, 0.028, 1))

  const night = uniform(0.57).onRenderUpdate(() => skyUniforms.darkness.value)
  const lamp = select(mode.lessThan(1.5), night.mul(3.5).add(0.5), night.mul(2).add(0.35))
  const brightness = select(
    mode.greaterThan(2.5),
    select(lit, 4, 0),
    select(mode.greaterThan(0.5), lamp, 0),
  )
  const fallback = new DataTexture(new Uint8Array([122, 122, 153, 255]), 1, 1)
  fallback.needsUpdate = true
  const solar = uniform(skyUniforms.solar.value)
  const panorama = equirectUV(reflectVector)
  const yaw = solar.z.atan(solar.x).mul(1 / (2 * Math.PI))
  const sample = vec2(panorama.x.add(0.109375).sub(yaw).fract(), panorama.y)
  const sky = texture(fallback, sample)
    .level(float(0))
    .onRenderUpdate(() => skyUniforms.skyMap.value ?? fallback)
  // The physical lighting graph also reads the view direction and normals.
  // Evaluate them unconditionally so every finish has valid lighting inputs.
  const fresnel = positionViewDirection.dot(normalView).abs().oneMinus().max(0).pow(3)
  const horizon = reflectVector.y.smoothstep(-0.08, 0.12)
  const reflection = mix(vec3(0.043, 0.038, 0.044), sky.rgb.min(4), horizon)
  const strength = select(chrome, 0.133, select(glass, 0.041, 0.019))
  const reflected = reflection.mul(select(lacquer, fresnel.mul(0.086).add(strength), 0))
  material.emissiveNode = vertexColor().rgb.mul(brightness).add(reflected)
  material.pools = pools
  material.fronts = fronts
  return material
}
