"""Exercise the linked suit's four engines with real keyboard input on local Vite.

    python3 tests/vector_flight.py http://127.0.0.1:5173/
    python3 tests/vector_flight.py http://127.0.0.1:5173/ --webgpu

Requires Python Playwright and a linked pilot with dual palms. Uses a fresh
browser profile and writes no images, traces or pilot data.
"""

import argparse
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

from local_suit import held
from realism import chromium


# Inspect one rendered frame at a time. Compare the actual exhaust meshes to
# the moving skeleton and the controller independently on either renderer.
PROBE = """() => {
    const {suit, p, camera} = sim
    const {model, hands, drive} = suit
    const pair = (root, name) => {
        const meshes = root.getObjectsByProperty('name', name)
        if (meshes.length !== 2) throw Error('Expected two ' + name + ' meshes on ' + root.name)
        return meshes
    }
    const jets = [...pair(model, 'Boot exhaust'), ...pair(model, 'Palm exhaust')]
    const vents = pair(hands, 'Palm exhaust')
    const wake = model.getObjectByName('Jet wake')
    const sockets = ['Jet_L','Jet_R','Palm_L','Palm_R'].map(name => model.getObjectByName(name))
    if (!wake || sockets.some(o => !o) || drive.engines.length !== 4 || drive.levels.length !== 4)
        throw Error('Missing wake, socket or engine')
    const v = camera.position.clone(), w = v.clone()
    const axis = mesh => v.set(0,-1,0).transformDirection(mesh.matrixWorld)
    const aligned = (boots, palms = boots) => model.visible && !hands.visible &&
        jets.every((mesh, i) => {
            const e = drive.engines[i], on = i < 2 ? boots : palms
            return mesh.visible === on && e.level === drive.levels[i] &&
                (on ? e.level > .015 && mesh.scale.y > .01 : e.level === 0) &&
                sockets[i].getWorldPosition(v).distanceTo(e.position) < .001 &&
                mesh.getWorldPosition(v).distanceTo(e.position) < .001 &&
                Math.abs(e.axis.length() - 1) < .001 && axis(mesh).dot(e.axis) > .999
        })
    const hover = () => aligned(true) && p.speed === 0 && suit.state === 'Hover' &&
        drive.engines.every(e => e.axis.y < -.89) && drive.retro < .01 && !wake.visible
    const steer = sign => {
        const [left, right, leftPalm, rightPalm] = drive.levels
        return aligned(true) && model.rotation.z * sign > .12 &&
            (left - right) * sign > .1 && (rightPalm - leftPalm) * sign > .045
    }
    const trail = () => {
        if (!wake.visible || !aligned(true)) return false
        const {position, color} = wake.geometry.attributes
        // The first pair of vertices fades in from zero opacity. Look for
        // visible vapor farther downstream, ignoring extra hot flecks.
        return drive.engines.slice(0,2).every(e => {
            let head = false, tail = false
            for (let i=0; i<position.count; i+=2) {
                v.fromBufferAttribute(position,i).lerp(w.fromBufferAttribute(position,i+1),.5)
                    .applyMatrix4(wake.matrixWorld).sub(e.position)
                const distance = v.dot(e.axis)
                const offset = v.addScaledVector(e.axis,-distance).length()
                if (distance > .1 && distance < 1 && offset < .01) head = true
                if (distance > 5 && offset < 1 && color.getW(i) > .01) tail = true
            }
            return head && tail
        })
    }
    const braking = () => {
        if (drive.retro < .55 || suit.state !== 'AirBrake') return false
        const forward = camera.getWorldDirection(w)
        if (hands.visible) return !model.visible && vents.every((vent,i) =>
            vent.visible && camera.worldToLocal(vent.getWorldPosition(v)).distanceTo(suit.muzzles[i]) < .001 &&
            axis(vent).dot(forward) > .85)
        return aligned(true) && drive.engines.slice(2).every(e => e.axis.dot(forward) > .55)
    }
    const firing = () => ['Left','Right'].every(s => camera.getObjectByName(s+' palm pulse').visible)
    const wrist = hands.getObjectByName('Cockpit wrist L')
    const arm = hands.getObjectByName('Cockpit forearm L')
    window.vectorQA = {aligned, hover, steer, trail, braking, firing, vents, wake, wrist, arm}
}"""


