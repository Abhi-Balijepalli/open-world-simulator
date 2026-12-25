import { worldTextures } from './worldTextures.ts'
import { roomFurniture } from './roomFurniture'
import { apertures, roomGLSL, planSize, windowPlan } from './windowRooms'
import { bayCounts, floorPitch } from './wallLayout'
import { skyUniforms } from './climate'
import * as T from 'three'
import { concreteTexture } from './streetTextures'
import { facadeAtlas } from './facadeAtlas'
import { random } from './world.ts'

function brickSurface() {
  function load(url: string) {
    const map = worldTextures.load(url)
    map.wrapS = map.wrapT = T.RepeatWrapping
    map.anisotropy = 8
    return map
  }
  const color = load(
    new URL('../assets/architecture/red_brick_03_diff_1k.jpg', import.meta.url).href,
  )
  color.colorSpace = T.SRGBColorSpace
  const normal = load(
    new URL('../assets/architecture/red_brick_03_nor_gl_1k.jpg', import.meta.url).href,
  )
  const finish = load(
    new URL('../assets/architecture/red_brick_03_arm_1k.jpg', import.meta.url).href,
  )
  return { color, normal, finish }
}

// Both the procedural painters and the building UVs work in meters.
// Cache these materials at the batch level, so the cost is per style.
function tile(width: number) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = width === 16 ? 1536 : 768
  const c = canvas.getContext('2d')!
  const glazing = document.createElement('canvas')
  glazing.width = glazing.height = width === 16 ? 1024 : 1
  const mask = glazing.getContext('2d')!
  mask.scale(glazing.width / width, glazing.height / width)
  mask.fillStyle = '#0f0'
  mask.fillRect(0, 0, width, width)
  const scale = canvas.width / width
  c.scale(scale, scale)
  function fill(color: string | CanvasGradient, x: number, y: number, w: number, h: number) {
    c.fillStyle = color
    c.fillRect(x, y, w, h)
  }
  function finish(style = -1) {
    const map = new T.CanvasTexture(canvas)
    map.colorSpace = T.SRGBColorSpace
    map.wrapS = map.wrapT = T.RepeatWrapping
    map.repeat.set(1 / width, 1 / width)
    map.anisotropy = 4
    const mat = new T.MeshStandardMaterial({ map, roughness: 0.82, metalness: 0.03 })
    if (style < 0) return mat
    const glass = new T.CanvasTexture(glazing)
    glass.wrapS = glass.wrapT = T.RepeatWrapping
    glass.anisotropy = 4
    const brick = style === 3 ? brickSurface() : undefined
    const mineral = brick?.color ?? concreteTexture()
    if (brick) {
      mat.normalMap = brick.normal
      mat.normalScale.setScalar(0.74)
    }
    mat.userData.facade = { style, width, glass, mineral, brick }
    // A shared mask keeps tint, specularity and the recessed rooms on
    // the glass, leaving concrete and brick reveals diffuse.
    mat.customProgramCacheKey = () => String(style)
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, {
        glassMask: { value: glass },
        roomMap: { value: windowPlan() },
        furnitureMap: { value: roomFurniture() },
        mineralMap: { value: mineral },
        ...(brick ? { brickFinish: { value: brick.finish } } : {}),
        nightLight: skyUniforms.darkness,
        detailTier: skyUniforms.highDetail,
      })
      shader.vertexShader =
        'flat out vec2 roomLot;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          roomLot=floor(vec2(.178,.513)*dot(position.xz,normal.xz)+123.7*color.rg/max(color.b,.01));`,
        )
      shader.fragmentShader =
        `
        uniform sampler2D glassMask, mineralMap, roomMap, furnitureMap;
        ${brick ? 'uniform sampler2D brickFinish;' : ''}
        uniform float nightLight,detailTier;
        flat in vec2 roomLot;
        ${roomGLSL}
      ` +
        shader.fragmentShader
          .replace(
            '#include <map_fragment>',
            `vec2 wallUV=vec2(vMapUv.x,max(.002,vMapUv.y));
            diffuseColor*=texture2D(map,wallUV);`,
          )
          .replace(
            '#include <roughnessmap_fragment>',
            `
        #include <roughnessmap_fragment>
        vec2 coverage=texture2D(glassMask,wallUV).rg;
        float glazing=coverage.r;
        float wall=coverage.g;
        vec2 metres=vMapUv*${width}.;
        ${
          brick
            ? `
          vec2 finish=texture2D(brickFinish,metres).rg;
          vec3 cladding=texture2D(mineralMap,metres).rgb * (1.04 + .52*finish.r);
          diffuseColor.rgb*=mix(vec3(1.),cladding,wall);
          roughnessFactor=mix(.69,finish.g,wall);
        `
            : `
          vec3 grain=texture2D(mineralMap,metres*.38).rgb;
          diffuseColor.rgb*=mix(vec3(1.),min(vec3(1.26),.68+grain*1.34),wall);
          roughnessFactor=mix(.58,.86,wall);
        `
        }
        vec2 span=vec2(${(width / bayCounts[style]).toFixed(5)},${floorPitch(style).toFixed(1)});
        vec2 roomUV=(floor(metres/span)+roomLot+.5)/${planSize}.;
        vec4 state=texture2D(roomMap,roomUV);
        vec3 viewRay=(vec4(-vViewPosition,0.)*viewMatrix).xyz;
        vec3 roomFace=inverseTransformDirection(normalize(vNormal),viewMatrix);
        vec4 room=windowRoom(metres,span,vec4(${apertures[style].join(',')}),state,glazing,viewRay,roomFace,detailTier,furnitureMap);
        vec3 windowTint=mix(vec3(1.,.535,.215),vec3(.61,.806,1.),room.z);
        totalEmissiveRadiance+=windowTint*room.y*glazing*nightLight;
        diffuseColor.rgb*=mix(1.,room.x,glazing);
        if(detailTier>.5) roughnessFactor=mix(roughnessFactor,.139+.225*room.w,glazing);
      `,
          )
          .replace(
            '#include <normal_fragment_maps>',
            '#include <normal_fragment_maps>\nnormal=normalize(mix(nonPerturbedNormal,normal,wall));',
          )
          .replace(
            '#include <metalnessmap_fragment>',
            `
        #include <metalnessmap_fragment>
        metalnessFactor=mix(.01,${style === 0 ? '.65' : '.38'},glazing);
        glazing*=1.-room.w*.52;
      `,
          )
    }
    return mat
  }
  return { fill, c, finish, mask }
}

