import * as T from 'three'

// A repeat spans 30 cm. The four channels carry powder grain, hairline
// scratches, spall and condensation. Keep the UV0 palette intact for export.
function detailMap() {
  const n = 512
  const map = document.createElement('canvas')
  map.width = map.height = n
  const c = map.getContext('2d', { willReadFrequently: true })!
  let seed = 1741
  const rand = () => ((seed = Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const data = new Uint8Array(n * n * 4)
  for (let i = 0; i < data.length; i += 4) data[i] = rand() * 256
  function capture(channel: number) {
    const bytes = c.getImageData(0, 0, n, n).data
    for (let i = 0; i < data.length; i += 4) data[i + channel] = bytes[i + 3]
    c.clearRect(0, 0, n, n)
  }
  c.fillStyle = 'white'
  for (let i = 0; i < 140; i++) {
    c.save()
    c.translate(44 + rand() * (n - 88), 44 + rand() * (n - 88))
    c.rotate(rand() * Math.PI)
    c.globalAlpha = 0.34 + rand() * 0.66
    for (let k = 0; k < 4; k++) c.fillRect(rand() * 9, rand() * 6, 2 + rand() * 29, 0.45 + rand() * 0.6)
    c.restore()
  }
  capture(1)
  for (let i = 0; i < 23; i++) {
    c.save()
    c.translate(52 + rand() * (n - 104), 52 + rand() * (n - 104))
    c.rotate(rand() * Math.PI)
    const radius = 9 + rand() * 33
    for (let j = 0; j < 240; j++) {
      const dist = rand() ** 2,
        angle = rand() * 2 * Math.PI
      c.globalAlpha = 0.3 + rand() * 0.7
      c.fillRect(
        Math.sin(angle) * radius * dist,
        Math.cos(angle) * radius * dist * 0.4,
        1 + rand() * 8,
        1 + rand() * 3,
      )
    }
    c.restore()
  }
  capture(2)
  for (let i = 0; i < 1700; i++) {
    const x = rand() * n,
      y = rand() * n,
      r = 0.4 + rand() ** 3 * 3.7
    const drop = c.createRadialGradient(x, y, 0, x, y, r)
    drop.addColorStop(0, 'white')
    drop.addColorStop(0.7, 'rgba(255,255,255,.66)')
    drop.addColorStop(1, 'rgba(255,255,255,0)')
    c.fillStyle = drop
    c.fillRect(x - r, y - r, r * 2, r * 2)
  }
  capture(3)
  const tex = new T.DataTexture(data, n, n)
  tex.name = 'Kestrel surface wear'
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.magFilter = T.LinearFilter
  tex.generateMipmaps = tex.needsUpdate = true
  return tex
}

export function weathering(finish: T.MeshPhysicalMaterial) {
  const map = { value: detailMap() },
    wear = { value: 1 },
    moisture = { value: 0 }
  finish.onBeforeCompile = (shader) => {
    shader.uniforms.panelDetail = map
    shader.uniforms.wearStage = wear
    shader.uniforms.moisture = moisture
    const header = `varying vec3 panelPosition, panelNormal;
      varying float finishId;\n`
    shader.vertexShader =
      header +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      panelPosition=position / .30;
      panelNormal=normal;
      finishId=floor(uv.x*11.);
    `,
      )
    shader.fragmentShader =
      header +
      `
      uniform sampler2D panelDetail;
      uniform float wearStage, moisture;
    ` +
      shader.fragmentShader
        .replace(
          '#include <metalnessmap_fragment>',
          `
      #include <metalnessmap_fragment>
      vec3 w=pow(abs(panelNormal),vec3(5.));
      w/=max(.0001,dot(w,vec3(1.)));
      vec3 p=panelPosition;
      vec4 d=w.x*texture2D(panelDetail,p.yz+vec2(.18,.57))
           + w.y*texture2D(panelDetail,p.zx+vec2(.61,.23))
           + w.z*texture2D(panelDetail,p.xy);
      float paint=1.-step(2.5,finishId);
      float carbon=1.-step(.5,abs(finishId-4.));
      float machined=1.-step(.5,abs(finishId-5.));
      float steel=paint+machined+carbon;
      float scratch=clamp(wearStage*.48*d.g,0.,1.)*steel;
      float spall=max(wearStage-1.,0.)*d.b*paint;
      float bead=moisture*smoothstep(.05,.8,d.a);
      float abrasion=smoothstep(.18,.65,spall)*smoothstep(.16,.50,d.r);
      vec2 weave=(vec2(p.x+p.z,p.y+p.z)*205.);
      float limit=1.-smoothstep(.5,2.5,length(fwidth(weave)));
      float braid=sin(weave.x*3.14)*sin(weave.y*3.14)*limit;
      float grain=(d.r-.5)*steel;
      diffuseColor.rgb*=1.+grain*.11+carbon*braid*.18;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.018,.017,.015),spall);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.32,.34,.37),min(1.,abrasion+scratch*.9));
      roughnessFactor=clamp(roughnessFactor+grain*.13+carbon*braid*.08+
          .12*scratch+.29*spall-moisture*.07-bead*.18,.06,1.);
      metalnessFactor=mix(metalnessFactor,.86,abrasion);
      float relief=grain*.055-.25*spall+bead*.6;
      vec2 slope=vec2(dFdx(relief),dFdy(relief));
    `,
        )
        .replace(
          '#include <clearcoat_normal_fragment_maps>',
          `
      #include <clearcoat_normal_fragment_maps>
      normal=normalize(normal-vec3(slope,0.));
      #ifdef USE_CLEARCOAT
        clearcoatNormal=normalize(clearcoatNormal-vec3(slope,0.));
      #endif
    `,
        )
        .replace(
          '#include <lights_physical_fragment>',
          `
      #include <lights_physical_fragment>
      #ifdef USE_CLEARCOAT
        material.clearcoat*=1.-min(1.,spall+scratch);
      #endif
    `,
        )
  }
  return (stage: number, wet: boolean, rain = 0, dt = 0) => {
    wear.value = T.MathUtils.clamp(stage, 0, 2)
    moisture.value = T.MathUtils.damp(moisture.value, wet ? 1 : rain, wet ? 6 : 0.42, dt)
  }
}
