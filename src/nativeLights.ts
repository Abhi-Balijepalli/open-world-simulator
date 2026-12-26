import { lampPower } from './nativeLamp'
import * as T from 'three'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import { skyUniforms } from './climate'
import {
  attribute,
  cameraProjectionMatrix,
  cameraPosition,
  cameraNear,
  cameraFar,
  viewZToLogarithmicDepth,
  modelViewMatrix,
  positionGeometry,
  varying,
  vec2,
  vec3,
  vec4,
  viewportSize,
  uniform,
  uv,
  mix,
} from 'three/tsl'

// WebGPU point primitives cover just one pixel. Expand each lamp into a
// camera-facing quad. Share the arrays written by the vehicle update so
// colour, direction and intensity follow the same lens and road footprint.
function halos(scene: T.Scene, source: T.Points) {
  const plane = new T.PlaneGeometry()
  const g = new T.InstancedBufferGeometry()
  g.setIndex(plane.index)
  g.setAttribute('position', plane.attributes.position)
  g.setAttribute('uv', plane.attributes.uv)
  const { position, lens } = source.geometry.attributes
  const center = new T.InstancedBufferAttribute(position.array, 3)
  const data = lens ? new T.InstancedBufferAttribute(lens.array, 2) : null
  g.setAttribute('lampCenter', center)
  if (data) {
    g.setAttribute('lampLens', data)
    center.setUsage(T.DynamicDrawUsage)
    data.setUsage(T.DynamicDrawUsage)
  }
  const m = new MeshBasicNodeMaterial({
    depthWrite: false,
    transparent: true,
    blending: T.AdditiveBlending,
    toneMapped: false,
    fog: false,
  })
  const emitter = attribute('lampCenter', 'vec3')
  const p = modelViewMatrix.mul(vec4(emitter, 1)).xyz
  const distance = p.length()
  const shifted = p.mul(
    distance
      .max(data ? 0.25 : 1)
      .reciprocal()
      .mul(data ? 0.085 : 0.35)
      .oneMinus(),
  )
  const clip = cameraProjectionMatrix.mul(vec4(shifted, 1))
  const px = viewportSize.y
    .mul(data ? 1.25 : 4.4)
    .div(shifted.z.negate().max(0.1))
    .clamp(data ? 3 : 5, data ? 102 : 162)
  const delta = positionGeometry.xy.mul(px).mul(2).div(viewportSize).mul(clip.w)
  m.vertexNode = clip.add(
    vec4(data ? delta : delta.mul(distance.smoothstep(495, 500).oneMinus()), 0, 0),
  )
  // A custom clip position leaves positionView at the origin of the quad.
  // Depth-test the actual lamp against cars, trees and opaque buildings.
  m.depthNode = viewZToLogarithmicDepth(varying(shifted.z), cameraNear, cameraFar)
  const radial = uv().sub(0.5).abs().mul(2)
  const r = radial.length()
  if (data) {
    const light = varying(attribute('lampLens', 'vec2'))
    const streak = radial.dot(vec2(-3, -26)).exp().mul(0.165)
    const scatter = r.mul(r).mul(-6).exp().mul(0.23).add(r.mul(r).mul(-48).exp().mul(0.62))
    m.fragmentNode = vec4(
      mix(vec3(1, 0.058, 0.016), vec3(0.84, 0.92, 1), light.y),
      streak.add(scatter).mul(light.x),
    )
  } else {
    const under = emitter.y.sub(cameraPosition.y).div(distance.max(1)).smoothstep(-0.028, 0.056)
    const falloff = varying(
      distance.smoothstep(0.85, 5).mul(distance.smoothstep(155, 500).oneMinus()).mul(under),
    )
    const mist = uniform(0).onRenderUpdate(() => skyUniforms.storm.value)
    const d2 = radial.dot(radial)
    const scatter = d2
      .mul(-4.8)
      .exp()
      .mul(mist.mul(0.24).add(0.089))
      .add(d2.mul(-18).exp().mul(0.29))
    const lens = d2
      .mul(-118)
      .exp()
      .mul(1.52)
      .add(radial.dot(vec2(-3.5, -46)).exp().mul(0.135))
    const color = mix(vec3(1, 0.878, 0.688), vec3(1, 0.638, 0.328), d2.smoothstep(0.003, 0.113))
    m.fragmentNode = vec4(color, scatter.add(lens).mul(falloff).mul(lampPower))
  }
  const mesh = new T.Mesh(g, m)
  mesh.name = source.name
  mesh.frustumCulled = false
  scene.remove(source)
  scene.add(mesh)
  g.instanceCount = position.count
  return () => {
    if (!data) return
    g.instanceCount = Math.min(position.count, source.geometry.drawRange.count)
    mesh.visible = source.visible && g.instanceCount > 0
    if (mesh.visible) center.needsUpdate = data.needsUpdate = true
  }
}

export function nativeLights(scene: T.Scene) {
  const update = scene.children
    .filter(
      (item): item is T.Points =>
        item instanceof T.Points &&
        (item.name === 'Running lights' || item.name === 'Streetlamp halos'),
    )
    .map((points) => halos(scene, points))
  return () => {
    for (const step of update) step()
  }
}
