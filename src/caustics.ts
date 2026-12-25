import * as T from 'three'

// Concentration of nearly parallel rays refracted through a moving wave field.
// Redistribute each sample's energy bilinearly across the four nearest texels.
// Convergence produces the moving, bright folds on the sand, fish and pilot.
export function caustics(group: T.Group) {
  const n = 256,
    span = 32,
    mask = n - 1
  const flux = new Float32Array(n * n)
  const pixels = new Uint8ClampedArray(n * n * 4)
  const map = new T.DataTexture(new Uint8Array(pixels.buffer), n, n)
  map.minFilter = map.magFilter = T.LinearFilter
  const projector = new T.SpotLight(0x9efbf5, 1, 0, Math.atan(span / 2000), 0.5, 0)
  projector.name = 'Wave caustics'
  projector.shadow.camera.far = 1200
  projector.shadow.camera.up.set(0, 0, -1)
  projector.map = map
  group.add(projector, projector.target)
  // Integer frequencies keep this patch periodic. Each wave carries two
  // horizontal slopes and a phase velocity in radians per second.
  const waves = [
    [6, 4, 2.96, 0.91],
    [3, -8, 2.18, -1.21],
    [-10, 3, 1.68, 1.14],
    [8, 11, 1.27, 1.37],
    [15, -9, 0.93, -1.68],
    [1, 18, 0.69, 1.73],
    [20, 3, 0.5, 1.89],
    [-12, -21, 0.42, 2.12],
    [24, -15, 0.31, -2.31],
  ].map(([x, y, scale, speed]) => ({
    x,
    y,
    speed,
    ax: (x * scale) / Math.hypot(x, y),
    ay: (y * scale) / Math.hypot(x, y),
    phase: new Float32Array(n),
  }))
  let last = -Infinity
  function regenerate(t: number, x0: number, z0: number) {
    for (const wave of waves) {
      for (let i = 0; i < n; i++) wave.phase[i] = Math.sin((i * Math.PI * 2) / n + wave.speed * t)
    }
    flux.fill(0)
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        let x = i,
          y = j
        for (let w = 0; w < waves.length; w++) {
          const a = waves[w],
            s = a.phase[(a.x * i + a.y * j) & mask]
          x += s * a.ax
          y += s * a.ay
        }
        const left = Math.floor(x),
          top = Math.floor(y)
        const u = x - left,
          v = y - top
        const a = left & mask,
          b = (left + 1) & mask,
          c = (top & mask) * n,
          d = ((top + 1) & mask) * n
        flux[c + a] += (1 - u) * (1 - v)
        flux[c + b] += u * (1 - v)
        flux[d + a] += (1 - u) * v
        flux[d + b] += u * v
      }
    // Lock texture phase to the world when moving the projector.
    for (let j = 0, k = 0; j < n; j++)
      for (let i = 0; i < n; i++, k += 4) {
        const value = flux[((j - z0) & mask) * n + ((i + x0) & mask)]
        pixels[k] = pixels[k + 1] = pixels[k + 2] = Math.max(0, value - 0.35) * 56
        pixels[k + 3] = 255
      }
    map.needsUpdate = true
  }
  return (t: number, eye: T.Vector3, light: number, quality: number) => {
    const intensity = quality === 0 ? 0 : light * 5.4
    projector.intensity = intensity
    if (t - last < (quality < 2 ? 1 / 12 : 1 / 24) || (intensity < 0.035 && last > -Infinity))
      return
    last = t
    const x = Math.round(eye.x / 4) * 4,
      z = Math.round(eye.z / 4) * 4
    projector.position.set(x, 1000, z)
    projector.target.position.set(x, 0, z)
    regenerate(t, (x * n) / span, (z * n) / span)
  }
}
