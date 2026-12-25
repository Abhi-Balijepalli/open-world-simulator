import * as T from 'three'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import {
  attribute,
  cameraProjectionMatrix,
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
  const p = modelViewMatrix.mul(vec4(attribute('lampCenter', 'vec3'), 1)).xyz
  const distance = p.length()
  const shifted = p.mul(
    distance
      .max(data ? 0.25 : 1)
      .reciprocal()
      .mul(data ? 0.085 : 0.46)
      .oneMinus(),
  )
  const clip = cameraProjectionMatrix.mul(vec4(shifted, 1))
  const px = viewportSize.y
    .mul(data ? 1.25 : 4.55)
    .div(shifted.z.negate().max(0.1))
    .clamp(data ? 3 : 4, data ? 102 : 144)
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
    const falloff = varying(distance.smoothstep(1, 7).mul(distance.smoothstep(135, 500).oneMinus()))
    const scatter = r.mul(r).mul(-5).exp().mul(0.185).add(r.mul(-20).exp().mul(2.75))
    m.fragmentNode = vec4(vec3(1, 0.69, 0.37), scatter.mul(falloff))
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
