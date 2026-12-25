"""Visit the Space Needle, walk to the glass, take off and fly over Broad Street.

Run with Python Playwright and the Vite development server.
    python tests/needle_flight.py http://127.0.0.1:5173/ --screenshots test-results/needle
"""

import argparse
import os
from pathlib import Path
import sys

from playwright.sync_api import expect, sync_playwright

from browser import check_world as check_gl


def check_world(page):
    if page.evaluate("!sim.renderer.backend?.isWebGPUBackend"):
        return check_gl(page)
    page.wait_for_function(
        """() => {
        const rendered = sim.renderer.info.render
        return rendered.drawCalls > 10 && rendered.triangles > 1000
    }"""
    )


def exercise(page, output):
    page.wait_for_function("window.sim && document.querySelector('#alt').textContent")
    assert page.evaluate("sim.pref.selectedIndex") == 2
    key = page.keyboard.press

    def visit(name):
        key("m")
        page.get_by_label("Start from").select_option(label=name)
        page.get_by_role("button", name="Go there").click()
        expect(page.locator("#panel")).to_be_hidden()
        check_world(page)

    def sample(name, scenic):
        # Exclude warm-up, resizing and screenshots from the timing window.
        page.wait_for_timeout(600)
        result = page.evaluate(
            """async () => {
            const canvas = sim.renderer.domElement, times = []
            for (let i = 0; i <= 90; i++) {
                await new Promise(requestAnimationFrame)
                times.push(performance.now())
            }
            const intervals = times.slice(1).map((t,i) => t-times[i]).sort((a,b) => a-b)
            return [[canvas.width,canvas.height], 90000/(times[90]-times[0]), intervals[85]]
        }"""
        )
        size, fps, p95 = result
        print(f"{name} • {size} • {fps:.1f} FPS • {p95:.1f} ms p95", flush=True)
        assert size == ([2880, 1800] if scenic else [1944, 1215])
        if scenic and output:
            page.screenshot(path=output / (name + ".jpg"), type="jpeg", quality=94)

    def scenic(name):
        key("y")
        expect(page.locator("#hud")).to_be_hidden()
        sample(name, True)
        if name == "crown":
            key("]")
            key("]")
            assert page.evaluate("sim.camera.zoom > 1.4")
            check_world(page)
            if output:
                page.screenshot(path=output / "terrace.jpg", type="jpeg", quality=94)
        key("y")
        expect(page.locator("#hud")).to_be_visible()
        assert page.evaluate("sim.camera.zoom === 1 && sim.renderer.domElement.width === 1944")

    sample("Seattle Center", False)
    visit("Space Needle crown")
    scenic("crown")
    visit("Needle observation deck")
    page.wait_for_function("sim.p.grounded && sim.p.y > 199")
    floor = page.evaluate("sim.p.y")
    scenic("skyline")
    page.keyboard.down("w")
    page.wait_for_function("sim.p.z > 16.6")
    page.wait_for_timeout(600)
    page.keyboard.up("w")
    p = page.evaluate("sim.p")
    assert p["z"] < 17.3 and p["grounded"] and abs(p["y"] - floor) < 0.01
    page.keyboard.down("Space")
    page.wait_for_function("sim.p.y > 206 && !sim.p.grounded")
    page.keyboard.up("Space")
    visit("Broad Street crossing")
    assert page.evaluate("sim.p.grounded")
    scenic("crosswalk")
    visit("Broad Street low pass")
    assert not page.evaluate("sim.p.grounded")
    sample("Broad Street", False)
    scenic("road")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url", nargs="?", default="http://127.0.0.1:5173")
    parser.add_argument("--screenshots", type=Path)
    parser.add_argument("--webgpu", action="store_true")
    args = parser.parse_args()
    if args.screenshots:
        args.screenshots.mkdir(parents=True, exist_ok=True)
    flags = ["--enable-gpu"]
    if sys.platform == "darwin":
        flags.append("--use-angle=metal")
    errors = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"), args=flags)
        try:
            page = browser.new_page(viewport={"width": 1440, "height": 900}, device_scale_factor=2)
            page.on("pageerror", lambda exc: errors.append(str(exc)))
            page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
            suffix = "&renderer=webgpu" if args.webgpu else ""
            page.goto(args.url.rstrip("/") + "/?qa&manual" + suffix)
            page.wait_for_function("window.sim?.renderer", timeout=90000)
            if args.webgpu:
                assert page.evaluate("sim.renderer.backend?.isWebGPUBackend")
                gpu = page.evaluate("sim.renderer.backend.device.adapterInfo.vendor + ' WebGPU'")
            else:
                gpu = page.evaluate(
                    """() => {
                    const gl = sim.renderer.getContext()
                    const ext = gl.getExtension('WEBGL_debug_renderer_info')
                    return gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER)
                }"""
                )
            print(f"Chromium {browser.version} • {gpu}", flush=True)
            exercise(page, args.screenshots)
        finally:
            browser.close()
            for error in errors:
                print(error[:600], file=sys.stderr)
    assert not errors, "Browser reported errors"
    print("Scenic camera, terrace walk, takeoff and street views passed")


if __name__ == "__main__":
    main()
