"""Play a Broad Street encounter using the keyboard in an isolated local session.

    python3 tests/melee.py http://127.0.0.1:5173/ --webgpu
    python3 tests/melee.py http://127.0.0.1:5173/ --manual

Use --manual for the unlinked release configuration. Writes no captures.
"""

import argparse
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
from local_suit import held
from realism import chromium


def exercise(page, manual):
    wait = page.wait_for_function
    key = page.keyboard.press
    ev = page.evaluate
    wait("window.sim?.melee && !document.querySelector('#arrival')", timeout=90000)
    if manual:
        assert not ev("!!sim.suit")
    else:
        wait("!!sim.suit?.state", timeout=30000)
    assert ev("sim.p.grounded")
    with held(page, "w"):
        wait(
            """!document.querySelector('#melee').hidden &&
          sim.pedestrianTargets().some(q=>Math.hypot(q.x-sim.p.x,q.z-sim.p.z)<1.55)""",
            timeout=18000,
        )
    nearby = ev(
        """sim.pedestrianTargets().filter(q =>
        Math.hypot(q.x-sim.p.x,q.z-sim.p.z)<2.4).map(q=>q.id)"""
    )
    print("Reached punching range on foot", nearby, flush=True)
    with held(page, "e"):
        wait("sim.melee.impacts===1", timeout=3000)
        if not manual:
            assert ev("sim.suit.state === 'Punch_R'")
        for k in ["x", "j", "Enter"]:
            key(k)
        assert ev("!sim.reactor.state.locked && !sim.launchers.cooldown")
        key("v")
        wait("sim.melee.impacts===2", timeout=3000)
        if not manual:
            assert ev("sim.suit.state === 'Punch_L' && sim.suit.hands.visible")
        wait("document.querySelector('#melee').dataset.hits==='3'", timeout=3000)
    assert ev("sim.melee.impacts===3 && sim.melee.streak===0")
    assert ev("document.querySelector('#energy').textContent==='100%'")
    assert ev("sim.buildings.every(b => b.hp===3)")
    wait("!sim.melee.busy")
    key("v")
    page.wait_for_timeout(450)
    missing = ev(
        "ids=>ids.filter(id=>!sim.pedestrianTargets().some(t=>t.id===id))", nearby
    )
    assert len(missing) == 1, (nearby, missing)
    wait("id=>sim.pedestrianTargets().some(t=>t.id===id)", arg=missing[0], timeout=6000)
    print("Three hits, helmet switch, knockdown and recovery passed", flush=True)
    key("e")
    wait("!!sim.melee.pose")
    key("p")
    assert ev("!sim.melee.busy && document.querySelector('#melee').hidden")
    key("p")
    with held(page, "x"):
        wait("sim.reactor.state.charging")
        with held(page, "e"):
            assert not ev("sim.melee.busy")
            key("p")
            key("p")
            page.wait_for_timeout(300)
            assert not ev("sim.melee.busy")
    key("r")
    assert ev("sim.melee.impacts===0 && !sim.melee.busy && !sim.reactor.state.locked")
    print("Pause, input conflict and reset passed", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url", nargs="?", default="http://127.0.0.1:5173/")
    parser.add_argument("--manual", action="store_true")
    parser.add_argument("--webgpu", action="store_true")
    args = parser.parse_args()
    url = urlsplit(args.url)
    if url.scheme != "http" or url.hostname not in ("localhost", "127.0.0.1", "::1"):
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
                    errors.append(m.text)
                    if m.type == "error" or "THREE.TSL:" in m.text
                    else None
                ),
            )
            api = "webgpu" if args.webgpu else "webgl"
            query = (
                "qa&start=broad-street-sidewalk&renderer="
                + api
                + ("&manual" if args.manual else "")
            )
            page.goto(url._replace(query=query, fragment="").geturl())
            page.wait_for_function("window.sim?.renderer", timeout=90000)
            assert (
                page.evaluate("!!sim.renderer.backend?.isWebGPUBackend") == args.webgpu
            )
            print("Chromium", browser.version, api, flush=True)
            exercise(page, args.manual)
        finally:
            browser.close()
    assert not errors, errors[:5]


if __name__ == "__main__":
    main()