def exercise(page):
    key = page.keyboard.press
    wait = page.wait_for_function
    page.evaluate(PROBE)

    def reset():
        key("r")
        wait(
            "sim.p.y === 185 && vectorQA.hover() && sim.suit.drive.retro === 0 && "
            "Math.abs(sim.suit.model.rotation.z) < .001"
        )

    def climb():
        # Leave plenty of clearance for the initial downward viewing angle.
        with held(page, "Shift"), held(page, "Space"):
            wait("sim.p.y > 480")
        wait("sim.p.speed === 0 && sim.suit.drive.retro < .01")

    wait("vectorQA.hover()")
    with held(page, "d"):
        wait("vectorQA.steer(1)")
    reset()
    with held(page, "a"):
        wait("vectorQA.steer(-1)")
    reset()
    print("Moving jet origins, differential thrust and opposite banks passed", flush=True)

    climb()
    with held(page, "Shift"), held(page, "w"):
        wait("sim.p.speed > 235 && vectorQA.trail()")
        with held(page, "b"):
            wait("vectorQA.braking()")
            wait("vectorQA.hover()")
        wait("sim.p.speed > 180 && vectorQA.trail()")
        with held(page, "g"):
            wait("sim.p.speed > 95 && vectorQA.aligned(false) && !vectorQA.wake.visible")
    reset()
    with held(page, "Enter"):
        wait("vectorQA.firing() && vectorQA.aligned(true, false)")
    wait("vectorQA.hover()")
    print("Boost wake, palm counterthrust, freefall cutoff and firing interlock passed", flush=True)

    climb()
    key("v")
    wait("sim.suit.hands.visible && vectorQA.vents.every(v => !v.visible)")
    rest = page.evaluate("vectorQA.arm.position.x")
    with held(page, "d"):
        wait("x => vectorQA.arm.position.x < x - .012", arg=rest)
    wait("sim.p.speed === 0 && sim.suit.drive.retro < .01")
    with held(page, "Shift"), held(page, "w"):
        wait("sim.p.speed > 235")
        with held(page, "b"):
            wait("vectorQA.braking() && vectorQA.wrist.rotation.x > .24")
    key("r")
    wait("sim.suit.hands.visible && vectorQA.vents.every(v => !v.visible)")
    key("v")
    wait("vectorQA.hover()")
    print("Helmet arm inertia, forward wrist vents and reset passed", flush=True)

    key("m")
    page.select_option("#viewpoint", label="Broad Street sidewalk")
    page.click("#visit")
    wait("sim.p.grounded && vectorQA.aligned(false) && !vectorQA.wake.visible")
    key("f")
    wait("!sim.lift.active && !sim.p.grounded && vectorQA.hover()")
    key("Shift+f")
    wait("sim.p.grounded && vectorQA.aligned(false) && !vectorQA.wake.visible")
    reset()
    print("Ground cutoff, takeoff, heavy landing and return to hover passed", flush=True)

    for landing in ("f", "Shift+f"):
        key("m")
        page.select_option("#viewpoint", label="Bay hover")
        page.click("#visit")
        wait("sim.p.y === 1.74 && vectorQA.hover()")
        with held(page, "Shift"), held(page, "d"):
            wait("sim.p.speed > 345")
        key(landing)
        wait("sim.lift.braking && sim.suit.drive.retro > .4")
        # Check intermediate frames as well. Buoyancy can hide an unintended dive.
        wait("sim.p.y < 0 || !sim.lift.active")
        assert page.evaluate("sim.p.y >= 0 && sim.p.y < .0001 && sim.p.speed === 0")
        key("f")
        wait("sim.p.y > 2.44 && !sim.lift.active && vectorQA.hover()")
    reset()
    print("Boost braking, surface touchdown and relaunch passed", flush=True)


def measure(page):
    """Time live browser frames over the bay after warming both views."""
    print("1280x720", page.locator("#quality").input_value(), flush=True)
    for helmet in (False, True):
        if helmet:
            page.keyboard.press("v")
        page.evaluate("Object.assign(sim.p,{x:-1200,y:250,z:-800,yaw:0,pitch:0})")
        page.wait_for_timeout(750)
        with held(page, "w"):
            page.wait_for_function("sim.p.speed >= 61")
            page.evaluate(
                """() => {
                const data = window.runData = {times: [], peak: 0, stop: false}
                function frame(t) {
                    data.times.push(t)
                    data.peak = Math.max(data.peak, sim.p.speed)
                    if (!data.stop) requestAnimationFrame(frame)
                }
                requestAnimationFrame(frame)
            }"""
            )
            page.wait_for_timeout(750)
            with held(page, "Shift"):
                page.wait_for_timeout(1100)
                with held(page, "ArrowRight"):
                    page.wait_for_timeout(520)
                with held(page, "b"):
                    page.wait_for_function("sim.p.speed === 0")
                    page.wait_for_timeout(520)
                    data = page.evaluate(
                        """() => {
                        runData.stop = true
                        const {times,peak} = runData
                        const sorted = times.slice(1).map((v,i) => v-times[i]).sort((a,b)=>a-b)
                        const n = sorted.length
                        return {frames:n, fps:+(1000*n/(times.at(-1)-times[0])).toFixed(1),
                            p95:+sorted[Math.floor(.95*n)].toFixed(1),
                            slowest:+sorted.at(-1).toFixed(1), peak:+peak.toFixed(1)}
                    }"""
                    )
        print("Helmet" if helmet else "Chase", data, flush=True)
        assert data["peak"] > 345
        page.keyboard.press("r")
        page.wait_for_function("sim.p.speed === 0 && sim.p.y === 185")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url", nargs="?", default="http://127.0.0.1:5173/")
    parser.add_argument("--webgpu", action="store_true")
    parser.add_argument(
        "--measure", action="store_true", help="Time a Realistic flight in both views"
    )
    args = parser.parse_args()
    url = urlsplit(args.url)
    if url.hostname not in ("127.0.0.1", "localhost", "::1") or url.scheme != "http":
        parser.error("Use a loopback Vite URL with a linked pilot")
    api = "webgpu" if args.webgpu else "webgl"
    errors = []
    with sync_playwright() as pw:
        browser = chromium(pw, False)
        try:
            width, height = (1280, 720) if args.measure else (1024, 640)
            page = browser.new_page(viewport={"width": width, "height": height})
            if not args.measure:
                page.add_init_script("localStorage.setItem('emerald.settings','[1,5,true]')")
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.on(
                "console",
                lambda m: errors.append(m.text) if m.type in ("warning", "error") else None,
            )
            page.goto(url._replace(query="qa&renderer=" + api, fragment="").geturl())
            page.wait_for_function(
                "window.sim?.suit?.state && !document.querySelector('#arrival')", timeout=90000
            )
            assert page.evaluate("!!sim.renderer.backend?.isWebGPUBackend") == args.webgpu
            print("Chromium", browser.version, api, flush=True)
            exercise(page)
            if args.measure:
                measure(page)
        finally:
            browser.close()
    assert not errors, errors[:5]


if __name__ == "__main__":
    main()
