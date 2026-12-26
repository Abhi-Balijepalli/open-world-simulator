"""Fixed-camera Seattle comparisons and sustained hardware browser measurements.

Run against the development server. The original d8afd1f build can be used
with --reference after exposing its local sim fields in an isolated copy.
"""

import argparse
import json
import os
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

# Absolute game coordinates (metres), yaw and pitch (radians). Keep these
# identical between revisions even when the default spawn or chase rig changes.
MATCHED = {
    "center": [-139, 188, -302, -0.016, -0.165],
    "bay": [-1650, 70, 850, -1.43, -0.09],
    "downtown": [170, 225, 1250, -0.22, -0.18],
    "high": [0, 18000, 0, 0, -1.4],
    "broad": [-92, 42, 118, -1.69, -0.10],
}
ENVIRONMENT = {
    "museum": [246, 107, 65, 2.346, -0.34675],
    "arena": [-301, 124, -160, 3.603, -0.3655],
    "fountain": [-102, 68, -248, 3.78442, -0.49866],
    "sunset": [-856, 100, 420, 2.16, -0.1],
    "overlook": [380, 203.4, -542, 0.412, -0.132],
    "belltown": [144, 191.3, 467, 2.86, -0.145],
    "queen-anne": [-505, 182.2, -1031, -0.01, -0.12],
    "pier": [-393, 26.3, 1530, -0.36, 0.004],
    "campus-stadium": [240, 128, -345, 0.69, -0.54],
    "john": [-21, 55.06, 65, -0.891, -0.02],
    "rotunda": [4, 46.9, 85, 0.15, 0.085],
    "towers": [380, 269.4, 2014, 0.041, -0.102],
    "waterline": [-1330, 7, 840, -1.35, 0.03],
    "traffic": [-143.876, 41.7, 136.205, -1.899, -0.044],
    "street": [-87.974, 41.66, 124.947, -2.63844, -0.157],
    "coupe-front": [-126.064, 41.28, 124.889, -2.63844, -0.133],
    "coupe-rear": [-121.612, 41.6, 116.801, 0.50315, -0.157],
    "crossing": [-121, 41.69, 111, 0, -0.04],
}

DEVICE = """async () => {
  const gl=sim.renderer.getContext()
  const adapter=await navigator.gpu?.requestAdapter()
  const ext=gl.getExtension('WEBGL_debug_renderer_info')
  const id=ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER)
  return {
    renderer:id, webgl:gl.getParameter(gl.VERSION), webgpu:!!adapter,
    adapter:adapter?[adapter.info.vendor,adapter.info.architecture,adapter.info.isFallbackAdapter]:null,
    reversedDepth:!!gl.getExtension('EXT_clip_control'),
    maxTexture:gl.getParameter(gl.MAX_TEXTURE_SIZE), samples:gl.getParameter(gl.MAX_SAMPLES),
    bytes:performance.getEntriesByType('resource').reduce((n,r)=>n+r.transferSize,0)
  }
}"""

# Only change the test camera on the final screen pass. Shadow maps, materials,
# geometry, weather and exposure are the game's own. Restore normal controls
# before interacting with the pilot.
LOCK = """() => {
  const {renderer,camera,scene}=sim
  const render=renderer.render.bind(renderer)
  const shown=[]
  function hide(o){shown.push([o,o.layers.mask]);o.layers.disable(0)}
  camera.traverse(o=>{if(o!==camera) hide(o)})
  sim.suit?.model.traverse(hide)
  document.querySelector('#hud').hidden=true
  renderer.render=(s,c)=>{
    if (c===camera && s===scene && window.fixed) {
      const [x,y,z,yaw,pitch]=window.fixed
      c.position.set(x,y,z)
      c.rotation.set(pitch,Math.PI-yaw,0,'YXZ')
      c.fov=57
      c.updateProjectionMatrix()
      c.updateMatrixWorld()
    }
    return render(s,c)
  }
  window.unlock=()=>{
    renderer.render=render
    for(const [o,mask] of shown)o.layers.mask=mask
    document.querySelector('#hud').hidden=false
    window.fixed=null
  }
}"""

