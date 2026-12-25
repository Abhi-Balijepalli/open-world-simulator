"""Opt-in animation and character QA for a private Delta GLB on local Vite.

    python3 tests/local_suit.py [http://127.0.0.1:5173/] [--file /path/to/pack.glb] [--manual] [--webgpu]

Defaults to .tools/local-suits/DeltaPilot.glb. When the server links a
pack, the test checks automatic activation and live reload. Pass --manual to
start without a character, fly, then choose the GLB through the file input.

Uses Python Playwright, an isolated profile and CHROMIUM_PATH or Playwright's
Chromium. Reads motion names from the source GLB. Writes no captures or assets.
"""

import argparse
from contextlib import contextmanager
import json
import os
from pathlib import Path
import struct
import sys
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import Page, expect, sync_playwright


DEFAULT = Path(__file__).resolve().parents[1] / ".tools/local-suits/DeltaPilot.glb"


def motions(path: Path) -> list[str]:
    with path.open("rb") as glb:
        magic, version, size, length, chunk = struct.unpack("<4sIII4s", glb.read(20))
        assert (magic, version, chunk) == (b"glTF", 2, b"JSON") and length <= size - 20
        names = [clip["name"] for clip in json.loads(glb.read(length))["animations"]]
    assert len(set(names)) == len(names), "Duplicate source motion names"
    required = {"Idle", "Walk", "Run", "Takeoff", "Hover", "Fly", "Boost", "AirBrake"}
    required.add("DualFire" if "DualFire" in names else "Fire_R")
    assert required.issubset(names), f"Missing gameplay motions {required.difference(names)}"
    return names


@contextmanager
def held(page: Page, key: str):
    page.keyboard.down(key)
    try:
        yield
    finally:
        page.keyboard.up(key)


def check_views(page: Page):
    key = page.keyboard.press
    wait = page.wait_for_function
    hud = page.locator("#hud")
    wait("sim.suit.model.visible && !sim.suit.hands.visible")
    key("i")
    wait("sim.controls.orbit && sim.suit.model.visible && sim.camera.position.z > sim.p.z")
    key("v")
    wait("!sim.controls.orbit && !sim.suit.model.visible && sim.suit.hands.visible")
    expect(page.locator("#view span")).to_have_text("Helmet view")
    assert page.evaluate(
        """!!sim.suit.hands.getObjectByName('WristComputer') &&
        sim.suit.hands.parent === sim.camera && sim.suit === sim.personal.active()"""
    )
    key("u")
    expect(hud).to_be_hidden()
    key("u")
    expect(hud).to_be_visible()
    key("y")
    wait("!sim.suit.model.visible && !sim.suit.hands.visible && !sim.camera.visible")
    expect(hud).to_be_hidden()
    key("y")
    wait("sim.suit.hands.visible && sim.camera.visible")
    expect(hud).to_be_visible()
    key("v")
    wait("sim.suit.model.visible && !sim.suit.hands.visible")
    print("Inspect, helmet, HUD and scenic camera passed", flush=True)


def boot_clearance(page: Page) -> float:
    """Sample animated world-space vertices and the actual contact elevation."""
    return page.evaluate("""() => {
      const {p,suit,pavementHeight}=sim
      const v=suit.model.position.clone()
      let low=Infinity
      suit.model.traverse(m=>{
        if (!m.isSkinnedMesh) return
        m.skeleton.update()
        for(let i=0;i<m.geometry.attributes.position.count;i++){
          m.getVertexPosition(i,v).applyMatrix4(m.matrixWorld)
          low=Math.min(low,v.y)
        }
      })
      return low-pavementHeight(p.x,p.z)
    }""")


def check_flight_toggle(page: Page):
    """Check flight mode from street level and sample the floor throughout descent."""
    floor_offset = page.evaluate("sim.p.y - sim.pavementHeight(sim.p.x, sim.p.z)")
    for airborne in [True, False]:
        page.keyboard.press("f")
        page.wait_for_function(
            """([floorOffset, airborne]) => {
                const {p, suit, pavementHeight} = sim
                const height = p.y - pavementHeight(p.x, p.z) - floorOffset
                if (height < -0.015) throw Error('Pavement penetration in meters ' + (-height))
                return airborne
                    ? !p.grounded && height > 0.3 && Math.abs(p.vy) < 0.25 && suit.state === 'Hover'
                    : p.grounded && Math.abs(height) < 0.015 && suit.state === 'Idle'
            }""",
            arg=[floor_offset, airborne],
            polling="raf",
        )
    print("Flight toggle lifted, hovered and landed on the sidewalk", flush=True)


