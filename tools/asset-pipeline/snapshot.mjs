// Runs under Vite, so the exact rig and Three version used for flight are captured.
import { PerspectiveCamera, SRGBColorSpace, Color } from 'three'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import { armor } from '../../src/armor.ts'

export async function snapshot() {
  const rig = armor(new PerspectiveCamera()).model
  rig.traverse((o) => {
    if (o.userData.fx) o.visible = false
    // The flight material's emitter lookup stores linear intensity. glTF
    // interprets emissiveTexture as sRGB. Convert each shared palette once.
    const leds = o.material?.emissiveMap
    if (leds?.isDataTexture && leds.colorSpace !== SRGBColorSpace) {
      const pixels = leds.image.data
      for (let i = 0; i < pixels.length; i += 4) {
        const c = new Color(
          pixels[i] / 255,
          pixels[i + 1] / 255,
          pixels[i + 2] / 255,
        ).convertLinearToSRGB()
        pixels.set(
          [c.r, c.g, c.b].map((v) => Math.round(v * 255)),
          i,
        )
      }
      leds.colorSpace = SRGBColorSpace
    }
  })
  rig.updateMatrixWorld()
  const glb = await new GLTFExporter().parseAsync(rig, {
    binary: true,
    onlyVisible: true,
    trs: true,
  })
  const reader = new FileReader()
  return new Promise((resolve, reject) => {
    reader.onload = () => resolve(reader.result.split(',')[1])
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(new Blob([glb]))
  })
}