# Use performance.now samples when the browser actually executes callbacks,
# separate from screenshots and shader warmup. Record long frames, not just FPS.
MEASURE = """async ms=>{
  const times=[], calls=[], triangles=[]
  const start=performance.now()
  while(performance.now()-start<ms || times.length<12){
    await new Promise(requestAnimationFrame)
    times.push(performance.now())
    calls.push(sim.renderer.info.render.calls)
    triangles.push(sim.renderer.info.render.triangles)
  }
  const frames=times.slice(1).map((v,i)=>v-times[i]).sort((a,b)=>a-b)
  const q=(n)=>frames[Math.ceil(frames.length*n)-1]
  const gl=sim.renderer.getContext()
  if(gl.isContextLost())throw Error('WebGL context lost')
  return {
    resolution:[gl.drawingBufferWidth,gl.drawingBufferHeight],
    frames:frames.length, fps:1000*frames.length/(times.at(-1)-times[0]),
    median:q(.5), p95:q(.95),p99:q(.99), worst:q(1),
    calls:Math.max(...calls),triangles:Math.max(...triangles),
    allocations:{...sim.renderer.info.memory},heap:performance.memory.usedJSHeapSize
  }
}"""


def run(page, args, browser):
    suffix = "/?qa&manual=1" if args.no_pilot else "/?qa"
    page.goto(args.url.rstrip("/") + suffix)
    page.wait_for_function("window.sim && document.querySelector('#alt').textContent")
    linked = not args.no_pilot and bool(page.locator("meta[name=local-suit]").count())
    if linked:
        page.wait_for_function("sim.personal.active()?.state")
    page.wait_for_timeout(2200)
    ev = page.evaluate
    key = page.keyboard.press
    report = {
        "browser": browser.version,
        "device": ev(DEVICE),
        "character": "linked" if linked else ("reference" if args.reference else "camera only"),
        "samples": {},
    }
    print(report["device"], flush=True)
    if "swiftshader" in report["device"]["renderer"].lower() and not args.software:
        raise RuntimeError("Use hardware acceleration or explicitly pass --software")
    device = page.context.new_cdp_session(page)

    def memory():
        device.send("HeapProfiler.collectGarbage")
        return ev("""()=>({heap:performance.memory.usedJSHeapSize,
          ...sim.renderer.info.memory, programs:sim.renderer.info.programs.length})""")

    def shot(label, delay=450):
        page.wait_for_timeout(delay)
        page.screenshot(path=args.output / f"{label}.jpg", type="jpeg", quality=92)
        print("Captured", label, flush=True)

    def sample(label):
        data = ev(MEASURE, args.ms)
        report["samples"][label] = data
        print(f"{label} • {data['fps']:.1f} FPS • {data['p95']:.1f} ms p95", flush=True)

    report["steady"] = memory()
    if not args.reference:
        assert ev("Array.from(sim.climate.options,o=>o.text)") == [
            "Elliott Bay golden hour",
            "Puget Sound sunset",
            "Marine mist",
            "Aurora dusk",
            "Clear afternoon",
        ]
    if not args.bench_only:
        ev(LOCK)
        for name, pose in {**MATCHED, **({} if args.reference else ENVIRONMENT)}.items():
            ev(
                """v=>{window.fixed=v;const [x,y,z,yaw,pitch]=v;
               Object.assign(sim.p,{x,y,z,yaw,pitch,speed:0,vx:0,vy:0,vz:0,grounded:false})}""",
                pose,
            )
            shot(name, 620)
            assert ev(
                """v=>sim.camera.position.distanceTo({x:v[0],y:v[1],z:v[2]})<.001
                && Math.abs(sim.camera.fov-57)<.001""",
                pose,
            ), name
        if not args.reference:
            ev("window.fixed=[-139,188,-302,-.016,-.165];sim.home()")
            key("t")
            shot("puget-sound-sunset")
            key("t")
            shot("marine-mist")
            key("t")
            shot("aurora-dusk")
            key("t")
            shot("clear-afternoon")
            key("t")
        ev("unlock()")
        key("r")
        for label in ("center", "downtown", "bay", "high"):
            if label != "center":
                ev(
                    """v=>{const [x,y,z,yaw,pitch]=v;Object.assign(sim.p,{x,y,z,yaw,pitch})}""",
                    MATCHED[label],
                )
            shot(label + "-chase")
            key("v")
            shot(label + "-helmet")
            key("v")
        if not args.reference:
            key("r")
            key("m")
            page.select_option("#viewpoint", index=1)
            page.click("#visit")
            shot("standing")
            assert ev("sim.p.grounded")
            key("v")
            shot("wrist")
            key("v")
            key("u")
            if linked:
                key("i")
            shot("boots", 720)
            if linked:
                assert ev("sim.suit.model.visible")
                # Reframe the actual inspection camera without a separate studio.
                ev("sim.camera.setViewOffset(1440,900,526,122,388,242.5)")
                shot("helmet-close")
                ev("sim.camera.setViewOffset(1440,900,586,276,268,167.5)")
                shot("plate-close")
                ev("sim.camera.clearViewOffset()")
                key("i")
            key("u")
            key("r")
            key("m")
            page.select_option("#viewpoint", label="North campus skyline")
            page.click("#visit")
            key("y")
            key("]")
            shot("photo")
            assert ev("sim.camera.zoom>1 && !sim.suit?.model.visible && !sim.camera.visible")
            key("y")
            page.wait_for_timeout(110)
            assert ev(
                "sim.camera.zoom===1 && (!sim.suit || sim.suit.model.visible) && sim.camera.visible"
            )
            key("r")
            ev("Object.assign(sim.p,{x:-1470,y:14400,z:850,pitch:-1.47})")
            page.keyboard.down("Shift")
            page.keyboard.down("w")
            page.wait_for_function("sim.p.speed>360")
            shot("dive", 120)
            page.keyboard.up("w")
            page.keyboard.up("Shift")
            key("r")
            ev("""()=>{const v=sim.grid(47.617229,-122.351691)
              const b=sim.buildings.find(b=>Math.hypot(b.x-v.x,b.z-v.z)<1 && b.h>75)
              Object.assign(sim.p,{x:b.x,y:b.base+b.h+21,z:b.z,yaw:0,pitch:-1.48})}""")
            page.wait_for_timeout(450)
            key("2")
            key("Enter")
            page.wait_for_function("sim.buildings.some(b=>b.hp<3)")
            shot("fracture", 74)
            assert ev("sim.buildings.some(b=>b.hp<3)")
            ev("sim.physics.reset()")
            key("1")
            key("r")
    if not args.shots_only:
        for q, name in enumerate(ev("Array.from(sim.pref.options,o=>o.text)")):
            ev("""q=>{sim.home();sim.pref.selectedIndex=q;sim.resize()}""", q)
            page.wait_for_timeout(1250)
            sample(name + " hover")
            if not args.reference and q == 3:
                ev("sim.lens.resize(1,1,false)")
                page.wait_for_timeout(600)
                sample("Ultra without optics")
                ev("sim.resize()")
                page.wait_for_timeout(650)
            page.keyboard.down("w")
            try:
                sample(name + " cruise")
                key("v")
                sample(name + " helmet")
                key("v")
            finally:
                page.keyboard.up("w")
            ev("sim.home()")
        if not args.reference:
            ev("""()=>{sim.pref.selectedIndex=2;sim.resize();Object.assign(sim.p,{
              x:-1330,y:7,z:840,yaw:-1.35,pitch:.03})}""")
            page.wait_for_timeout(1000)
            sample("Realistic bay reflections")
    assert ev("sim.renderer.getContext().getError()===0"), "WebGL error"
    report["end"] = memory()
    (args.output / "results.json").write_text(json.dumps(report, indent=2) + "\n")


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("url", nargs="?", default="http://127.0.0.1:5173/")
    cli.add_argument("--output", type=Path, default=Path("test-results/seattle"))
    cli.add_argument("--reference", action="store_true")
    cli.add_argument(
        "--no-pilot",
        action="store_true",
        help="Isolate the cost of scenery by skipping the local GLB",
    )
    cli.add_argument("--software", action="store_true")
    cli.add_argument("--ms", type=int, default=2200)
    modes = cli.add_mutually_exclusive_group()
    modes.add_argument("--bench-only", action="store_true")
    modes.add_argument("--shots-only", action="store_true")
    args = cli.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    flags = ["--enable-precise-memory-info"]
    flags += ["--enable-unsafe-swiftshader"] if args.software else ["--enable-gpu"]
    if sys.platform == "darwin" and not args.software:
        flags.append("--use-angle=metal")
    errors = []
    with sync_playwright() as api:
        b = api.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"), args=flags)
        page = b.new_page(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
        try:
            run(page, args, b)
        finally:
            b.close()
            for e in errors:
                print(e[:1400], file=sys.stderr)
    assert not errors, f"{len(errors)} browser or shader errors"


if __name__ == "__main__":
    main()
