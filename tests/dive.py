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


def boundaries(page, pilot, capture):
    ev, wait, key = page.evaluate, page.wait_for_function, page.keyboard.press

    def place(x, y, z, pitch, yaw):
        # Seed a precise contact case. Navigation, scanning and escape
        # still exercise the real controls, collision solver and camera.
        ev(
            """pose => Object.assign(sim.p, pose, {
              grounded:false, vx:0, vy:0, vz:0, ax:0, ay:0, az:0, speed:0
            })""",
            dict(x=x, y=y, z=z, pitch=pitch, yaw=yaw),
        )
        wait("inWater() && Math.abs(sim.camera.position.x-sim.p.x) < .001")

    key("y")
    key("]")
    x, z = ev("[sim.p.x,sim.p.z]")
    with held(page, "w"):
        # Wait for movement in the new view. The pilot still has strafe
        # velocity when Y is pressed between display frames.
        wait(f"Math.hypot(sim.p.x-({x}), sim.p.z-({z})) > 1")
        assert ev("!sim.camera.visible && sim.camera.zoom > 1 && sim.p.speed > 5")
        assert ev(
            """!mesh('Submerged propwash').visible && !mesh('Jet wash on water').visible
            && !mesh('Disturbed sediment').visible && !mesh('Surface splash').visible"""
        )
    key("m")
    page.select_option("#viewpoint", label="Elliott Bay dive")
    page.click("#visit")
    wait("sim.p.y === -7 && sim.p.speed === 0 && inWater()")
    assert ev("!mesh('Submerged propwash').visible && !sim.camera.visible")
    key("y")
    wait("sim.camera.visible && sim.camera.zoom === 1")
    if pilot:
        wait("mesh('Submerged propwash').visible && sim.suit.model.visible")
        key("i")
        wait("sim.controls.orbit !== 0")
    orbit = ev("sim.controls.orbit")
    key("x")
    assert ev("sim.controls.orbit") == orbit
    assert ev(
        """!sim.reactor.state.locked &&
        document.querySelector('#notice').textContent.includes('disabled underwater')"""
    )
    if pilot:
        key("i")
    for quality in (0, 3, 2):
        page.click("#settings")
        page.select_option("#quality", index=quality)
        page.click("#resume")
        wait("inWater() && sim.camera.visible")
    print("Scenic flight, travel, inspection and graphics changes passed", flush=True)

    key("v")
    wait("document.querySelector('#view span').textContent === 'Helmet view'")
    key("3")
    place(-1200, -7, 160, -1.5, -1.35)
    wait("sim.camera.rotation.x < -1.49")
    key("Enter")
    wait("document.querySelector('#notice').textContent.startsWith('Seabed')")
    assert ev("Math.abs(sim.physics.aim(sim.camera).y + 21.97) < .05")
    capture("scan-floor")
    # Before water interception this angle picked up the distant Space Needle.
    place(-1200, -7, 160, 0.095, -1.703)
    wait("sim.camera.rotation.x > .09")
    page.wait_for_timeout(400)
    key("Enter")
    wait("document.querySelector('#notice').textContent.startsWith('Water surface')")
    assert ev("Math.abs(sim.physics.aim(sim.camera).y) < 1e-5")

    # Southern bascule footing at local (0, 38) relative to the channel.
    place(413.985, -7, -4764.099, 1.35, -1.35)
    wait("sim.camera.rotation.x > 1.3")
    assert ev("sim.camera.layers.test(mesh('Submerged foundations').layers)")
    assert ev("sim.physics.use(sim.camera,2) === 'Ballard Bridge • 5.4 m'")
    capture("pier")
    with held(page, "Space"):
        wait("document.querySelector('#notice').textContent.includes('overhead')")
        assert ev(
            """inWater() && !sim.p.grounded && sim.p.vy === 0 &&
            Math.abs(sim.p.y+2.07) < .001 && mesh('Dive light').position.y < -1.05 &&
            sim.physics.use(sim.camera,2) === 'Ballard Bridge • 0.4 m'"""
        )
        capture("overhead")
    # Leave from contact without resetting position, then surface in the channel.
    ev("sim.p.yaw = -5*Math.PI/6; sim.p.pitch = 0")
    with held(page, "w"):
        wait("sim.p.z < -4782")
        assert ev("inWater() && !sim.p.grounded")
    with held(page, "Space"):
        wait("sim.p.y > 1 && !water.visible")
    assert ev("sim.camera.layers.mask === 1 && !sim.p.grounded")
    capture("clear-channel")
    print(
        "Scanner, Ballard Bridge footing, escape and clear channel passed", flush=True
    )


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
    boundaries(page, pilot, capture)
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
