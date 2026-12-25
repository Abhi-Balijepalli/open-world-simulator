import { skyUniforms } from './climate'
import * as T from 'three'
import { random } from './world.ts'

// Both the procedural painters and the building UVs work in meters.
// Cache these materials at the batch level, so the cost is per style.
function tile(width: number, seed: number) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 768
  const c = canvas.getContext('2d')!
  const glazing = document.createElement('canvas')
  glazing.width = glazing.height = 512
  const mask = glazing.getContext('2d')!
  mask.scale(512 / width, 512 / width)
  mask.fillStyle = 'black'
  mask.fillRect(0, 0, width, width)
  mask.fillStyle = 'white'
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
    mat.userData.facade = { style, width, glass }
    // A shared mask keeps tint, specularity and the recessed rooms on
    // the glass, leaving concrete and brick reveals diffuse.
    mat.customProgramCacheKey = () => String(style)
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, {
        glassMask: { value: glass },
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
        uniform sampler2D glassMask;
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
            '#include <roughnessmap_fragment>',
            `
        #include <roughnessmap_fragment>
        float glazing=texture2D(glassMask,vMapUv).r;
        vec2 cell=floor(vMapUv*vec2(${[10, 4, 8, 6][style]}.0,${style === 1 ? 5 : 4}.0));
        vec2 paneUV=fract(vMapUv*vec2(${[10, 4, 8, 6][style]}.0,${style === 1 ? 5 : 4}.0));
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
        float activeRoom=smoothstep(.715,.754,group*.53+occ*.32+floorLight*.15+shop*.181);
        float lit=glazing*nightLight*mix(activeRoom,.018+.037*floorLight,farView*.46);
        float blind=smoothstep(.16,.22,paneUV.y+bright*.53);
        vec3 windowTint=mix(vec3(1.,.63,.28),vec3(.59,.75,1.),smoothstep(.71,.92,roomRandom(lot+floor(cell*vec2(.4,1.))+123.4)));
        float interior=.55;
        if(aa<1. && detailTier>.5 && glazing>.015){
          // Trace from the aperture into a box in the local frame of each
          // wall. The room remains continuous as the observer moves past it.
          vec3 direction=(vec4(-normalize(vViewPosition),0.)*viewMatrix).xyz;
          vec3 face=inverseTransformDirection(normalize(vNormal),viewMatrix);
          vec3 along=vec3(face.z,0.,-face.x);
          vec3 ray=vec3(dot(direction,along),direction.y,max(.04,-dot(direction,face)));
          ray/=vec3(${[1.6, 4, 2, 2.67][style]},${style === 1 ? '3.2' : '4.0'},3.6+bright*2.);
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
        float emitter=(.54+bright*.66)*interior*mix(.59,1.,blind);
        totalEmissiveRadiance+=windowTint*emitter*lit;
        diffuseColor.rgb*=mix(1.,.80+.3*bright,glazing);
        if(detailTier>.5){
          roughnessFactor=mix(.89,.12+.09*bright+.15*aa,glazing);
        }
      `,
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

// 0 curtain wall, 1 apartments, 2 office, 3 brick masonry.
export function facade(style: number): T.MeshStandardMaterial {
  const { fill, ramp, rand, finish, mask } = tile(16, 913 + style * 41)
  const glass = style === 0,
    housing = style === 1,
    office = style === 2
  const floors = housing ? 5 : 4
  const bays = glass ? 10 : office ? 8 : housing ? 4 : 6
  const floor = 16 / floors,
    span = 16 / bays
  fill(glass ? '#435b66' : office ? '#bdb7ac' : housing ? '#d8cbb8' : '#be9681', 0, 0, 16, 16)
  if (style === 3) {
    const brick = ['#975647', '#a06450', '#995e49', '#894d41', '#aa6f5a']
    for (let row = 0; row < 192; row++) {
      for (let col = -1; col < 64; col++) {
        fill(
          brick[Math.floor(rand() * brick.length)],
          col * 0.25 + (row % 2) * 0.125,
          row / 12,
          0.237,
          0.072,
        )
      }
    }
  }
  function pane(x: number, y: number, w: number, h: number) {
    mask.fillRect(x + 0.027, y + 0.035, w - 0.054, h - 0.07)
    const warm = rand() < 0.022
    const tint = warm
      ? ['#866345', '#edbf85', '#a77e54']
      : glass
        ? ['#527685', '#638696', '#44657a', '#314050']
        : ['#354455', '#697d88', '#3a4a56', '#293642']
    fill('#222f37', x - 0.075, y - 0.075, w + 0.15, h + 0.15)
    fill(ramp(y, h, ...tint), x, y, w, h)
    // Reflected neighboring silhouettes, blinds, curtain folds and interior lights.
    const skyline = h * (0.51 + rand() * 0.25)
    fill('#1827344d', x, y + skyline, w, h - skyline)
    fill('#17253344', x + w * 0.65, y + skyline - h * 0.06, w * 0.34, h * 0.06)
    if (rand() < 0.35) {
      const shade = h * (0.14 + rand() * 0.76)
      fill(warm ? '#fdd99585' : '#ced1c174', x, y, w, shade)
      for (let i = 0.06; i < shade; i += 0.066) fill('#00000017', x, y + i, w, 0.022)
    }
    if (housing) {
      for (let i = 0; i < 3; i++) fill('#fff4d340', x + 0.06 * i, y, 0.043, h)
    }
    if (rand() < 0.18) fill('#ffe7bbcc', x + w * 0.19, y + h * 0.17, w * 0.51, 0.045)
    fill(rand() > 0.5 ? '#ffffff0f' : '#0000001f', x, y, w, h)
    fill('#070d1960', x, y, w, 0.08)
    fill('#ffffff66', x - 0.032, y, 0.027, h)
    fill('#101820a1', x + w - 0.052, y, 0.052, h)
    fill('#ffffff7a', x - 0.05, y + h + 0.065, w + 0.1, 0.035)
  }
  for (let row = 0; row < floors; row++) {
    const y = row * floor
    fill(ramp(y, 0.46, '#090e18a0', '#00000000'), 0, y, 16, 0.46)
    if (glass || office) {
      fill('#30434e', 0, y + 0.42, 16, 2.81)
      fill('#e1dad1', 0, y + 0.35, 16, 0.05)
      fill('#142638', 0, y + 3.24, 16, 0.073)
      for (let i = 0; i < bays; i++) {
        const x = span * i
        pane(x + 0.068, y + 0.56, span - 0.136, 2.49)
        fill(glass ? '#273e4c' : '#b8aea0', x, y, glass ? 0.08 : 0.16, floor)
        fill('#e2e6de', x, y, 0.031, floor)
        if (office && i % 2 === 0) {
          fill('#ded7ca', x, y, 0.31, floor)
          fill('#0e152040', x + 0.31, y, 0.09, floor)
        }
      }
    } else
      for (let i = 0; i < bays; i++) {
        const x = span * i
        if (housing) {
          fill(i % 2 ? '#c2b19a' : '#565856', x, y, span, floor)
          fill('#3f3936', x, y, 0.049, floor)
          pane(x + 0.55, y + 0.48, 1.42, 2.05)
          pane(x + 2.1, y + 0.48, 1.32, 2.05)
          if (i % 2 === 0) {
            fill('#090d1980', x + 0.1, y + 2.65, 3.8, 0.53)
            for (let j = 0; j < 20; j++) fill('#22272a', x + 0.2 + j * 0.185, y + 1.64, 0.04, 0.96)
            fill('#363737', x + 0.16, y + 1.59, 3.68, 0.08)
            fill('#ece3d2', x + 0.1, y + 2.57, 3.8, 0.18)
          }
        } else {
          const w = span - 1
          fill('#582f27', x + 0.4, y + 0.46, w + 0.25, 2.71)
          fill('#e4c9a3', x + 0.36, y + 0.43, w + 0.29, 0.22)
          pane(x + 0.52, y + 0.76, w, 2.15)
          fill('#36332f', x + 0.52, y + 1.5, w, 0.084)
          fill('#34322f', x + 0.5 + w * 0.5, y + 0.76, 0.078, 2.15)
          fill('#522f2c99', x + 0.36, y + 3.16, w + 0.3, 0.21)
          fill('#d2bba0', x + 0.35, y + 3.05, w + 0.3, 0.15)
        }
      }
    fill('#ffffff5c', 0, y + floor - 0.09, 16, 0.052)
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
