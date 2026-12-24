import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { part } from './scenery'

// Merge only fixed panels, leaving each animated joint free to pivot.
function weld(group: T.Group) {
  const sets = new Map<T.Material, T.BufferGeometry[]>()
  for (const panel of [...group.children]) {
    if (panel instanceof T.Group) weld(panel)
    if (!(panel instanceof T.Mesh) || panel.material.transparent) continue
    const g: T.BufferGeometry = panel.geometry
    panel.updateMatrix()
    const pieces = sets.get(panel.material) ?? []
    pieces.push((g.index ? g.toNonIndexed() : g).applyMatrix4(panel.matrix))
    sets.set(panel.material, pieces)
    group.remove(panel)
  }
  for (const [material, pieces] of sets) part(group, mergeGeometries(pieces), material)
}

function instrument() {
  const face = document.createElement('canvas')
  face.width = 512
  face.height = 384
  const c = face.getContext('2d')!
  const tex = new T.CanvasTexture(face)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  let last = ''
  return {
    screen: new T.MeshBasicMaterial({ map: tex }),
    draw(tool: number, charge: number) {
      const n = Math.floor(charge)
      const key = tool + '-' + n
      if (last === key) return
      last = key
      c.fillStyle = '#07191e'
      c.fillRect(0, 0, 512, 384)
      c.fillStyle = ['#8affed', '#ffc97a', '#a6d4ff'][tool]
      c.font = 'bold 58px monospace'
      c.fillText(['PULSE', 'IMPACT', 'SCAN'][tool], 34, 72)
      c.fillText('0' + (tool + 1), 393, 72)
      c.fillRect(34, 94, 435, 4)
      c.font = 'bold 145px monospace'
      c.fillText(n + '%', 34, 251)
      for (let i = 0; i < 20; i++) {
        c.globalAlpha = i * 5 < n ? 1 : 0.12
        c.fillRect(i * 22 + 34, 287, 16, 55)
      }
      c.globalAlpha = 1
      tex.needsUpdate = true
    },
  }
}

