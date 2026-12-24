"""Opt-in animation and character QA for a private Delta GLB on local Vite.

    python3 tests/local_suit.py [http://127.0.0.1:5173/] [--file /path/to/pack.glb] [--manual]

Defaults to .tools/local-suits/steel-man-mock.glb. When the server links a
pack, the test checks saved choices and live reload. Pass --manual to test
starting in Kestrel and choosing the file without automatic loading.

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
from urllib.parse import urlsplit

from playwright.sync_api import Page, expect, sync_playwright


DEFAULT = Path(__file__).resolve().parents[1] / ".tools/local-suits/steel-man-mock.glb"


def motions(path: Path) -> list[str]:
    with path.open("rb") as glb:
        magic, version, size, length, chunk = struct.unpack("<4sIII4s", glb.read(20))
        assert (magic, version, chunk) == (b"glTF", 2, b"JSON") and length <= size - 20
        names = [clip["name"] for clip in json.loads(glb.read(length))["animations"]]
    assert len(set(names)) == len(names), "Duplicate source motion names"
    required = {"Idle", "Walk", "Run", "Takeoff", "Hover", "Fly", "Boost", "AirBrake", "Fire_R"}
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
        sim.suit.hands.parent === sim.camera && !sim.camera.getObjectByName('HelmetArms').visible"""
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
            thigh = page.evaluate("sim.suit.model.getObjectByName('Thigh_L').quaternion.toArray()")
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
    key("f")
    wait("sim.suit.state === 'Fire_R' && sim.suit.shotPoint.length() > 0")
    key("m")
    page.select_option("#viewpoint", label="Broad Street sidewalk")
    page.click("#visit")
    wait("sim.p.grounded && sim.suit.state === 'Idle'")
    with held(page, "w"):
        wait("sim.suit.state === 'Walk' && sim.p.speed > 1")
        with held(page, "Shift"):
            wait("sim.suit.state === 'Run' && sim.p.speed > 5")
    with held(page, "Space"):
        wait("!sim.p.grounded && sim.suit.state === 'Takeoff'")
    key("r")
    wait("sim.suit.state === 'Hover'")
    print(f"{len(names)} previews, movement resume, flight, fire and walking passed", flush=True)


def exercise(page: Page, path: Path, manual: bool):
    wait = page.wait_for_function
    choice = page.locator("#character")
    status = page.locator("#characterStatus")
    picker = page.locator("#characterFile")
    names = motions(path)
    wait("window.sim?.personal && document.querySelector('#alt').textContent")
    auto = not manual and bool(page.locator("meta[name=local-suit]").count())
    assert page.locator("#reloadSuit").evaluate("button => !button.hidden") == auto
    if auto:
        wait("!document.querySelector('#characterFile').disabled")
        assert page.evaluate("!!sim.personal.active()"), status.text_content()
    else:
        expect(choice).to_have_value("original")
        assert page.evaluate("!sim.personal.active() && sim.suit.model.name === 'Kestrel'")
    if not auto or not DEFAULT.is_file() or not path.samefile(DEFAULT):
        picker.set_input_files(path)
    expect(status).to_contain_text(f"{len(names)} motions")
    expect(choice).to_have_value("local")
    wait("sim.personal.active()?.state === 'Hover'")
    assert page.eval_on_selector_all("#clips option", "opts => opts.map(o => o.value)") == [
        "",
        *names,
    ]
    check_views(page)
    check_animation(page, names)

    page.click("#settings")
    expect(page.locator("#clipPreview")).to_be_visible()
    page.locator("#prefs summary").click()
    page.evaluate("() => { window.priorSuit = sim.personal.active() }")
    picker.set_input_files({"name": "bad.glb", "mimeType": "model/gltf-binary", "buffer": b"bad"})
    expect(status).to_contain_text("GLB 2")
    expect(picker).to_be_enabled()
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
        page.click("#settings")
        page.evaluate("() => { window.priorSuit = sim.personal.active() }")
        page.click("#reloadSuit")
        wait("sim.suit !== priorSuit && sim.suit.previewing && !priorSuit.model.parent")
        page.click("#resume")
        wait("sim.suit.state === 'Fly' && sim.suit.model.visible")
        page.keyboard.press("r")
        wait("!sim.suit.previewing && sim.suit.state === 'Hover'")
        page.click("#settings")
    choice.select_option("original")
    expect(page.locator("#clipPreview")).to_be_hidden()
    page.click("#resume")
    wait("!sim.personal.active() && sim.suit.model.name === 'Kestrel' && sim.suit.model.visible")
    assert page.evaluate("localStorage.getItem('emerald.suit') === 'original'")
    if auto:
        page.reload()
        expect(status).to_contain_text("motions")
        expect(choice).to_have_value("original")
        wait("!sim.personal.active() && sim.suit.model.visible")
    page.click("#settings")
    choice.select_option("local")
    page.click("#resume")
    wait("sim.personal.active()?.model.visible && !sim.scene.getObjectByName('Kestrel').visible")
    assert page.evaluate("localStorage.getItem('emerald.suit') === 'local'")
    if auto:
        page.reload()
        wait("window.sim?.personal.active()?.state === 'Hover'")
        expect(choice).to_have_value("local")
    assert page.evaluate("!sim.renderer.getContext().isContextLost()")
    print("Invalid upload, replacement and suit selection passed • automatic reload", auto)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url", nargs="?", default="http://127.0.0.1:5173/")
    parser.add_argument("--file", type=Path, default=DEFAULT)
    parser.add_argument("--manual", action="store_true", help="Test picker-only startup")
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
            page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
            page.add_init_script("localStorage.setItem('emerald.settings', '[0,5,true]')")
            expect.set_options(timeout=30_000)
            query = "qa&suit=original" if args.manual else "qa"
            page.goto(url._replace(query=query, fragment="").geturl())
            exercise(page, args.file, args.manual)
        finally:
            browser.close()
            for error in errors:
                print(error, file=sys.stderr)
    assert not errors, f"Browser logged {len(errors)} errors"


if __name__ == "__main__":
    main()
