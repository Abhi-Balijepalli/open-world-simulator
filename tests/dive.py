"""Play a dive on a local Vite server using Chromium and real key events.

    python3 tests/dive.py http://127.0.0.1:5173/ --webgpu
    python3 tests/dive.py http://127.0.0.1:5173/ --pilot --captures

The optional screenshots stay in the ignored test-results/local folder.
"""

import argparse
import math
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

from local_suit import held
from realism import chromium


def exercise(page, pilot, output):
    ev, wait, key = page.evaluate, page.wait_for_function, page.keyboard.press

    def capture(name):
        if output:
            page.screenshot(path=output / (name + ".jpg"), type="jpeg", quality=94)

    ev(
        """() => {
        window.mesh = name => sim.scene.getObjectByName(name)
        window.water = mesh("Below the Sound")
        window.inWater = () => sim.camera.layers.test(water.layers) && water.visible &&
          !sim.camera.layers.test(mesh("Dusk sky").layers) && sim.camera.position.y < 0
    }"""
    )
    wait("sim.p.y > 0 && sim.camera.layers.test(mesh('Dusk sky').layers)")
    capture("hover")
    with held(page, "q"):
        wait("inWater() && sim.p.y < -5")
    wait("sim.p.speed === 0")
    start = ev("sim.p.y")
    wait("mesh('Pacific herring').count > 0 && mesh('Wave caustics').map.version > 1")
    wait("document.querySelector('#nearStreet').textContent.includes('below')")
    assert ev("document.querySelector('#poi').hidden && sim.scene.fog.density > .04")
    if pilot:
        wait("mesh('Submerged propwash').visible && sim.suit.model.visible")
    page.wait_for_timeout(550)
    assert start == ev("sim.p.y")
    capture("dive")
    key("v")
    if pilot:
        wait("sim.suit.hands.visible")
    with held(page, "ArrowUp"):
        wait("sim.p.pitch > 1.03")
    capture("surface-light")
    with held(page, "ArrowDown"):
        wait("sim.p.pitch < -.18")
    with held(page, "q"):
        wait("sim.p.y < -20 && sim.p.speed === 0")
    assert ev("!sim.p.grounded && sim.p.y > -22")
    if pilot:
        wait("mesh('Disturbed sediment').visible")
    capture("seafloor")
    key("v")
    with held(page, "ArrowUp"):
        wait("sim.p.pitch > 1.2")
    wait("document.querySelector('#view span').textContent === 'Auto helmet'")
    assert ev("inWater() && sim.camera.position.y > sim.p.y")
    with held(page, "ArrowDown"):
        wait("sim.p.pitch < .02")
    wait("document.querySelector('#view span').textContent === 'Third person'")
    capture("contact")
    with held(page, "Space"):
        wait("sim.p.y > -14")
        capture("rise")
        wait("sim.p.y > 0 && mesh('Surface splash').visible")
    capture("splash")
    wait("!water.visible && sim.camera.layers.test(mesh('Dusk sky').layers)")
    assert ev(
        "!mesh('Submerged propwash').visible && !mesh('Disturbed sediment').visible"
    )
    assert ev("!document.querySelector('#nearStreet').textContent.includes('below')")
    assert ev(
        "sim.scene.fog.density < .01 && !document.querySelector('#hud').classList.contains('diving')"
    )
    print("Contact, trim, cameras, nozzle wash and resurfacing passed", flush=True)

    key("m")
    page.select_option("#viewpoint", label="Elliott Bay dive")
    page.click("#visit")
    wait("inWater() && sim.p.y === -7")
    page.wait_for_timeout(550)
    capture("start")
    with held(page, "d"):
        wait("sim.p.speed > 12")
        frames = ev(
            """() => new Promise(resolve => {
            const values = []
            function sample(now) {
                values.push(now)
                if (now - values[0] > 2400) resolve(values)
                else requestAnimationFrame(sample)
            }
            requestAnimationFrame(sample)
        })"""
        )
    assert ev("inWater() && sim.p.y === -7")
    times = sorted(b - a for a, b in zip(frames, frames[1:]))
    print(
        f"Underwater strafe · {1000 * len(times) / sum(times):.1f} FPS · "
        f"p95 {times[math.ceil(len(times)*.95)-1]:.1f} ms · {len(times)} frames",
        flush=True,
    )
    key("r")
    wait("sim.p.y === 185 && sim.camera.layers.mask === 1 && !water.visible")
    wait("!document.querySelector('#poi').hidden")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url", nargs="?", default="http://127.0.0.1:5173/")
    parser.add_argument("--webgpu", action="store_true")
    parser.add_argument("--pilot", action="store_true")
    parser.add_argument("--captures", action="store_true")
    args = parser.parse_args()
    target = urlsplit(args.url)
    if target.scheme != "http" or target.hostname not in (
        "localhost",
        "127.0.0.1",
        "::1",
    ):
        parser.error("Use a local Vite server")
    api = "webgpu" if args.webgpu else "webgl"
    query = "qa&start=bay-hover&renderer=" + api + ("" if args.pilot else "&manual")
    output = Path("test-results/local/dive") / api if args.captures else None
    issues = []
    with sync_playwright() as pw:
        browser = chromium(pw, False)
        try:
            page = browser.new_page(viewport={"width": 1440, "height": 900})
            page.set_default_timeout(12000)
            page.on("pageerror", lambda e: issues.append(str(e)))
            page.on(
                "console",
                lambda m: (
                    issues.append(m.text) if m.type in ("error", "warning") else None
                ),
            )
            page.goto(target._replace(query=query, fragment="").geturl())
            wait = "window.sim?.p && !document.querySelector('#arrival')"
            page.wait_for_function(
                wait + (" && sim.suit?.state" if args.pilot else ""), timeout=90000
            )
            assert (
                page.evaluate("!!sim.renderer.backend?.isWebGPUBackend") == args.webgpu
            )
            assert page.evaluate("!!sim.suit") == args.pilot
            print(
                "Chromium",
                browser.version,
                api,
                page.evaluate("document.querySelector('#device').textContent"),
                flush=True,
            )
            exercise(page, args.pilot, output)
        finally:
            browser.close()
            if issues:
                print(issues[:3])
    assert not issues


if __name__ == "__main__":
    main()
