import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { box, part } from './scenery'
import { random } from './world'

// Shared periodic noise. Mipmaps keep the waves stable at cruise altitude.
function field() {
  const rand = random(313)
  const tex = new T.DataTexture(
    Uint8Array.from({ length: 256 * 256 }, () => rand() * 256),
    256,
    256,
    T.RedFormat,
  )
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.magFilter = T.LinearFilter
  tex.generateMipmaps = tex.needsUpdate = true
  return tex
}
const noise = `
float n(vec2 p){return texture(field,(p+.5)/256.).r;}
float fbm(vec2 p){return n(p)*.5+n(p*2.2)*.25+n(p*4.1)*.15+n(p*9.)*.1;}
`
function surface(sky: boolean, tex: T.Texture) {
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    depthWrite: !sky,
    uniforms: { time: { value: 0 }, field: { value: tex }, ultra: { value: false } },
    vertexShader: `varying vec3 pos;
    void main(){pos=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);}`,
    fragmentShader: `varying vec3 pos;
    uniform float time;
    uniform bool ultra;
    uniform sampler2D field;
    ${noise}
    void main(){
      vec3 d=normalize(pos-cameraPosition);
      vec3 sun=normalize(vec3(-.62,.17,1.));
      float s=max(0.,dot(d,sun));
      vec3 haze=vec3(1.,.822,.704);
      vec3 c;
      ${
        sky
          ? `
      float h=max(0.,d.y);
      float alt=clamp(cameraPosition.y/18000.,0.,1.);
      c=mix(haze,vec3(.22,.51,.76),1.-exp(-h*5.6));
      c=mix(c,vec3(.018,.08,.19),min(1.,smoothstep(.28,1.,h)*.62+.55*alt));
      if(d.y<0.) c=mix(c,vec3(.22,.37,.46),smoothstep(0.,.18,-d.y));
      float z=1.-cameraPosition.y/3500.;
      vec2 uv=d.xz*(z/max(.025,h))*vec2(1.85,3.)+cameraPosition.xz*.0005+vec2(.015,-.009)*time;
      uv+=fbm(uv*.9)*1.8;
      float density=fbm(uv);
      float cloud=smoothstep(.455,.73,density)*smoothstep(.005,.14,h)*smoothstep(0.,.28,z);
      vec3 light=mix(vec3(.98,.914,.88),vec3(.56,.63,.73),smoothstep(.53,.88,density));
      if(ultra){
        cloud*=.84+.32*n(uv*19.);
        light+=vec3(.26,.20,.15)*clamp((density-fbm(uv+sun.xz*.45))*4.,-.7,1.);
        c=mix(c,vec3(.91,.94,.98),smoothstep(.50,.82,fbm(uv*vec2(.5,3.)))*.2);
      }
      c=mix(c,light,cloud);
      c+=vec3(.29,.14,.054)*pow(s,14.)+vec3(.41,.31,.19)*pow(s,280.);
      c=mix(c,vec3(1.,1.,.94),smoothstep(.99987,.99991,s));
      `
          : `
      vec2 uv=pos.xz*vec2(.043,.18);
      float waves=fbm(uv+vec2(-.16,.38)*time);
      float crosswave=n(uv.yx*vec2(.32,3.)-time*.42);
      if(ultra) waves+=.22*(fbm(uv*4.+vec2(.4,-.65)*time)-.5);
      vec3 normal=normalize(vec3((crosswave-.5)*.13,1.,(waves-.5)*.39));
      vec3 reflection=reflect(d,normal);
      float fresnel=pow(1.-abs(dot(d,normal)),4.);
      float glint=pow(max(0.,dot(reflection,sun)),450.);
      c=mix(vec3(.035,.218,.26),vec3(.39,.63,.76),waves*.68+fresnel*.54);
      c+=vec3(.93,.71,.51)*(glint*1.45+.42*pow(max(0.,dot(reflection,sun)),26.));
      c=mix(c,haze,smoothstep(900.,11500.,distance(cameraPosition,pos))*.78);
      // Nearest ferry lane and distance astern, in meters.
      float i=clamp(floor((-pos.x-1250.)/190.+.5),0.,6.);
      float x=abs(pos.x+1250.+i*190.);
      float z=mod(time*8.+i*648.,4500.)-1200.-pos.z;
      float foam=(1.-smoothstep(1.,7.,abs(x-7.-.21*z)))*(1.-smoothstep(60.,290.,z));
      foam+=.6*(1.-smoothstep(4.,16.,x))*(1.-smoothstep(35.,150.,z));
      c=mix(c,vec3(.86,.945,.94),clamp(foam*waves*smoothstep(-26.,5.,z),0.,1.));
      `
      }
      if(cameraPosition.y<0.) c=mix(vec3(.018,.19,.22),vec3(.15,.65,.68),max(0.,d.y));
      gl_FragColor=vec4(c,1.);
    }`,
  })
}

