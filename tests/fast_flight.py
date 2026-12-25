"""Measure the first and repeat Mach passes with the linked local pilot.

    python3 tests/fast_flight.py http://127.0.0.1:5173/ [--webgpu] [--retina] [--ultra] [--long]

No screenshots, fixed frame rate or changes to the user's browser profile.
Use --reference on older revisions without the new camera or lens.
"""

import argparse
import math
from statistics import mean
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

from local_suit import held
from realism import chromium


def visit(page, name):
    page.keyboard.press("m")
    page.select_option("#viewpoint", label=name)
    page.click("#visit")
    page.wait_for_function("!document.querySelector('#panel').open")


def measure(page, label, end_z, reference):
    page.wait_for_timeout(1150)
    page.evaluate(
        """() => {
            const {renderer: r, p} = sim
            window.samples = []
            window.collecting = true
            function sample() {
                if (!collecting) return
                samples.push([performance.now(), p.z, p.speed, r.info.render.triangles,
                    r.info.programs?.length, sim.lens?.strength, r.domElement.width, r.domElement.height])
                requestAnimationFrame(sample)
            }
            requestAnimationFrame(sample)
        }"""
    )
    wait = page.wait_for_function
    with held(page, "Shift"), held(page, "w"):
        wait("end => sim.p.z >= end", arg=end_z, timeout=30000)
        page.keyboard.down("b")
    try:
        wait("sim.p.speed < 0.1")
        frames = page.evaluate("() => { collecting=false; return samples }")
    finally:
        page.keyboard.up("b")

    intervals = [(b[0] - a[0], b[2]) for a, b in zip(frames, frames[1:])]
    times = sorted(t for t, speed in intervals)
    sonic = [t for t, speed in intervals if speed > 350]
    crest = max(f[2] for f in frames)
    assert sonic and len(times) > 10
    p95 = times[math.ceil(len(times) * 0.95) - 1]
    programs = frames[0][4]
    added = max(f[4] for f in frames) - programs if programs else None
    print(
        f"{label} • {crest:.1f} m/s • {1000/mean(times):.1f} FPS • "
        f"{p95:.1f} ms p95 • {times[-1]:.1f} ms worst • "
        f"{sum(t > 50 for t in times)} over 50 ms • "
        f"{mean(f[3] for f in frames):,.0f} triangles/frame"
        + f" • above 350 m/s {1000/mean(sonic):.1f} FPS, {max(sonic):.1f} ms worst"
        + (f" • {added} new programs" if programs else ""),
        flush=True,
    )
    if not reference:
        assert added in (None, 0), "A WebGL shader was compiled in flight"
        assert len({tuple(f[6:]) for f in frames}) == 1, "Changed resolution during measurement"
        assert any(f[2] > 350 and f[5] > 0.35 for f in frames)
        assert frames[-1][5] == 0, "Blur persisted after braking"


def street(page):
    visit(page, "Broad Street sidewalk")
    with held(page, "w"):
        page.wait_for_function("sim.p.grounded && sim.p.speed > 1")
        page.wait_for_timeout(380)
        x, y, pitch, height = page.evaluate(
            """() => {
                const {camera:c, p} = sim
                const v = c.position.clone().set(p.x, p.y, p.z).project(c)
                return [v.x, v.y, c.rotation.x-p.pitch, c.position.y-p.y]
            }"""
        )
        assert -0.4 < x < -0.02 and -0.5 < y < 0, (x, y)
        assert pitch < -0.1 and height > 1, (pitch, height)
    page.keyboard.press("v")
    page.wait_for_function("sim.suit.hands.visible")
    assert page.evaluate("Math.abs(sim.camera.rotation.x - sim.p.pitch) < 0.001")
    page.keyboard.press("v")
    visit(page, "Needle flyby")
    page.evaluate("sim.controls.shake=false")
    with held(page, "Shift"), held(page, "w"):
        page.wait_for_function("sim.p.speed > 350 && sim.p.z > -350")
        assert page.evaluate("sim.lens.strength === 0")
    print("Walking composition, helmet aim and disabled camera motion passed", flush=True)


def run(page, args):
    backend = "webgpu" if args.webgpu else "webgl"
    quality = 3 if args.ultra else 2
    page.add_init_script(
        f"""localStorage.setItem('emerald.settings','[{quality},5,false,0,"sunset",true]')"""
    )
    url = urlsplit(args.url)
    page.goto(url._replace(query=f"qa&start=needle-flyby&renderer={backend}", fragment="").geturl())
    page.wait_for_function(
        "window.sim?.suit?.state && !document.querySelector('#arrival')", timeout=90000
    )
    gpu, w, h, tier, driver = page.evaluate(
        """() => {
            const r = sim.renderer, c = r.domElement, native = !!r.backend?.isWebGPUBackend
            const gl = native ? null : r.getContext()
            const ext = gl?.getExtension('WEBGL_debug_renderer_info')
            return [native, c.width, c.height, sim.pref.value,
              native ? r.backend.device.adapterInfo?.vendor :
              ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)]
        }"""
    )
    print(f"{backend} • {driver} • {tier} • {w} × {h}", flush=True)
    assert gpu == args.webgpu and tier.startswith("Ultra" if args.ultra else "Realistic")
    if not args.reference:
        ratio = (2 if args.retina else 1.5) if args.ultra else (1.35 if args.retina else 1)
        assert (w, h) == (round(1440 * ratio), round(900 * ratio))
    # QA bypasses Play. Give Web Audio the same activation it would receive
    # from Play, before the first timed keypress. This key has no movement.
    page.keyboard.press("ControlRight")
    measure(page, "First flyby", 0, args.reference)
    visit(page, "Needle flyby")
    measure(page, "Repeat", 0, args.reference)
    if args.long:
        visit(page, "Needle flyby")
        page.evaluate("Object.assign(sim.p,{x:75,y:430,z:-1600,yaw:0,pitch:0})")
        measure(page, "4 km crossing", 2400, args.reference)
    if not args.reference:
        street(page)
        if not gpu:
            assert page.evaluate("sim.renderer.getContext().getError()") == 0, "WebGL error"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url", nargs="?", default="http://127.0.0.1:5173/")
    for option in ("webgpu", "retina", "ultra", "reference", "long"):
        parser.add_argument("--" + option, action="store_true")
    args = parser.parse_args()
    url = urlsplit(args.url)
    if url.hostname not in {"localhost", "127.0.0.1", "::1"} or url.scheme != "http":
        parser.error("Use the local Vite server with a linked pilot")
    with sync_playwright() as pw:
        browser = chromium(pw, False)
        failures = []
        try:
            page = browser.new_page(
                viewport={"width": 1440, "height": 900}, device_scale_factor=2 if args.retina else 1
            )
            page.on("pageerror", lambda e: failures.append(str(e)))
            page.on("console", lambda m: failures.append(m.text) if m.type == "error" else None)
            run(page, args)
            assert not failures, failures
        finally:
            browser.close()