// One mask holds the glazing (red) and exposed wall (green). Black is
// joinery. Keeping the two masks independent avoids glowing frames and
// projecting mortar relief onto a metal lintel.
export function facade(style: number): T.MeshStandardMaterial {
  const { c, finish, mask } = tile(16)
  facadeAtlas(style, c, mask)
  return finish(style)
}

export function roofMaterial(): T.MeshStandardMaterial {
  const { fill, finish } = tile(24)
  const rand = random(814)
  fill('#898b8a', 0, 0, 24, 24)
  for (let i = 0; i < 16; i++) {
    fill(i % 3 ? '#ffffff03' : '#00000003', i * 1.5, 0, 1.5, 24)
    fill('#3f403c4c', i * 1.5, 0, 0.038, 24)
    fill('#e6ded469', i * 1.5 + 0.038, 0, 0.037, 24)
    fill('#34353555', i * 1.5, rand() * 20, 1.5, 0.044)
  }
  for (let i = 0; i < 4500; i++)
    fill(rand() < 0.5 ? '#ffffff10' : '#0000000f', rand() * 24, rand() * 24, 0.085, 0.08)
  // Relief comes from the roof geometry. Avoid repeating a ventilation plant
  // and shadow pattern across the entire roof.
  for (let j = 0; j < 48; j++) {
    const x = rand() * 24,
      y = rand() * 24
    fill('#171b1910', x, y, rand() * 2, rand() * 0.5)
  }
  return finish()
}
