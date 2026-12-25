"""Play the tower approach in an isolated browser, with no saved captures.

    python3 tests/core_beam.py http://127.0.0.1:5173/ --webgpu
    python3 tests/core_beam.py http://127.0.0.1:5173/ --manual

Use --manual to check the no-model fallback. Otherwise a linked pilot is required.
"""

import argparse
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright
from local_suit import held
from realism import chromium


def camera_switches(page, approach, restore, tower):
    key = page.keyboard.press
    wait = page.wait_for_function
    ev = page.evaluate
    # Wait for the camera matrices as well as the orbit control. Inspection
    # faces the helmet, 180 degrees away from the intended tower.
    heading = """() => {
        const {p,camera} = sim
        const d = camera.getWorldDirection(camera.position.clone())
        return d.z * Math.cos(p.yaw) - d.x * Math.sin(p.yaw)
    }"""
    forward = f"({heading})() > .98"
    hit = "i => sim.buildings[i].hp < 3 && !sim.controls.orbit"

    approach()
    wait(forward)
    key("i")
    wait(f"sim.controls.orbit && ({heading})() < -.98")
    key("j")
    wait(hit, arg=tower)
    assert ev("sim.launchers.cooldown > 0 && " + forward)
    restore()

    approach()
    wait(forward)
    key("1")
    key("Enter")
    key("i")
    assert ev("!sim.controls.orbit")
    key("v")
    wait(hit, arg=tower)
    wait("sim.suit.hands.visible && " + forward)
    key("v")
    restore()

    approach()
    wait(forward)
    with held(page, "x"):
        wait("sim.reactor.state.amount > .2")
        key("i")
        key("j")
        key("Enter")
        assert ev("!sim.controls.orbit && !sim.launchers.cooldown && sim.reactor.state.charging")
        key("v")
        wait("sim.suit.hands.visible && " + forward)
    wait(hit, arg=tower)
    assert ev("sim.reactor.state.power > 0 && sim.reactor.source.distanceTo(sim.suit.emitter)<.001")
    key("v")
    wait("sim.suit.model.visible && " + forward)
    restore()
    print("Inspection, helmet changes and competing attacks kept the tower in front", flush=True)