def check_animation(page: Page, names: list[str]):
    key = page.keyboard.press
    wait = page.wait_for_function

    def preview(button: str, name: str):
        key(button)
        wait(
            """name => sim.suit.previewing && sim.suit.state === name &&
            sim.personal.motions.value === name && sim.suit.model.visible""",
            arg=name,
        )

    preview("Shift+n", names[-1])
    for name in names:
        preview("n", name)
        if name == "Walk":
            # Confirm that the preview moves an actual leg joint.
            thigh = page.evaluate(
                "sim.suit.model.getObjectByName('Thigh_L').quaternion.toArray()"
            )
            wait(
                """q => sim.suit.model.getObjectByName('Thigh_L').quaternion.toArray()
                .some((v,i) => Math.abs(q[i] - v) > .01)""",
                arg=thigh,
            )
            angle, yaw = page.evaluate("[sim.controls.orbit, sim.p.yaw]")
            with held(page, "ArrowRight"):
                wait("angle => sim.controls.orbit < angle - .08", arg=angle)
            assert abs(page.evaluate("sim.p.yaw") - yaw) < 0.001
    preview("Shift+n", names[-2])
    with held(page, "w"):
        wait(
            """!sim.suit.previewing && !sim.personal.motions.value && !sim.controls.orbit &&
            sim.suit.state === 'Fly' && sim.p.speed > 34"""
        )
        with held(page, "Shift"):
            wait("sim.suit.state === 'Boost' && sim.p.speed > 80")
    with held(page, "b"):
        wait("sim.suit.state === 'AirBrake'")
        wait("sim.suit.state === 'Hover' && sim.p.speed < 0.1")
    # Closing a dialog may give keyboard focus back to a HUD button.
    page.evaluate("document.activeElement?.blur()")
    key("Enter")
    wait(
        """clip => sim.suit.state === clip &&
            parseInt(document.querySelector('#energy').textContent) < 100""",
        arg="DualFire" if "DualFire" in names else "Fire_R",
    )
    if page.evaluate(
        "['Launcher_L', 'Launcher_R'].every(joint => sim.suit.model.getObjectByName(joint))"
    ):
        wait("sim.suit.state === 'Hover' && sim.launchers.cooldown <= 0")
        key("j")
        wait("sim.launchers.cooldown > 0")
    key("m")
    page.select_option("#viewpoint", label="Broad Street sidewalk")
    page.click("#visit")
    wait("sim.p.grounded && sim.suit.state === 'Idle'")
    page.wait_for_timeout(560)
    offsets = [boot_clearance(page)]
    check_flight_toggle(page)
    page.wait_for_timeout(560)
    offsets.append(boot_clearance(page))
    if "HardLand" in names:
        with held(page, "c"):
            wait("sim.suit.state==='Crouch'")
            page.wait_for_timeout(570)
            offsets.append(boot_clearance(page))
        page.wait_for_timeout(460)
    with held(page, "w"):
        wait("sim.suit.state === 'Walk' && sim.p.speed > 1")
        page.wait_for_timeout(400)
        offsets.append(boot_clearance(page))
        print("Boot clearance in mm", [round(x * 1000, 2) for x in offsets], flush=True)
        assert all(abs(delta) < 0.015 for delta in offsets), offsets
        with held(page, "Shift"):
            wait("sim.suit.state === 'Run' && sim.p.speed > 5")
    with held(page, "Space"):
        wait("!sim.p.grounded && sim.suit.state === 'Takeoff'")
    key("r")
    wait("sim.suit.state === 'Hover'")
    print(f"{len(names)} previews, movement resume, flight, fire and walking passed", flush=True)


def open_settings(page: Page):
    page.click("#settings")
    # The picker can be displayed inline or inside a disclosure.
    disclosure = page.locator("#prefs details:has(#characterFile):not([open]) > summary")
    if disclosure.count():
        disclosure.click()
    expect(page.locator("#characterFile")).to_be_visible()


