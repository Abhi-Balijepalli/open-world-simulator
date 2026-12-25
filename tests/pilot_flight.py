"""Exercise the linked pilot in an isolated browser profile. No captures or files.

    python3 tests/pilot_flight.py http://127.0.0.1:5173/
    python3 tests/pilot_flight.py http://127.0.0.1:5173/ --webgpu

Requires local Vite and the optional pilot with dual palms and shoulder pods.
Run tests/local_suit.py separately for picker, clip and walking coverage.
"""

import argparse
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

from local_suit import held
from realism import chromium


def exercise(page):
    key = page.keyboard.press
    wait = page.wait_for_function
    ev = page.evaluate

    def visit(name):
        key("m")
        page.select_option("#viewpoint", label=name)
        page.click("#visit")

    # Measure the two world-space nozzle origins and axes after scene updates.
    # The same samples work for a GLSL plume and the native node material.
    ev(
        """() => {
        const {suit, camera, p} = sim
        const boots = suit.model.getObjectsByProperty("name", "Boot exhaust")
        const spots = suit.model.getObjectsByProperty("name", "Exhaust spill")
        if (boots.length !== 2 || spots.length !== 2) throw Error("Missing boot effects")
        const v = camera.position.clone()
        window.nozzles = (min, spill, forward = false) => suit.model.visible &&
          spots.every(s => s.visible === spill) && boots.every((mesh, i) => {
            if (mesh.getWorldPosition(v).distanceTo(suit.feet[i]) > .001) return false
            if (!min) return !mesh.visible
            if (!mesh.visible || mesh.scale.y < min) return false
            v.set(0, -1, 0).transformDirection(mesh.matrixWorld)
            return forward ? -(v.x*p.vx + v.y*p.vy + v.z*p.vz) > .99*p.speed : v.y < -.99
          })
        window.pulses = () => ["Left", "Right"].every((side, i) => {
          const beam = camera.getObjectByName(side + " palm pulse")
          if (!beam.visible) return false
          const aim = document.getElementById("aim").getBoundingClientRect()
          const y = aim.top + aim.height / 2
          if (Math.abs(y / innerHeight - (suit.hands.visible ? .5 : .39)) > .001) return false
          v.set(0,0,.5).applyMatrix4(beam.matrix).applyMatrix4(camera.projectionMatrix)
          if (Math.abs((1-v.y)*innerHeight/2 - y) > 1 || Math.abs(v.x*innerWidth/2) > 1) return false
          const origin = suit.hands.visible ? suit.muzzles[i] :
            camera.worldToLocal(suit.palms[i].clone())
          return v.set(0,0,-.5).applyMatrix4(beam.matrix).distanceTo(origin) < .001
        })
    }"""
    )
    wait("sim.suit.state === 'Hover' && nozzles(.7,false)")
    with held(page, "g"):
        wait("sim.p.vy < -6 && nozzles(0,false)")
        with held(page, "b"):
            wait("sim.p.speed === 0 && sim.suit.state === 'Hover' && nozzles(.7,false)")
    key("r")
    with held(page, "w"):
        wait("sim.p.speed > 60 && nozzles(1.2,false,true)")
        with held(page, "Shift"):
            wait("sim.p.speed > 200 && sim.suit.state === 'Boost' && nozzles(2,false,true)")
    with held(page, "b"):
        wait("sim.suit.state === 'AirBrake'")
        wait("sim.p.speed === 0 && sim.suit.state === 'Hover'")
    print("Freefall, braking, cruise and boost passed", flush=True)

    key("r")
    key("Enter")
    wait("sim.suit.state === 'DualFire' && pulses()")
    key("v")
    wait("sim.suit.state === 'Hover' && sim.suit.hands.visible")
    key("2")
    key("Enter")
    wait("sim.suit.state === 'DualFire' && pulses()")
    key("r")
    # Compare distances from the stationary helmet before switching back
    # to the chase camera, which eases away from the pilot over several frames.
    wait("sim.suit.state === 'Hover' && sim.suit.hands.visible")
    key("3")
    key("Enter")
    wait("document.getElementById('notice').textContent === sim.physics.use(sim.camera,2)")
    assert ev("document.getElementById('energy').textContent === '100%'")
    key("v")
    wait("sim.suit.model.visible")
    key("j")
    wait(
        """['R','L'].every(s => sim.scene.getObjectByName('Shoulder jet '+s).visible &&
        sim.scene.getObjectByName('Shoulder plume '+s).visible)"""
    )
    key("r")
    wait(
        """!sim.launchers.cooldown && ['R','L'].every(s =>
        !sim.scene.getObjectByName('Shoulder jet '+s).visible &&
        !sim.scene.getObjectByName('Shoulder plume '+s).visible)"""
    )
    print("Chase and helmet beam origins, aim, scanner, shoulder launch and reset passed", flush=True)

    visit("Broad Street sidewalk")
    wait("sim.p.grounded && nozzles(0,false)")
    key("f")
    wait("!sim.lift.active && sim.suit.state === 'Hover' && nozzles(.7,true)")
    key("Shift+f")
    wait("sim.p.grounded && sim.suit.state === 'HardLand'")
    wait("sim.suit.state === 'Idle' && nozzles(0,false)")
    visit("Needle observation deck")
    wait("sim.p.grounded && sim.p.y > 199")
    floor = ev("sim.p.y")
    with held(page, "w"):
        wait("sim.p.z > 16.6 && sim.p.speed < .5")
        assert ev("sim.p.z < 17.3 && sim.p.grounded")
        assert abs(ev("sim.p.y") - floor) < 0.01
    print("Boot light on paving, heavy landing and observation glass passed", flush=True)

    visit("Elliott Bay")
    key("f")
    wait("!sim.lift.active && sim.p.y >= 0 && sim.p.y < .001")
    with held(page, "q"):
        wait("sim.p.y < -4")
        with held(page, "g"):
            wait("sim.p.y < -9 && sim.suit.state === 'Hover' && nozzles(.3,false)")
    with held(page, "w"):
        wait("sim.p.speed > 12 && sim.suit.state === 'Fly' && nozzles(.5,false,true)")
    with held(page, "Space"):
        wait("sim.p.y > 4 && sim.camera.position.y > 0 && nozzles(.7,false)")
    key("r")
    # Seed the final 50 m to exercise the cap without a minute-long ascent.
    ev("sim.p.y = 17950")
    with held(page, "Shift"), held(page, "Space"):
        wait("sim.p.y === 18000 && sim.p.vy === 0 && nozzles(.85,false)")
    assert ev("!sim.scene.getObjectByName('Street signs').visible")
    key("r")
    wait("sim.p.y === 185 && sim.p.speed === 0 && sim.suit.state === 'Hover'")
    wait("sim.scene.getObjectByName('Street signs').visible")
    print("Waterline, submerged controls, surfacing and 18 km ceiling passed", flush=True)

    visit("Broad Street sidewalk")
    wait("sim.p.grounded && sim.suit.model.visible")
    with held(page, "ArrowUp"):
        wait("sim.p.pitch > 1.17")
    wait(
        "sim.suit.hands.visible && document.querySelector('#view span').textContent === 'Auto helmet'"
    )
    assert ev("Math.abs(sim.camera.position.y - sim.p.y - .64) < .001")
    assert ev("document.querySelector('#hud').classList.contains('first')")
    with held(page, "ArrowDown"):
        wait("sim.p.pitch < .15")
    wait(
        "sim.suit.model.visible && document.querySelector('#view span').textContent === 'Third person'"
    )

    # Dragging without pointer lock permission must still turn the pilot.
    # Releasing the mouse must not trigger a shot or try to lock the cursor.
    yaw, pitch = ev("[sim.p.yaw,sim.p.pitch]")
    page.mouse.move(350, 220)
    page.mouse.down()
    page.mouse.move(460, 260, steps=8)
    page.mouse.up()
    page.mouse.move(280, 220)
    assert abs(ev("sim.p.yaw") - yaw - 0.22) < 0.001
    assert abs(ev("sim.p.pitch") - pitch + 0.08) < 0.001
    assert ev("!document.pointerLockElement && !sim.launchers.cooldown")
    assert ev("!document.querySelector('#notice').textContent.includes('Drag or use arrows')")
    key("y")
    key("]")
    wait("sim.camera.zoom > 1 && document.querySelector('#hud').hidden")
    key("r")
    wait(
        "sim.camera.zoom === 1 && sim.suit.model.visible && !document.querySelector('#hud').hidden"
    )
    print("Camera clearance, drag aiming and recovery from photo mode passed", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url", nargs="?", default="http://127.0.0.1:5173/")
    parser.add_argument("--webgpu", action="store_true")
    args = parser.parse_args()
    url = urlsplit(args.url)
    if url.hostname not in ("127.0.0.1", "localhost", "::1") or url.scheme != "http":
        parser.error("Use a local Vite server with a linked pilot")
    errors = []
    with sync_playwright() as pw:
        browser = chromium(pw, False)
        try:
            page = browser.new_page(viewport={"width": 1024, "height": 640})
            page.add_init_script("localStorage.setItem('emerald.settings','[1,5,true]')")
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.on(
                "console",
                lambda m: (
                    errors.append(m.text) if m.type == "error" or "THREE.TSL:" in m.text else None
                ),
            )
            api = "webgpu" if args.webgpu else "webgl"
            page.goto(url._replace(query="qa&renderer=" + api, fragment="").geturl())
            page.wait_for_function("window.sim?.suit?.state", timeout=60000)
            assert page.evaluate("!!sim.renderer.backend?.isWebGPUBackend") == args.webgpu
            print("Chromium", browser.version, api, flush=True)
            exercise(page)
        finally:
            browser.close()
    assert not errors, errors[:5]


if __name__ == "__main__":
    main()