def exercise(page, manual):
    key = page.keyboard.press
    wait = page.wait_for_function
    ev = page.evaluate

    def ready():
        wait("window.sim?.reactor && !document.querySelector('#arrival')", timeout=90000)
        if manual:
            assert not ev("!!sim.suit")
        else:
            wait("!!sim.suit?.state", timeout=30000)
        assert ev("document.querySelector('#viewpoint').value") == "Tower approach"

    def restore():
        key("p")
        page.click("#reset")
        wait("!sim.reactor.state.locked && sim.buildings.every(b=>b.hp===3)")
        assert ev("!sim.scene.getObjectByName('Fractured exterior')")

    def approach():
        key("m")
        page.select_option("#viewpoint", label="Tower approach")
        page.click("#visit")
        wait("Math.abs(sim.p.x + 207.46)<0.1")

    ready()
    with held(page, "x"):
        wait("sim.reactor.state.amount > 0.25")
        key("Enter")
        assert ev("sim.reactor.state.locked && !document.querySelector('#coreGauge').hidden")
        key("p")
        assert ev("!sim.reactor.state.charging")
    key("p")
    with held(page, "x"):
        wait("sim.reactor.state.amount > 0.15")
        ev("window.dispatchEvent(new Event('blur'))")
    wait("!sim.reactor.state.charging && sim.reactor.shoulder < 0.1")
    assert ev(
        """sim.buildings.every(b=>b.hp===3) && !sim.reactor.state.power &&
              document.querySelector('#energy').innerText==='100%'"""
    )
    print("Pause, focus loss and competing palm input passed", flush=True)
    key("v")
    with held(page, "x"):
        wait("sim.reactor.state.amount > 0.28")
    wait("sim.reactor.state.power > 0 && sim.scene.getObjectByName('Reactor beam').visible")
    assert ev(
        """sim.reactor.state.power < 0.8 && !sim.scene.getObjectByName('Core bloom').visible &&
            document.querySelector('#coreGauge').hidden"""
    )
    damaged = ev("sim.buildings.findIndex(b => b.hp<3 && b.hp>0)")
    assert damaged >= 0
    assert ev("sim.buildings.filter(b=>b.hp<3).length === 1")
    if not manual:
        assert ev("sim.suit.hands.visible && sim.reactor.source.distanceTo(sim.suit.emitter)<0.001")
    key("v")
    restore()
    approach()
    print("Helmet shot, local fracture and repair passed", flush=True)
    wait("sim.reactor.shoulder===0 && sim.p.speed===0")
    ev(
        """() => {
        const samples = window.samples = []
        function frame(t) {
          samples.push(t)
          if (sim.reactor.state.age < 5 || !sim.reactor.state.power) requestAnimationFrame(frame)
        }
        requestAnimationFrame(frame)
    }"""
    )
    with held(page, "x"):
        wait("sim.reactor.state.amount === 1")
        assert ev(
            """sim.reactor.shoulder>.95 && document.querySelector('#coreGauge').classList.contains('charged')
                  && document.querySelector('#energy').innerText==='100%'"""
        )
        if not manual:
            assert ev(
                """sim.suit.model.visible && sim.reactor.source.distanceTo(sim.suit.emitter)<0.001"""
            )
    wait("sim.reactor.state.power === 1 && sim.scene.getObjectByName('Reactor beam').visible")
    assert ev("i=>sim.buildings[i].hp===0", damaged)
    assert ev(
        """sim.reactor.source.distanceTo(sim.reactor.end)<150 &&
              parseInt(document.querySelector('#energy').textContent)<50"""
    )
    wait("sim.p.x > -207 && sim.reactor.state.age>0.4")
    key("x")
    assert ev("!sim.reactor.state.charging")
    wait("sim.reactor.state.age>=2")
    assert ev("sim.reactor.shoulder > .95 && document.querySelector('#aim.braced') !== null")
    wait("sim.reactor.state.age>=5")
    assert ev(
        """sim.reactor.shoulder < .01 && !document.querySelector('#aim.braced') &&
       !sim.scene.getObjectByName('Reactor discharge').visible &&
       sim.scene.getObjectByName('Impact spill').intensity===0 &&
       !Array.isArray(sim.scene.getObjectByName('Fractured exterior').material)"""
    )
    perf = ev(
        """() => {
        const sorted=samples.slice(1).map((t,i)=>t-samples[i]).sort((a,b)=>a-b)
        return {fps:Math.round(1000*sorted.length/(samples.at(-1)-samples[0])),
            frames:sorted.length,p95:+sorted[Math.floor(.95*sorted.length)].toFixed(1),
            slowest:+sorted.at(-1).toFixed(1)}
    }"""
    )
    print("Charge, recoil and collapse passed", perf, flush=True)
    key("r")
    assert ev("i=>sim.buildings[i].hp===0", damaged)
    page.reload()
    ready()
    assert ev("i=>sim.buildings[i].hp===0", damaged)
    restore()
    print("Persistent rubble, reload and restoration passed", flush=True)
    if not manual:
        camera_switches(page, approach, restore, damaged)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url", nargs="?", default="http://127.0.0.1:5173/")
    parser.add_argument("--webgpu", action="store_true")
    parser.add_argument("--manual", action="store_true")
    args = parser.parse_args()
    url = urlsplit(args.url)
    if url.hostname not in ("127.0.0.1", "localhost", "::1") or url.scheme != "http":
        parser.error("Use a local Vite server")
    errors = []
    with sync_playwright() as pw:
        browser = chromium(pw, False)
        try:
            page = browser.new_page(viewport={"width": 1280, "height": 720})
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.on(
                "console",
                lambda m: (
                    errors.append(m.text) if m.type == "error" or "THREE.TSL:" in m.text else None
                ),
            )
            api = "webgpu" if args.webgpu else "webgl"
            query = "qa&start=tower-approach&renderer=" + api + ("&manual" if args.manual else "")
            page.goto(url._replace(query=query, fragment="").geturl())
            page.wait_for_function("window.sim?.reactor", timeout=90000)
            assert page.evaluate("!!sim.renderer.backend?.isWebGPUBackend") == args.webgpu
            print(
                "Chromium",
                browser.version,
                api,
                "1280x720",
                page.locator("#quality").input_value(),
                flush=True,
            )
            exercise(page, args.manual)
        finally:
            browser.close()
    assert not errors, errors[:5]


if __name__ == "__main__":
    main()