def exercise(page: Page, path: Path, manual: bool):
    wait = page.wait_for_function
    status = page.locator("#characterStatus")
    picker = page.locator("#characterFile")
    credit = page.locator("#characterCredit")
    preview = page.locator("#clipPreview")
    reload_button = page.locator("#reloadSuit")
    names = motions(path)
    wait("window.sim?.personal && document.querySelector('#alt').textContent")
    expect(page.locator("#character")).to_have_count(0)
    auto = not manual and bool(page.locator("meta[name=local-suit]").count())
    if not manual and DEFAULT.is_file() and path.samefile(DEFAULT):
        assert auto, "Vite did not advertise the linked GLB"
    expect(picker).to_be_enabled()
    if auto:
        assert page.evaluate("!!sim.personal.active()"), status.text_content()
        expect(status).to_contain_text("motions")
    else:
        assert page.evaluate("!sim.personal.active() && !sim.suit")
        assert credit.evaluate("element => element.hidden")
        assert preview.evaluate("element => element.hidden")
        with held(page, "w"):
            wait("sim.p.speed > 5 && !sim.personal.active()")
        page.keyboard.press("r")
        wait("sim.p.speed === 0")

    open_settings(page)
    if auto:
        expect(reload_button).to_be_visible()
    else:
        expect(reload_button).to_be_hidden()
    if not auto or not DEFAULT.is_file() or not path.samefile(DEFAULT):
        picker.set_input_files(path)
    expect(status).to_contain_text(f"{len(names)} motions")
    expect(preview).to_be_visible()
    assert page.eval_on_selector_all("#clips option", "opts => opts.map(o => o.value)") == [
        "",
        *names,
    ]
    page.click("#resume")
    wait("sim.personal.active()?.state === 'Hover'")
    page.keyboard.press("p")
    page.click('[data-page="Credits"]')
    expect(credit).to_be_visible()
    expect(credit.locator("#characterNotice")).not_to_be_empty()
    page.click("#resume")
    check_views(page)
    check_animation(page, names)

    open_settings(page)
    page.evaluate("() => { window.priorSuit = sim.personal.active() }")
    picker.set_input_files({"name": "bad.glb", "mimeType": "model/gltf-binary", "buffer": b"bad"})
    expect(status).to_contain_text("GLB 2")
    expect(picker).to_be_enabled()
    expect(preview).to_be_visible()
    assert page.evaluate("sim.personal.active() === priorSuit"), "Bad file replaced the live suit"
    picker.set_input_files(path)
    expect(status).to_contain_text(f"{len(names)} motions")
    assert page.evaluate(
        """!!sim.personal.active() && sim.suit !== priorSuit &&
        !priorSuit.model.parent && !priorSuit.hands.parent"""
    ), "Old suit still attached"
    if auto:
        page.select_option("#clips", "Fly")
        page.click("#playClip")
        wait("sim.suit.previewing && sim.suit.state === 'Fly'")
        open_settings(page)
        page.evaluate("() => { window.priorSuit = sim.personal.active() }")
        reload_button.click()
        wait("sim.suit !== priorSuit && sim.suit.previewing && !priorSuit.model.parent")
        page.click("#resume")
        wait("sim.suit.state === 'Fly' && sim.suit.model.visible")
        page.keyboard.press("r")
        wait("!sim.suit.previewing && sim.suit.state === 'Hover'")
    else:
        page.click("#resume")
        wait("sim.personal.active()?.model.visible")

    # Only a linked GLB can be loaded again after a page refresh.
    page.reload()
    wait("window.sim?.personal && document.querySelector('#alt').textContent")
    if auto:
        wait("sim.personal.active()?.state === 'Hover' && sim.suit.model.visible")
    else:
        assert page.evaluate("!sim.personal.active() && !sim.suit")
        assert credit.evaluate("element => element.hidden")
    if page.evaluate("!!sim.renderer.isWebGLRenderer"):
        assert page.evaluate("!sim.renderer.getContext().isContextLost()")
    else:
        assert page.evaluate(
            "!!sim.renderer.backend?.isWebGPUBackend && !!sim.renderer.backend.device"
        )
    print("Credits, invalid file, replacement and refresh passed • linked GLB", auto)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url", nargs="?", default="http://127.0.0.1:5173/")
    parser.add_argument("--file", type=Path, default=DEFAULT)
    parser.add_argument("--manual", action="store_true", help="Test picker-only startup")
    parser.add_argument("--webgpu", action="store_true", help="Require the native WebGPU path")
    args = parser.parse_args()
    url = urlsplit(args.url)
    if url.hostname not in ("127.0.0.1", "localhost", "::1") or url.scheme != "http":
        parser.error("Use a loopback HTTP Vite server for the private pack")
    if not args.file.is_file():
        parser.error("Provide a local Delta GLB with --file or configure .tools/local-suits")
    flags = ["--enable-gpu"]
    if sys.platform == "darwin":
        flags.append("--use-angle=metal")
    elif sys.platform.startswith("linux"):
        flags.append("--enable-unsafe-swiftshader")
    errors = []
    with sync_playwright() as driver:
        browser = driver.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"), args=flags)
        try:
            page = browser.new_page(viewport={"width": 1120, "height": 720})
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.on(
                "console", lambda msg: errors.append(msg.text) if msg.type == "error" else None
            )
            # An old browser profile must never suppress the linked GLB.
            page.add_init_script(
                """localStorage.setItem('emerald.settings', '[0,5,true]')
                   localStorage.setItem('emerald.suit', 'original')"""
            )
            expect.set_options(timeout=30_000)
            manual = args.manual or "1" in parse_qs(url.query).get("manual", [])
            query = "qa&manual=1" if manual else "qa"
            if args.webgpu:
                query += "&renderer=webgpu"
            page.goto(url._replace(query=query, fragment="").geturl())
            if args.webgpu:
                page.wait_for_function("window.sim?.renderer")
                assert page.evaluate("!!sim.renderer.backend?.isWebGPUBackend"), (
                    "WebGPU unavailable"
                )
            exercise(page, args.file, manual)
        finally:
            browser.close()
            for error in errors:
                print(error, file=sys.stderr)
    assert not errors, f"Browser logged {len(errors)} errors"


if __name__ == "__main__":
    main()