// Bake static parts into one vertex-colored mesh per craft, shared across routes.
function model() {
  const shapes: T.BufferGeometry[] = []
  function add(geo: T.BufferGeometry, color: number, x: number, y: number, z: number, ry = 0) {
    geo.rotateY(ry).translate(x, y, z)
    const rgb = new T.Color(color)
    const count = geo.attributes.position.count
    const colors = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) rgb.toArray(colors, 3 * i)
    geo.setAttribute('color', new T.BufferAttribute(colors, 3))
    shapes.push(geo)
  }
  const block = (
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    ry = 0,
  ) => add(new T.BoxGeometry(w, h, d), color, x, y, z, ry)
  const finish = () =>
    new T.Mesh(mergeGeometries(shapes), new T.MeshLambertMaterial({ vertexColors: true }))
  return { add, block, finish }
}
function ferry() {
  const { add, block, finish } = model()
  const navy = 0x173945,
    green = 0x21554c,
    white = 0xedeadf
  add(new T.CylinderGeometry(1, 0.83, 6, 16).scale(10, 1, 43), green, 0, 1, 0)
  block(white, 0, 6, 0, 16, 4, 58)
  block(navy, 0, 8, 0, 17, 2, 63)
  block(white, 0, 9.2, 0, 17, 1, 64)
  for (let i = -7; i <= 7; i++) block(white, 0, 8, 4 * i, 17.2, 2, 0.38)
  for (const s of [-1, 1]) {
    block(green, 0, 12, 22 * s, 12, 5, 8)
    block(navy, 0, 14, 22 * s, 12.3, 2, 8.3)
    block(white, 0, 15, 22 * s, 13, 1, 9)
    block(white, 0, 18, 22 * s, 0.3, 7, 0.3)
    block(green, s * 3, 12, 0, 3, 7, 6)
    block(navy, s * 3, 15, 0, 3.2, 1, 6.2)
    for (let k = -2; k <= 2; k++) block(0xff6b2b, s * 7, 10.4, 5 * k, 2, 1.45, 3.45)
  }
  return finish()
}
function jet() {
  const { add, block, finish } = model()
  const white = 0xe6ecf2,
    blue = 0x19537a
  add(new T.SphereGeometry(1, 14, 14).scale(2.6, 2.6, 24), white, 0, 0, 0)
  add(new T.SphereGeometry(1, 10, 6).scale(1.26, 0.8, 2), 0x17283a, 0, 0.59, 21)
  block(blue, 0, 4, -19, 0.55, 8, 5)
  for (const s of [-1, 1]) {
    block(0xc1cfdc, s * 10, -0.45, -1, 22, 0.62, 5, s * 0.4)
    block(white, s * 4, 1, -20, 9, 0.4, 3, s * 0.33)
    block(blue, s * 20, 0, -5.2, 0.4, 2.5, 4)
    add(new T.CylinderGeometry(1.35, 1.05, 5, 12).rotateX(Math.PI / 2), blue, s * 6, -1.85, 2.2)
    add(
      new T.CylinderGeometry(1.07, 1.07, 0.2, 12).rotateX(Math.PI / 2),
      0x17283a,
      s * 6,
      -1.85,
      4.7,
    )
  }
  return finish()
}
export function environment(scene: T.Scene) {
  const tex = field(),
    air = surface(true, tex),
    water = surface(false, tex)
  const sky = part(scene, new T.SphereGeometry(225000, 32, 24), air)
  sky.renderOrder = 10
  const ocean = part(scene, new T.PlaneGeometry(340000, 340000), water)
  ocean.rotation.x = -Math.PI / 2
  ocean.renderOrder = 9
  box(scene, 0x165055, 0, -104, 0, 18000, 3, 18000)

  const boat = ferry(),
    plane = jet()
  const ships = Array.from({ length: 7 }, () => boat.clone()),
    jets = Array.from({ length: 4 }, () => plane.clone())
  scene.add(...ships, ...jets)
  return (t: number, camera: T.Camera, ultra = false) => {
    sky.position.copy(camera.position)
    air.uniforms.time.value = water.uniforms.time.value = t
    air.uniforms.ultra.value = water.uniforms.ultra.value = ultra
    ships.forEach((g, i) => {
      g.position.set(-1250 - i * 190, 0.32 * Math.sin(t + i), ((t * 8 + i * 648) % 4500) - 1200)
      g.rotation.z = 0.022 * Math.sin(t * 0.83 + i)
    })
    jets.forEach((g, i) =>
      g.position.set(800 * i - 1200, 1200 + i * 2800, ((t * 210 + 5500 + i * 2530) % 12000) - 6000),
    )
  }
}
