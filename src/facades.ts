import { bayCounts, floorPitch } from './wallLayout'
import { skyUniforms } from './climate'
import * as T from 'three'
import { concreteTexture } from './streetTextures'
import { random } from './world.ts'

function brickSurface() {
  function load(url: string) {
    const map = new T.TextureLoader().load(url)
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
function tile(width: number, seed: number) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = width === 16 ? 1536 : 768
  const c = canvas.getContext('2d')!
  const glazing = document.createElement('canvas')
  glazing.width = glazing.height = width === 16 ? 1024 : 1
  const mask = glazing.getContext('2d')!
  mask.scale(glazing.width / width, glazing.height / width)
  mask.fillStyle = '#0f0'
  mask.fillRect(0, 0, width, width)
  const rand = random(seed)
  const scale = canvas.width / width
  c.scale(scale, scale)
  function fill(color: string | CanvasGradient, x: number, y: number, w: number, h: number) {
    c.fillStyle = color
    c.fillRect(x, y, w, h)
  }
  function ramp(y: number, h: number, ...colors: string[]) {
    const gradient = c.createLinearGradient(0, y, 0, y + h)
    colors.forEach((v, i) => gradient.addColorStop(i / (colors.length - 1), v))
    return gradient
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
        mineralMap: { value: mineral },
        ...(brick ? { brickFinish: { value: brick.finish } } : {}),
        nightLight: skyUniforms.darkness,
        detailTier: skyUniforms.highDetail,
      })
      shader.vertexShader =
        'flat out vec3 lotTone;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nlotTone=color;',
        )
      shader.fragmentShader =
        `
        uniform sampler2D glassMask, mineralMap;
        ${brick ? 'uniform sampler2D brickFinish;' : ''}
        uniform float nightLight,detailTier;
        flat in vec3 lotTone;
        float roomRandom(vec2 p){
          vec3 v=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
          v += dot(v,v.yzx+33.33);
          return fract((v.x+v.y)*v.z);
        }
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
        vec2 cell=floor(vMapUv*vec2(${bayCounts[style]}.0,${width / floorPitch(style)}.0));
        vec2 paneUV=fract(vMapUv*vec2(${bayCounts[style]}.0,${width / floorPitch(style)}.0));
        // Several adjacent panes often share an office or apartment. Group
        // their illumination while retaining individual blinds and curtains.
        vec2 lot=floor(lotTone.rg*86.);
        float group=roomRandom(floor(cell*vec2(.4,1.))+lot);
        float occ=roomRandom(cell+lot);
        float bright=roomRandom(cell+floor(lotTone.gb*43.));
        float floorLight=roomRandom(vec2(cell.y,lot.x+lot.y));
        float aa=smoothstep(34.,200.,length(vViewPosition));
        float farView=smoothstep(280.,1850.,length(vViewPosition));
        float shop=step(-.1,cell.y)*(1.-step(.5,cell.y));
        float activeRoom=smoothstep(.662,.731,group*.53+occ*.32+floorLight*.15+shop*.223);
        float lit=glazing*nightLight*mix(activeRoom,.018+.037*floorLight,farView*.46);
        float blind=smoothstep(.16,.22,paneUV.y+bright*.53);
        vec3 windowTint=mix(vec3(1.,.585,.264),vec3(.69,.82,1.),smoothstep(.71,.92,roomRandom(lot+floor(cell*vec2(.4,1.))+123.4)));
        float interior=.55;
        if(aa<1. && detailTier>.5 && glazing>.015){
          // Trace from the aperture into a box in the local frame of each
          // wall. The room remains continuous as the observer moves past it.
          vec3 direction=(vec4(-normalize(vViewPosition),0.)*viewMatrix).xyz;
          vec3 face=inverseTransformDirection(normalize(vNormal),viewMatrix);
          vec3 along=vec3(face.z,0.,-face.x);
          vec3 ray=vec3(dot(direction,along),direction.y,max(.04,-dot(direction,face)));
          ray/=vec3(${(width / bayCounts[style]).toFixed(5)},${floorPitch(style).toFixed(1)},3.6+bright*2.);
          vec3 room=vec3(paneUV,0.);
          vec3 travel=(step(vec3(0.),ray)-room)/(ray+vec3(.000001));
          float depth=min(travel.x,min(travel.y,travel.z));
          vec3 hit=clamp(room+ray*depth,0.,1.);
          float ceiling=step(.999,hit.y);
          float floorPanel=1.-step(.001,hit.y);
          float back=step(.999,hit.z);
          float surface=mix(.61,1.,back)*(.50+.50*hit.y);
          float soffit=(1.-smoothstep(.073,.095,abs(hit.x-.5)))*step(.19,hit.z)*step(hit.z,.83);
          surface=mix(surface,.32+soffit*1.73,ceiling);
          surface=mix(surface,.077,floorPanel);
          // Recessed mullions, furniture silhouettes, rolled shades and thin blinds.
          float shade=step(.48,bright)*smoothstep(1.08-bright*.54,1.1-bright*.54,paneUV.y);
          float frame=smoothstep(.015,.095,min(paneUV.x,1.-paneUV.x));
          float desk=step(hit.y,.315)*step(.26,hit.x)*step(hit.x,.8)*step(.24,hit.z);
          float folds=.69+.12*cos(paneUV.y*93.);
          float shelf=step(.51,hit.y)*step(hit.y,.58)*step(.09,hit.z);
          float shelving=step(hit.y,.59)*step(.1,hit.z)*step(.5,bright);
          float divider=step(.043,fract(hit.x*3.+.2))*step(.07,fract(hit.z*5.+.3));
          surface*=1.-shop*(shelf*.79+shelving*.15+.17*(1.-divider));
          surface=mix(surface*(1.-desk*.8)*frame,folds,shade);
          interior=mix(surface,.55,aa);
          diffuseColor.rgb*=mix(1.,.24+surface*.68,glazing*(1.-aa));
        }
        float emitter=(.71+bright*.76+shop*.31)*interior*mix(.59,1.,blind);
        totalEmissiveRadiance+=windowTint*emitter*lit;
        diffuseColor.rgb*=mix(1.,.80+.3*bright,glazing);
        if(detailTier>.5){
          roughnessFactor=mix(roughnessFactor,.115+.063*bright+.12*aa,glazing);
        }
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
      `,
          )
    }
    return mat
  }
  return { fill, ramp, c, rand, finish, mask }
}

