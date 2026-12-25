import * as T from 'three'
import type { Player } from './world.ts'

type Flight = Pick<Player, 'x' | 'y' | 'z' | 'vx' | 'vy' | 'vz' | 'grounded' | 'speed'>

// The two renderer paths use identical camera-space parameters. flow.x is
// the shutter strength. flow.y multiplies radial expansion while flow.zw
// account for lateral drift, including a turn before the pilot catches up.
// guard.xy locates the pilot in lower-left UVs. guard.zw are inverse radii.
export function speedBlur() {
  const flow = new T.Vector4(0, 0, 0, 0)
  const guard = new T.Vector4()
  const v = new T.Vector3()
  let last = 0
  function update(
    p?: Flight,
    camera?: T.PerspectiveCamera,
    enabled = true,
    helmet = false,
    now = performance.now(),
  ) {
    const dt = T.MathUtils.clamp((now - last) * 0.001, 0, 0.05)
    last = now
    if (!p || !camera || !enabled || !camera.visible || p.grounded || p.y <= 0 || p.speed < 175) {
      flow.x = 0
      return
    }
    // Match the altitude-dependent sound speed in effects.ts. A short
    // closing shutter damps chatter during braking through Mach 1.
    const mach = p.speed / (343 - 48 * Math.min(1, p.y / 11000))
    const target = mach < 1 ? 0 : 0.53 + 0.47 * T.MathUtils.smoothstep(mach, 1, 1.2)
    if (!target && !flow.x) return
    flow.x = T.MathUtils.damp(flow.x, target, target ? 14 : 21, dt)
    if (flow.x < 0.002) {
      flow.x = 0
      return
    }
    const view = camera.matrixWorldInverse
    const sx = camera.projectionMatrix.elements[0] * 0.5
    const sy = camera.projectionMatrix.elements[5] * 0.5
    v.set(p.vx, p.vy, p.vz).transformDirection(view)
    flow.y = -v.z
    flow.z = -v.x * sx
    flow.w = -v.y * sy
    if (helmet) {
      // Protect the moving arms and wrist readout in the lower field.
      guard.set(0, 0, -1, -1)
    } else {
      // Project a sphere enclosing the pilot. Its screen footprint follows
      // bank, shoulder offsets, zoom and a shortened chase boom.
      v.set(p.x, p.y, p.z).applyMatrix4(view)
      const depth = Math.max(0.1, -v.z)
      guard.set(
        0.5 + (v.x * sx) / depth,
        0.5 + (v.y * sy) / depth,
        depth / (1.32 * sx),
        depth / (1.32 * sy),
      )
    }
  }
  return { flow, guard, update }
}

// The sharp sample anchors fine lines. Seven diminishing taps represent
// the previous positions of a pixel as scenery streams past the camera.
export const blurGLSL = `
  uniform vec4 flow, pilot;
  vec3 exposed(vec2 st) {
    vec3 sharp=texture2D(frame,st).rgb;
    if(flow.x==0.) return sharp;
    vec2 r=st-.5;
    float field=smoothstep(.20,.56,length(r));
    float mask=pilot.z<0. ? smoothstep(.39,.57,st.y)
                          : smoothstep(1.,1.55,length((st-pilot.xy)*pilot.zw));
    float gain=flow.x*field*mask;
    if(gain<.003) return sharp;
    vec2 stepUV=(r*flow.y+flow.zw)*(.0047*gain);
    vec3 trail=vec3(0.);
    for(int i=1;i<=7;i++){
      float t=float(i);
      trail+=texture2D(frame,st-stepUV*t).rgb*(8.-t);
    }
    return mix(sharp,trail/28.,.83*gain);
  }
`
