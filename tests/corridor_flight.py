"""Fly Broad Street, dive, land, walk, fracture a roof, reload and repair it.

    python tests/corridor_flight.py [http://127.0.0.1:5173/] [--screenshots DIR]

Run with Python Playwright and Vite's dev server. Set CHROMIUM_PATH if needed.
The test uses a fresh browser context. The dev-only ?qa hook aims the pilot
and positions two isolated fixtures. Keyboard controls drive the actual flight.
"""

import argparse
from contextlib import contextmanager
from math import ceil
import os
from pathlib import Path
import sys

from playwright.sync_api import Page, expect, sync_playwright


@contextmanager
def held(page: Page, *keys: str):
    for key in keys:
        page.keyboard.down(key)
    try:
        yield
    finally:
        for key in reversed(keys):
            page.keyboard.up(key)


@contextmanager
def profile(page: Page, label: str):
    """Measure animation frame intervals during actual inputs. Exclude captures."""
    page.evaluate("""() => {
        window.samples = []
        function sample(now) {
            samples.push(now)
            window.request = requestAnimationFrame(sample)
        }
        window.request = requestAnimationFrame(sample)
    }""")
    yield
    times = page.evaluate("() => { cancelAnimationFrame(window.request); return samples }")
    durations = sorted(b - a for a, b in zip(times, times[1:]))
    assert durations, "No animation frames"
    fps = 1000 * len(durations) / sum(durations)
    p95 = durations[ceil(len(durations) * 0.95) - 1]
    print(f"{label} • {len(durations)} intervals • {fps:.1f} FPS • {p95:.1f} ms p95")


def ready(page: Page):
    page.wait_for_function(
        "window.sim?.p && !document.querySelector('#arrival') && document.querySelector('#alt').textContent",
        timeout=90000,
    )
    assert page.evaluate("!sim.renderer.getContext().isContextLost()")