export function armor(camera: T.Camera) {
  const alloy = (color: number, metalness = 0.66, roughness = 0.28) =>
    new T.MeshStandardMaterial({ color, metalness, roughness })
  const dark = alloy(0x243343),
    joint = alloy(0x0b141d, 0.24, 0.58),
    steel = alloy(0x889ba8, 0.82, 0.26),
    shell = alloy(0xf2efde, 0.44, 0.28),
    bronze = alloy(0xff6b19, 0.29)
  const light = new T.MeshBasicMaterial({ color: 0x80fff1 })
  const core = new T.MeshBasicMaterial({ color: 0xeaffff })
  const suit = new T.Group(),
    hands = new T.Group()
  camera.add(suit, hands)
  function plate(
    p: T.Group,
    m: T.Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r = 0.028,
  ) {
    return part(p, new RoundedBoxGeometry(w, h, d, 1, r), m, x, y, z)
  }
  function dome(
    p: T.Group,
    m: T.Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) {
    const piece = part(p, new T.SphereGeometry(1, 16, 10), m, x, y, z)
    piece.scale.set(w, h, d)
    return piece
  }
  function cuff(
    p: T.Group,
    m: T.Material,
    y: number,
    top: number,
    base: number,
    h: number,
    depth = 0.82,
  ) {
    const bevel = Math.min(0.016, h * 0.25)
    const points = [
      [0, -h / 2],
      [base * 0.86, -h / 2],
      [base, -h / 2 + bevel],
      [top, h / 2 - bevel],
      [top * 0.84, h / 2],
      [0, h / 2],
    ]
    const a = part(
      p,
      new T.LatheGeometry(
        points.map(([x, y]) => new T.Vector2(x, y)),
        16,
      ),
      m,
      0,
      y,
    )
    a.scale.z = depth
    return a
  }
  function pivot(p: T.Group, x: number, y: number, z: number) {
    const group = new T.Group()
    group.position.set(x, y, z)
    p.add(group)
    return group
  }
  cuff(suit, joint, 0.19, 0.28, 0.186, 0.53)
  for (let i = 0; i < 4; i++) cuff(suit, dark, i * 0.068, 0.194 + i * 0.015, 0.19 + i * 0.013, 0.065)
  cuff(suit, steel, -0.018, 0.227, 0.222, 0.056)
  dome(suit, dark, 0, 0.41, 0.009, 0.339, 0.231, 0.208)
  cuff(suit, steel, 0.565, 0.204, 0.29, 0.078)
  cuff(suit, joint, 0.647, 0.105, 0.126, 0.14)
  const head = pivot(suit, 0, 0.67, 0)
  dome(head, dark, 0, 0.124, 0, 0.154, 0.18, 0.177)
  dome(head, shell, 0, 0.167, -0.006, 0.165, 0.155, 0.181)
  cuff(head, dark, 0.09, 0.164, 0.151, 0.084, 1.08)
  cuff(head, light, 0.083, 0.165, 0.162, 0.012, 1.08)
  plate(head, joint, 0, 0.145, 0.164, 0.129, 0.12, 0.036)
  for (let i = 0; i < 3; i++) plate(head, steel, 0, 0.137 + i * 0.021, 0.182, 0.091, 0.009, 0.008)
  plate(suit, joint, 0, 0.411, 0.193, 0.274, 0.288, 0.093)
  for (const [r, m] of [
    [0.118, steel],
    [0.104, dark],
    [0.081, light],
    [0.062, joint],
    [0.037, core],
  ] as const)
    part(suit, new T.CylinderGeometry(r, r, 0.023, 6), m, 0, 0.422, 0.3 - r * 0.49).rotation.x =
      Math.PI / 2
  const joints: {
    s: number
    arm: T.Group
    elbow: T.Group
    hip: T.Group
    knee: T.Group
    wrist: T.Group
  }[] = []
  const display = instrument()
  const exhaust = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    vertexShader: `varying vec2 st;
    void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 st;
    void main(){
      float x=abs(2.*st.x-1.);
      float t=1.-st.y;
      float halo=exp(-5.*x*x)*(1.-t)*(1.-t);
      float inner=exp(-x*x*38./max(.04,1.-t))*(1.-t);
      gl_FragColor=vec4(vec3(.03,.87,.78)*halo+vec3(.95,1.,1.)*inner,halo);
    }`,
  })
  const plumes: T.Mesh[] = []
  for (const s of [-1, 1]) {
    dome(head, dark, 0.151 * s, 0.113, 0.008, 0.035, 0.079, 0.068)
    dome(head, bronze, 0.15 * s, 0.128, 0.05, 0.027, 0.056, 0.04)
    plate(suit, shell, 0.202 * s, 0.43, 0.153, 0.116, 0.348, 0.123, 0.06).rotation.z = -s * 0.48
    plate(suit, bronze, 0.192 * s, 0.45, 0.212, 0.04, 0.211, 0.025).rotation.z = -s * 0.48
    plate(suit, dark, 0.118 * s, 0.18, 0.151, 0.088, 0.17, 0.068).rotation.z = -s * 0.44
    plate(suit, light, 0.117 * s, 0.17, 0.194, 0.016, 0.1, 0.012).rotation.z = -s * 0.44
    for (let i = 0; i < 3; i++)
      plate(suit, steel, s * 0.163, 0.327 + i * 0.025, 0.217, 0.047, 0.009, 0.012)
    const arm = pivot(suit, s * 0.324, 0.49, 0)
    dome(arm, shell, 0, 0.009, 0, 0.152, 0.12, 0.165)
    cuff(arm, bronze, -0.046, 0.15, 0.14, 0.034, 1.1)
    cuff(arm, dark, -0.089, 0.14, 0.117, 0.068)
    cuff(arm, steel, -0.181, 0.11, 0.082, 0.149, 0.97)
    dome(arm, joint, 0, -0.296, 0.005, 0.08, 0.088, 0.079)
    const elbow = pivot(arm, 0, -0.297, 0)
    cuff(elbow, shell, -0.145, 0.116, 0.068, 0.232, 0.91)
    plate(elbow, dark, 0, -0.134, 0.068, 0.099, 0.219, 0.068)
    plate(elbow, light, 0, -0.141, 0.106, 0.021, 0.131, 0.009)
    cuff(elbow, steel, -0.265, 0.079, 0.072, 0.044)
    dome(elbow, joint, 0, -0.344, 0, 0.071, 0.09, 0.079)
    const hip = pivot(suit, s * 0.13, -0.092, 0)
    dome(hip, dark, 0, -0.054, 0.008, 0.137, 0.163, 0.152)
    cuff(hip, steel, -0.215, 0.139, 0.093, 0.285, 1.05)
    plate(hip, dark, 0, -0.218, 0.105, 0.153, 0.246, 0.082, 0.041)
    for (let i = 0; i < 3; i++) plate(hip, steel, 0, -0.177 - i * 0.033, 0.147, 0.094, 0.01, 0.012)
    dome(hip, joint, 0, -0.406, 0, 0.104, 0.111, 0.103)
    const knee = pivot(hip, 0, -0.409, 0)
    cuff(knee, shell, -0.229, 0.122, 0.077, 0.316, 1.07)
    dome(knee, dark, 0, -0.188, 0.089, 0.09, 0.176, 0.076)
    plate(knee, bronze, 0, -0.167, 0.166, 0.093, 0.024, 0.011)
    cuff(knee, steel, -0.384, 0.089, 0.092, 0.051, 1.03)
    plate(knee, joint, 0, -0.452, -0.045, 0.163, 0.137, 0.274, 0.06)
    for (const [p, y, r] of [
      [knee, -0.53, 0.071],
      [elbow, -0.43, 0.05],
    ] as const) {
      cuff(p, steel, y + 0.011, r * 1.22, r * 1.34, 0.058, 1)
      cuff(p, light, y - 0.023, r, r, 0.019, 1)
      const plume = part(p, new T.PlaneGeometry(r * 5, 1), exhaust, 0, y)
      plume.userData = { y: y - 0.018, length: p === elbow ? 0.446 : 0.726 }
      plumes.push(plume)
    }
    const wrist = s < 0 ? pivot(hands, -0.38, -0.46, -0.945) : pivot(hands, 0.51, -0.508, -0.87)
    wrist.rotation.set(0.22, s * 0.18, s < 0 ? -0.22 : -0.168)
    const sleeve = pivot(wrist, 0, 0, 0)
    sleeve.rotation.x = Math.PI / 2
    cuff(sleeve, dark, 0, 0.152, 0.092, 0.69, 0.85)
    cuff(sleeve, shell, 0.032, 0.171, 0.126, 0.38, 0.87)
    cuff(sleeve, bronze, -0.163, 0.126, 0.12, 0.024, 0.89)
    cuff(sleeve, steel, -0.215, 0.12, 0.1, 0.072, 0.96)
    cuff(sleeve, joint, -0.282, 0.095, 0.083, 0.078)
    for (let i = 0; i < 3; i++) cuff(sleeve, steel, -0.264 - i * 0.02, 0.094, 0.094, 0.008)
    plate(wrist, dark, 0, 0.121, -0.047, 0.182, 0.065, 0.34)
    for (const side of [-1, 1]) {
      plate(wrist, steel, side * 0.088, 0.123, -0.052, 0.017, 0.047, 0.287)
      for (const z of [-0.17, 0.073])
        part(wrist, new T.CylinderGeometry(0.007, 0.007, 0.013, 6), joint, side * 0.082, 0.146, z)
    }
    plate(wrist, light, 0, 0.16, -0.17, 0.103, 0.01, 0.014)
    dome(wrist, joint, 0, 0, -0.373, 0.098, 0.067, 0.123)
    plate(wrist, steel, 0, 0.053, -0.385, 0.165, 0.044, 0.127)
    for (let i = 0; i < 4; i++) {
      const x = i * 0.044 - 0.068
      const z = -0.47 + 0.009 * Math.abs(i - 1)
      plate(wrist, joint, x, 0, z, 0.044, 0.103, 0.078)
      dome(wrist, shell, x, 0.033, z, 0.02, 0.026, 0.037)
      plate(wrist, dark, x, -0.054, z - 0.006, 0.041, 0.062, 0.08).rotation.x = 0.42
    }
    dome(wrist, dark, -s * 0.082, -0.018, -0.412, 0.039, 0.047, 0.075).rotation.y = s * 0.24
    if (s === 1) {
      const barrel = pivot(wrist, 0, 0.147, -0.272)
      barrel.rotation.x = -Math.PI / 2
      cuff(barrel, dark, 0, 0.052, 0.067, 0.296, 1)
      cuff(barrel, steel, 0.116, 0.058, 0.061, 0.048, 1)
      cuff(barrel, light, 0.082, 0.056, 0.058, 0.01, 1)
      plate(wrist, light, 0, 0.206, -0.26, 0.015, 0.012, 0.214)
      for (let i = 0; i < 4; i++) plate(wrist, steel, 0, 0.159, 0.065 - i * 0.026, 0.134, 0.014, 0.012)
    } else {
      const panel = pivot(wrist, 0, 0.161, -0.03)
      panel.rotation.x = 0.29
      plate(panel, joint, 0, 0, 0, 0.176, 0.037, 0.142, 0.01)
      part(panel, new T.PlaneGeometry(0.155, 0.116), display.screen, 0, 0.019, 0).rotation.x =
        -Math.PI / 2
    }
    joints.push({ s, arm, elbow, hip, knee, wrist })
  }
  weld(suit)
  weld(hands)
  let thrust = 0,
    last = 0,
    yaw = camera.rotation.y,
    bank = 0
  return (t: number, first: boolean, boost: boolean, tool: number, shot: number, charge = 100) => {
    const dt = Math.min(0.1, t - last)
    const turn = yaw - camera.rotation.y
    yaw = camera.rotation.y
    last = t
    bank = T.MathUtils.damp(
      bank,
      T.MathUtils.clamp((Math.sin(turn) / Math.max(dt, 0.001)) * 0.16, -0.36, 0.36),
      8,
      dt,
    )
    thrust = T.MathUtils.damp(thrust, boost ? 1 : 0, 6, dt)
    suit.visible = !first
    hands.visible = first
    light.color.set([0x66fff1, 0xffac54, 0x84baff][tool])
    suit.position.set(0, -1.26 + Math.sin(t * 2) * 0.032, -6.46)
    suit.rotation.set(0.09 + thrust * 1.11, -bank * 0.25, -bank)
    head.rotation.set(-thrust * 0.58, -bank * 0.68, 0)
    if (first) display.draw(tool, charge)
    hands.position.set(0, Math.sin(t * 2) * 0.006, shot * 0.03)
    for (const { s, arm, elbow, hip, knee, wrist } of joints) {
      const drift = Math.sin(t * 1.7 + s) * 0.04
      arm.rotation.set(-0.11 + drift, s * 0.04, s * (0.23 + 0.19 * thrust + drift))
      elbow.rotation.x = 0.118 + 0.15 * thrust + drift
      hip.rotation.set(0.14 + s * 0.11 + drift, 0, s * (0.115 - thrust * 0.056))
      knee.rotation.x = -0.28 + 0.16 * thrust + s * 0.074 - drift
      wrist.rotation.x = 0.22 + drift * 0.23 + (s > 0 ? shot * 0.11 : 0)
    }
    plumes.forEach((m) => {
      m.scale.y = m.userData.length * (0.96 + 0.056 * Math.sin(t * 40)) * (1 + 1.2 * thrust)
      m.position.y = m.userData.y - m.scale.y / 2
    })
  }
}