// One mask holds the glazing (red) and exposed wall (green). Black is
// joinery. Keeping the two masks independent avoids glowing frames and
// projecting mortar relief onto a metal lintel.
export function facade(style: number): T.MeshStandardMaterial {
  const { fill, ramp, rand, finish, mask } = tile(16, 913 + style * 41)
  const glass = style === 0,
    housing = style === 1,
    office = style === 2
  const floors = 16 / floorPitch(style),
    bays = bayCounts[style]
  const floor = 16 / floors,
    span = 16 / bays
  const block = (x: number, y: number, w: number, h: number) => {
    mask.fillStyle = '#000'
    mask.fillRect(x, y, w, h)
  }
  function metal(x: number, y: number, w: number, h: number, light = false) {
    block(x, y, w, h)
    fill(light ? '#a9a69f' : '#242a2e', x, y, w, h)
    fill(light ? '#efe9de' : '#899091', x, y, w > h ? w : 0.016, w > h ? 0.017 : h)
    fill(
      '#0b0e1470',
      x + (w > h ? 0 : w - 0.017),
      y + (w > h ? h - 0.016 : 0),
      w > h ? w : 0.017,
      w > h ? 0.016 : h,
    )
  }
  function opening(x: number, y: number, w: number, h: number) {
    const reveal = glass ? 0.04 : office ? 0.082 : 0.124
    const border = glass ? 0.027 : 0.056
    block(x - reveal, y - reveal, w + 2 * reveal, h + 2 * reveal)
    fill('#232429', x - reveal, y - reveal, w + 2 * reveal, h + 2 * reveal)
    fill('#736f66', x - reveal, y - reveal, w + 2 * reveal, 0.019)
    fill('#12161a', x - reveal, y - reveal + 0.024, w + 2 * reveal, reveal)
    fill('#77726a', x - reveal, y, reveal * 0.43, h)
    fill('#c6bfb4', x - reveal, y + 0.013, 0.014, h)
    fill(
      ramp(y + h, reveal, '#272a2b', '#90877a', '#4b4843'),
      x - reveal,
      y + h,
      w + 2 * reveal,
      reveal,
    )
    mask.fillStyle = '#f00'
    mask.fillRect(x + border * 0.4, y + border * 0.4, w - border * 0.8, h - border * 0.8)
    fill(
      ramp(
        y,
        h,
        ...(glass ? ['#27393f', '#374953', '#263438'] : ['#292c2c', '#455056', '#212730']),
      ),
      x,
      y,
      w,
      h,
    )
    fill(ramp(y, 0.22, '#0209149e', '#02091800'), x, y, w, 0.22)
    if (rand() < 0.23) {
      const extent = 0.12 + h * rand() * 0.62
      fill('#b2aba091', x, y, w, extent)
      for (let q = 0.02; q < extent; q += 0.055) fill('#28262344', x, y + q, w, 0.013)
      metal(x, y + extent, w, 0.024, true)
    }
    if (housing || style === 3) {
      const side = rand() > 0.5 ? x : x + w - 0.19
      for (let i = 0; i < 7; i++)
        fill(i % 2 ? '#ddd5bb3c' : '#dedfd264', side + i * 0.025, y, 0.024, h)
    }
    // A fixed shadow in the recess, with a thin sky-catching sill.
    fill('#11182065', x + w - 0.042, y, 0.042, h)
    fill('#f4f8ff50', x - 0.023, y, 0.018, h)
    fill('#11213228', x, y + h - 0.05, w, 0.05)
  }
  function sill(x: number, y: number, w: number, h: number) {
    fill(ramp(y + h, 0.27, '#181004bb', '#08101a00'), x, y + h, w, 0.27)
    block(x, y, w, h)
    fill(ramp(y, h, '#e2dcd0', '#b6aa98', '#817861'), x, y, w, h)
    fill('#fff8e4bf', x, y, w, 0.02)
    for (let k = 0; k < 4; k++) {
      const tail = 0.12 + 0.47 * rand()
      fill(
        ramp(y + h, tail, '#1a120c35', '#1a120c00'),
        x + rand() * w,
        y + h,
        0.02 + rand() * 0.087,
        tail,
      )
    }
  }
  fill(glass ? '#404e57' : office ? '#ccc8be' : housing ? '#d4cfc5' : '#fff', 0, 0, 16, 16)
  for (let row = 0; row < floors; row++) {
    const y = row * floor
    if (housing) {
      for (let k = 0; k < 17; k++) {
        const top = y + (k * floor) / 17
        fill(ramp(top, floor / 17, '#0a0b0c43', '#10070500', '#fffdf628'), 0, top, 16, floor / 17)
        fill('#201f1d64', 0, top, 16, 0.012)
      }
    }
    if (glass || office) {
      if (glass) block(0, y, 16, floor)
      fill(ramp(y, 0.44, '#181b227c', '#14181900'), 0, y, 16, 0.44)
      metal(0, y + 0.39, 16, 0.055, true)
      metal(0, y + 3.18, 16, 0.071)
      fill(ramp(y + 3.25, 0.4, '#0f172075', '#0c112100'), 0, y + 3.25, 16, 0.4)
      if (office) fill('#20201b64', 0, y + 3.76, 16, 0.024)
    }
    for (let i = 0; i < bays; i++) {
      const x = span * i
      if (glass || office) {
        const inset = glass ? 0.06 : i % 2 ? 0.113 : 0.21
        opening(x + inset, y + 0.56, span - inset * 2, 2.51)
        metal(x, y, glass ? 0.055 : 0.059, floor, office)
        if (glass) {
          metal(x + inset, y + 2.65, span - 2 * inset, 0.039)
          fill('#d1deff22', x + 0.06, y + 3.35, span - 0.09, 0.45)
        } else {
          fill('#4b49484a', x + 0.066, y, 0.025, floor)
          fill('#ffffff62', x + 0.102, y, 0.018, floor)
          fill('#02071837', x + inset - 0.085, y + 0.476, span - inset * 2 + 0.17, 0.091)
          metal(x + inset, y + 1.09, span - 2 * inset, 0.056)
        }
      } else if (housing) {
        metal(x, y, 0.058, floor, true)
        opening(x + 0.57, y + 0.51, 2.86, 1.91)
        metal(x + 1.51, y + 0.51, 0.069, 1.91)
        metal(x + 2.43, y + 0.51, 0.069, 1.91)
        metal(x + 0.57, y + 1.85, 0.94, 0.049)
        sill(x + 0.38, y + 2.544, 3.24, 0.083)
      } else {
        const w = span - 1
        sill(x + 0.295, y + 0.46, w + 0.41, 0.16)
        opening(x + 0.5, y + 0.805, w, 2.1)
        metal(x + span * 0.5 - 0.039, y + 0.805, 0.078, 2.1)
        metal(x + 0.5, y + 1.475, w, 0.064)
        metal(x + 0.5, y + 1.93, w, 0.046)
        sill(x + 0.3, y + 3.03, w + 0.4, 0.14)
      }
    }
    if (office || glass) fill('#f6f0e476', 0, y + floor - 0.025, 16, 0.025)
  }
  return finish(style)
}

export function roofMaterial(): T.MeshStandardMaterial {
  const { fill, rand, finish } = tile(24, 814)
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