def exercise(page: Page, output: Path | None):
    key = page.keyboard.press
    wait = page.wait_for_function
    evaluate = page.evaluate

    def capture(name: str):
        if output:
            page.screenshot(path=str(output / f"{name}.png"))

    def brake():
        with held(page, "b"):
            wait("sim.p.speed === 0")

    home = evaluate("({...sim.p})")
    capture("seattle-center")
    key("m")
    page.locator("#streetSearch").fill("BROAD ST")
    page.locator("#streetGo").click()
    expect(page.locator("#poi")).to_contain_text("BROAD ST")

    # Aim from home past the Needle to the northeastern leg of Broad Street.
    # Allow about 70 metres for the boosted stop before John Street.
    evaluate("""() => {
        const p = sim.p, end = sim.grid(47.619742, -122.34886)
        p.yaw = Math.atan2(p.x - end.x, end.z - p.z)
        p.pitch = -0.155
    }""")
    with profile(page, "Seattle Center to Broad Street"):
        with held(page, "Shift", "w"):
            wait("sim.p.z > 0")
        brake()
    expect(page.locator("#nearStreet")).to_have_text("BROAD ST")
    evaluate("""() => {
        const p = sim.p, end = sim.grid(47.615032, -122.354878)
        p.yaw = Math.atan2(p.x - end.x, end.z - p.z)
        p.pitch = -0.085
    }""")
    wait("Math.abs(sim.camera.rotation.y - (Math.PI - sim.p.yaw)) < 0.01")
    capture("broad-street")

    with profile(page, "Broad Street to Elliott Bay with camera change"):
        with held(page, "Shift", "w"):
            wait("sim.p.x < -180")
            key("v")
            wait("sim.p.x < -1000")
        brake()
    expect(page.locator("#district")).to_have_text("Elliott Bay")
    assert evaluate("sim.p.y > 10 && sim.camera.position.x === sim.p.x")
    capture("bay-helmet")

    with profile(page, "Water entry and resurfacing"):
        with held(page, "Shift", "q"):
            wait("sim.p.y < -4")
        expect(page.locator("#altLabel")).to_have_text("DEPTH")
        assert evaluate("sim.camera.position.y < 0")
        with held(page, "Space"):
            wait("sim.p.y > 2")
        brake()
    expect(page.locator("#altLabel")).to_have_text("ALT")

    # A shallow, stationary immersion should rise to a stable surface on its own.
    evaluate("sim.p.y = -0.3")
    wait("sim.p.y < 0 && sim.camera.position.y < 0")
    wait("sim.p.y === 0 && sim.camera.position.y > 0")
    expect(page.locator("#altLabel")).to_have_text("ALT")
    page.set_viewport_size({"width": 740, "height": 520})
    for mode in ("helmet", "chase"):
        for label in ("alt", "spd"):
            expect(page.locator(f"#{label}")).to_be_in_viewport()
        capture(f"compact-{mode}")
        if mode == "helmet":
            key("v")
    page.set_viewport_size({"width": 1440, "height": 900})
    key("r")
    assert evaluate("[sim.p.x, sim.p.y, sim.p.z]") == [home[k] for k in "xyz"]

    # The tall building part beside Broad Street sits above a shorter podium.
    # Start two metres above the deck so a gentle touchdown leaves it intact.
    roof = evaluate("""() => {
        const q = sim.grid(47.617229, -122.351691)
        const index = sim.buildings.findIndex(b => Math.hypot(b.x-q.x, b.z-q.z) < 1 && b.h > 75)
        if (index < 0) throw Error('Broad Street roof missing')
        const {x, z, h, base} = sim.buildings[index]
        Object.assign(sim.p, {x, z, y: h + base + 3, yaw: 0, pitch: -0.1})
        return {index, z, y: h + base}
    }""")
    hp = f"sim.buildings[{roof['index']}].hp"
    with held(page, "q"):
        wait("sim.p.grounded")
    assert abs(evaluate("sim.p.y") - roof["y"] - 1.02) < 0.01
    with held(page, "w"):
        wait("z => sim.p.z > z + 1", arg=roof["z"])
    brake()
    assert evaluate("sim.p.grounded") and evaluate(hp) == 3
    capture("roof")
    with held(page, "Space"):
        wait("y => sim.p.y > y + 15", arg=roof["y"])
    brake()
    evaluate("sim.p.pitch = -1.48")
    wait("sim.camera.rotation.x < -1.45")
    key("2")
    with profile(page, "Impact and debris"):
        key("Enter")
        wait(f"{hp} < 3")
        page.wait_for_timeout(1000)
    capture("impact")
    key("r")
    saved = evaluate(hp)
    assert saved < 3
    page.reload()
    ready(page)
    assert evaluate(hp) == saved, "Damage did not survive reload"
    key("p")
    page.locator("#reset").click()
    wait("sim.buildings.every(b => b.hp === 3)")
    page.reload()
    ready(page)
    assert evaluate("sim.buildings.every(b => b.hp === 3)"), "Repair did not survive reload"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url", nargs="?", default="http://127.0.0.1:5173/")
    parser.add_argument("--screenshots", type=Path)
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
            page = browser.new_page(viewport={"width": 1440, "height": 900})
            page.on("pageerror", lambda exc: errors.append(str(exc)))
            page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
            page.goto(args.url.rstrip("/") + "/?qa")
            ready(page)
            gpu = page.evaluate("""() => {
                const gl = sim.renderer.getContext()
                const ext = gl.getExtension('WEBGL_debug_renderer_info')
                return gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER)
            }""")
            print(f"Chromium {browser.version} • {gpu} • 1440 × 900")
            exercise(page, args.screenshots)
        finally:
            browser.close()
            for error in errors:
                print(error, file=sys.stderr)
    assert not errors, "Browser logged errors"
    print("Corridor flight, rooftop walk and persistent damage/repair passed")


if __name__ == "__main__":
    main()
