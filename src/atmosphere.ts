import { goldenGLSL } from './goldenSky.ts'
import { airGLSL } from './marineLight.ts'
import { auroraGLSL } from './aurora.ts'
import { marineBanks } from './marineBanks.ts'
import { crossing, ferryZ } from './ferryRoute'
import { waterView } from './reflections'
import { skyUniforms } from './climate'
import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { part } from './scenery'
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
// Independent departures, speeds and opposing runs in separate channels.
// Positions feed both the hull transforms and the water shader.
const departures = [418, 2981, 1824, 3740, 981, 2306, 129]
const ferries = departures.map(() => new T.Vector2())
const noise = `
float n(vec2 p){return texture(field,(p+.5)/256.).r;}
float fbm(vec2 p){return n(p)*.5+n(p*2.2)*.25+n(p*4.1)*.15+n(p*9.)*.1;}
`
function surface(sky: boolean, tex: T.Texture) {
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    depthWrite: !sky,
    uniforms: {
      ...skyUniforms,
      ...waterView,
      crossings: { value: ferries },
      time: { value: 0 },
      field: { value: tex },
      ultra: { value: false },
    },
    vertexShader: `varying vec3 pos;
    void main(){pos=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);}`,
    fragmentShader: `varying vec3 pos;
    uniform float time;
    uniform bool ultra;
    uniform sampler2D field;
    ${noise}
    uniform sampler2D skyMap;
    uniform sampler2D cityLight;
    uniform mat4 mirrorMatrix;
    uniform float mirrorWeight;
    uniform vec2 crossings[7];
    uniform bool hasSky;
    uniform float darkness,storm,aurora;
    uniform vec3 solar,horizon;
    ${sky ? '' : airGLSL}
    // A measured, continuous HDR sky provides cloud structure. Keep the
    // western solar glow and softer eastern twilight distinct at every angle.
    vec3 skyColor(vec3 d) {
      float h=clamp(d.y,0.,1.);
      float alt=clamp(cameraPosition.y/18000.,0.,1.);
      float sun=clamp(dot(d,solar),0.,1.);
      float toward=dot(d,solar);
      float west=smoothstep(-.58,.99,toward);
      float u=.609375+(atan(d.z,d.x)-atan(solar.z,solar.x))*.15915494;
      float v=.5+asin(h)*.31830989;
      vec2 drift=time*vec2(.000077,-.000009)*smoothstep(.04,.35,h);
      vec3 cloud=hasSky?texture2D(skyMap,vec2(u,v)+drift).rgb:vec3(.85);
      float lum=dot(cloud,vec3(.30,.59,.11));
      // Lighter cirrus strands behind a low bank of broken marine cloud.
      // Project onto a horizontal plane to foreshorten distant formations.
      // Domain warping breaks up the texture grid and keeps the field
      // continuous across the azimuth seam.
      vec2 p=mat2(.8,.6,-.6,.8)*d.xz*vec2(1.87,2.42)/(.131+h)+vec2(111.14,22.8);
      p+=time*vec2(.0023,.0016);
      vec2 bend=vec2(fbm(p),fbm(p.yx+47.));
      vec2 q=p+1.54*(bend-.5);
      float w=fbm(q*2.4);
      float marine=.60*bend.x+.15*bend.y+.25*w;
      float wool=.25*fbm(q*7.13)+.53*w+.22*bend.y;
      ${goldenGLSL}
      float low=exp(-h*6.);
      float noonBlue=smoothstep(.035,.41,h);
      float sunlit=smoothstep(.55,1.8,cloud.r/(cloud.b+.012));
      float silver=smoothstep(.13,1.23,lum);
      float rim=smoothstep(.32,.80,marine);
      float fiery=pow(west,2.9);
      vec3 air=mix(vec3(.23,.30,.47),vec3(.038,.085,.208),noonBlue);
      vec3 warm=mix(vec3(.77,.265,.112),vec3(1.53,.128,.013),fiery);
      vec3 undertone=mix(air,warm,clamp(low*(.18+.86*fiery),0.,1.));
      vec3 L=undertone*(.40+.82*min(lum,1.3));
      vec3 edge=mix(vec3(.27,.194,.16),vec3(1.06,.189,.045),fiery);
      L+=edge*sunlit*(.13+.5*west)*silver;
      L+=vec3(1.,.17,.016)*(.045+.92*fiery)*exp(-abs(h-.105)*13.)*(.58+.68*silver);
      float cap=smoothstep(.013,.074,h)*(1.-smoothstep(.12,.32,h));
      float bank=smoothstep(.318,.605,marine+.071*cap-.146*fiery);
      vec3 shade=mix(vec3(.018,.046,.095),vec3(.225,.259,.33),clamp(1.74*wool-.36,0.,1.));
      shade=mix(shade,edge,(.12+.25*sunlit+.5*fiery)*(.53+.37*silver));
      shade+=edge*pow(max(0.,1.-rim),3.)*1.04;
      L=mix(L,shade,bank*(.48+.51*cap)*smoothstep(.011,.045,h));
      // Thin copper-lit edges near the setting sun, blue-gray shadow
      // in the east. Keep the western horizon luminous but unclipped.
      L*=mix(vec3(1.),vec3(.86,.57,.37),fiery*exp(-abs(h-.11)*5.));
      L=mix(L,vec3(.32,.36,.41)*(.62+.36*min(1.7,lum)),storm);
      L=mix(mix(horizon,vec3(.7,.116,.047),west*.87),L,smoothstep(-.018,.056,h));
      L*=mix(vec3(.49,.60,.77),vec3(.87,.79,.66),fiery);
      float shelf=smoothstep(.38,.67,.34*bend.y+.66*wool);
      float band=smoothstep(.003,.042,h)*(1.-smoothstep(.054,.11,h));
      L=mix(L,vec3(.022,.041,.082)+edge*.28*fiery,.72*band*shelf*(1.-.62*fiery));
      // Backscattered sunset above the blue shadow of the earth. Keep
      // the eastern light to a low, broken band under the cloud deck.
      float belt=exp(-pow(abs(h-.094)*8.8,2.))*(1.-west)*(1.-storm);
      L+=vec3(.135,.049,.017)*belt*(.38+.88*rim+.20*silver);
      L+=vec3(1.,.50,.14)*(.28*pow(sun,23.)+.92*pow(sun,415.)+21.*smoothstep(.999946,.999979,sun))*(1.-storm);
      L=mix(L,horizon,.92*smoothstep(.05,.39,storm)*(1.-smoothstep(.04,.38,h)));
      ${auroraGLSL}
      return mix(L,vec3(.009,.021,.067),alt*(.44+.54*smoothstep(.02,.45,h)));
    }
    void main(){
      vec3 d=normalize(pos-cameraPosition);
      vec3 c;
      ${
        sky
          ? `
      c=skyColor(d);
      `
          : `
      vec2 uv=pos.xz*vec2(.068,.21);
      float waves=fbm(uv+vec2(-.16,.38)*time);
      float crosswave=n(uv.yx*vec2(.32,3.)-time*.42);
      if(ultra) waves+=.22*(fbm(uv*4.+vec2(.4,-.65)*time)-.5);
      vec3 normal=normalize(vec3((crosswave-.5)*.16,1.,(waves-.5)*.43));
      vec3 reflection=reflect(d,normal);
      float fresnel=pow(1.-clamp(abs(dot(d,normal)),0.,1.),5.);
      float glint=pow(max(0.,dot(reflection,solar)),670.);
      float noon=smoothstep(.09,.20,solar.y);
      vec3 waterTint=mix(vec3(.014,.033,.065),vec3(.012,.084,.127),noon)*(.42+waves*.91)*(1.-storm*.65);
      float solarCone=pow(max(.0,dot(reflection,solar)),12.);
      vec3 cloudLight=skyColor(reflection);
      vec3 blue=vec3(.054,.131,.232)*(.17+.24*noon+min(.67,dot(cloudLight,vec3(.15,.49,.36))));
      vec3 radiance=mix(blue,cloudLight*vec3(.74,.70,.64),mix(.275*noon,1.,solarCone));
      if (mirrorWeight>0.) {
        vec4 projected = mirrorMatrix * vec4(pos,1.);
        vec2 plane = projected.xy / projected.w * .5 + .5;
        // Wave slopes spread the reflected light most along the vertical
        // axis. Preserve recognizable building edges at the distant shore.
        float spread = .19+.37*(1.-fresnel);
        plane += vec2(normal.x*.24,normal.z)*spread;
        vec2 edge=min(plane,1.-plane);
        float mask = smoothstep(.0,.036,min(edge.x,edge.y))*step(.0,projected.w);
        vec4 sampleLight=texture2D(cityLight,plane);
        radiance += mask*mirrorWeight*(sampleLight.rgb-radiance*sampleLight.a);
      }
      c=mix(waterTint,radiance,.084+.61*fresnel);
      c+=vec3(1.,.49,.17)*glint*4.*(1.-storm);
      vec4 seaAir=marineAir(pos-cameraPosition,cameraPosition.y,solar,horizon,0.,0.);
      c=mix(c,seaAir.rgb,.46*seaAir.a*(1.-storm));
      float path=length(pos.xz-cameraPosition.xz)/(1.+max(0.,cameraPosition.y-500.)*.0011);
      c=mix(c,horizon,smoothstep(1100.,18000.,path)*.62);
      // At flight ceiling match the surrounding orthoimagery instead of
      // applying sea-level haze to the entire vertical atmosphere.
      c=mix(c,vec3(.004,.019,.030)*(1.-.9*darkness),smoothstep(1300.,8000.,cameraPosition.y)*.93);
      // Nearest ferry lane and distance astern, in meters.
      float i=clamp(floor((-pos.x-1250.)/190.+.5),0.,6.);
      float x=abs(pos.x+1250.+i*190.);
      vec2 crossing=crossings[int(i)];
      float z=(crossing.x-pos.z)*crossing.y;
      float foam=(1.-smoothstep(1.,7.,abs(x-7.-.21*z)))*(1.-smoothstep(60.,290.,z));
      foam+=.6*(1.-smoothstep(4.,16.,x))*(1.-smoothstep(35.,150.,z));
      float churn=smoothstep(.19,.62,waves+.12*crosswave);
      c=mix(c,vec3(.47,.53,.61),mix(.52,.064,smoothstep(700.,2400.,path))*churn*clamp(foam*smoothstep(-26.,11.,z),0.,1.));
      `
      }
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      if (cameraPosition.y>0.0) {
        ${
          sky
            ? ''
            : `
          float marineHaze=(1.-exp(-path*path*.00000077))*smoothstep(.01,.35,storm);
          float bank=smoothstep(.39,.76,storm);
          vec3 ray=pos-cameraPosition;
          marineHaze=max(marineHaze,1.-exp(-dot(ray,ray)*.000169*bank*bank));
          gl_FragColor.rgb=mix(gl_FragColor.rgb,linearToOutputTexel(vec4(horizon,1.)).rgb,marineHaze);
        `
        }
        float rim=(1.-smoothstep(.0,${sky ? '.033' : '.012'},abs(d.y)))*(1.-.78*max(0.,dot(d,solar)));
        gl_FragColor.rgb=mix(gl_FragColor.rgb,linearToOutputTexel(vec4(horizon,1.)).rgb,rim*.86);
      }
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
  sky.name = 'Dusk sky'
  sky.renderOrder = 10
  const ocean = part(scene, new T.PlaneGeometry(340000, 340000), water)
  ocean.rotation.x = -Math.PI / 2
  ocean.renderOrder = 9

  const banks = marineBanks(scene)
  const boat = ferry(),
    plane = jet()
  const ships = Array.from({ length: crossing.lanes }, () => boat.clone()),
    jets = Array.from({ length: 4 }, () => plane.clone())
  for (const ship of ships) ship.name = 'Ferry'
  scene.add(...ships, ...jets)
  return (t: number, camera: T.Camera, ultra = false) => {
    banks(t, camera.position, skyUniforms.storm.value, skyUniforms.aurora.value)
    sky.position.copy(camera.position)
    air.uniforms.time.value = water.uniforms.time.value = t
    air.uniforms.ultra.value = water.uniforms.ultra.value = ultra
    ships.forEach((g, i) => {
      const speed = 7.3 + ((i * 1.9) % 3.2)
      const sign = i % 2 ? -1 : 1
      const z = ferryZ(t, speed, departures[i], sign)
      ferries[i].set(z, sign)
      g.position.set(crossing.first - i * crossing.spacing, 0.29 * Math.sin(t + i), z)
      g.rotation.z = 0.022 * Math.sin(t * 0.83 + i)
    })
    jets.forEach((g, i) =>
      g.position.set(800 * i - 1200, 1200 + i * 2800, ((t * 210 + 5500 + i * 2530) % 12000) - 6000),
    )
  }
}
