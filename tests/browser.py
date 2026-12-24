"""Run after npm run dev with Python Playwright and system Chromium installed.

    python tests/browser.py [http://localhost:5173/]

Uses an isolated browser profile and software WebGL 2 for headless Linux.
"""

import os
from pathlib import Path
import re
import shutil
import sys

from playwright.sync_api import Page, expect, sync_playwright


def check_chart(page: Page, selector: str) -> None:
    """Verify the canvas contains multiple map colors, not just a background."""
    page.wait_for_function(
        """selector => {
            const map = document.querySelector(selector)
            const ctx = map.getContext('2d')
            const pixels = ctx.getImageData(0, 0, map.width, map.height).data
            const colors = new Set()
            for (let i = 0; i < pixels.length; i += 32) {
                if (pixels[i+3]) colors.add(pixels[i] * 256 + pixels[i+1])
                if (colors.size > 5) return true
            }
            return false
        }""",
        arg=selector,
    )


def exercise(page: Page, url: str) -> None:
    page.add_init_script(
        """localStorage.setItem('emerald.settings', JSON.stringify([0, 5, true]))"""
    )
    page.goto(url)
    expect(page.locator("#alt")).to_have_text(re.compile(r"\d+"))
    assert page.locator("#world").evaluate(
        """canvas => {
            const gl = canvas.getContext('webgl2')
            return gl && !gl.isContextLost() && gl.drawingBufferWidth > 0
        }"""
    ), "No active WebGL 2 rendering context"
    check_chart(page, "#mini")
    print("World, WebGL 2 and radar ready", flush=True)

    key = page.keyboard.press
    key("v")
    expect(page.locator("#hud")).to_have_class(re.compile(r"\bfirst\b"))
    expect(page.locator("#view span")).to_have_text("Helmet view")
    key("2")
    expect(page.locator("#toolName")).to_have_text("Impact wave")
    key("f")
    expect(page.locator("#energy")).not_to_have_text("100%")
    print("Impact wave:", page.locator("#notice").text_content(), flush=True)

    key("m")
    expect(page.locator("#atlas")).to_be_visible()
    check_chart(page, "#bigMap")
    locations = page.locator("#locations")
    expect(locations).to_contain_text("Space Needle")
    locations.get_by_role("button", name="Pike Place Market").click()
    expect(page.locator("#panel")).not_to_be_visible()
    expect(page.locator("#poi")).to_contain_text("Pike Place Market")
    key("m")
    search = page.locator("#streetSearch")
    search.press_sequentially("PIKE ST")
    search.press("Enter")
    page.locator("#streetGo").click()
    expect(page.locator("#panel")).not_to_be_visible()
    expect(page.locator("#poi")).to_contain_text("PIKE ST")
    key("p")
    page.locator('[data-page="Credits"]').click()
    expect(page.locator("#panel h2")).to_have_text("Credits")
    credits = page.locator("#credits")
    expect(credits).to_be_visible()
    for source in ("City of Seattle", "OpenStreetMap contributors", "ODbL 1.0"):
        expect(credits).to_contain_text(source)
    page.locator("#resume").click()
    key("p")
    page.locator("#reset").click()
    expect(page.locator("#energy")).to_have_text("100%")
    expect(page.locator("#poi")).to_contain_text("Space Needle")
    print("Map, landmark, street selection, credits and reset passed", flush=True)

    page.locator("#settings").click()
    quality = page.locator("#quality")
    expect(quality).to_have_value("Performance")
    width = page.locator("#world").evaluate("canvas => canvas.width")
    page.locator("#check").click()
    expect(page.locator("#device")).to_have_text(re.compile(r"\d+ FPS"))
    print("Software benchmark:", page.locator("#device").text_content(), flush=True)
    quality.select_option(index=2)
    assert page.locator("#world").evaluate("canvas => canvas.width") > width
    quality.select_option(index=0)
    page.locator("#resume").click()

    altitude = page.locator("#alt")
    start = int(altitude.text_content().replace(",", ""))
    page.keyboard.down("Space")
    try:
        page.wait_for_function(
            """start => Number(document.querySelector('#alt').textContent.replaceAll(',', '')) > start""",
            arg=start,
        )
    finally:
        page.keyboard.up("Space")
    key("r")
    expect(altitude).to_have_text(str(start))
    key("v")
    expect(page.locator("#view span")).to_have_text("Third person")
    print("Graphics presets, ascent, home and third person passed", flush=True)

    # From the default heading, strafing right carries the player out to sea.
    page.keyboard.down("Shift")
    try:
        page.keyboard.down("d")
        expect(page.locator("#district")).to_have_text("Elliott Bay")
        page.keyboard.up("d")
        page.keyboard.down("q")
        expect(page.locator("#altLabel")).to_have_text("DEPTH")
        page.keyboard.up("q")
        page.keyboard.down("Space")
        expect(page.locator("#altLabel")).to_have_text("ALT")
    finally:
        for button in ("d", "q", "Space", "Shift"):
            page.keyboard.up(button)
    key("r")
    expect(altitude).to_have_text(str(start))
    print("Boost to Elliott Bay, dive and resurfacing passed", flush=True)


def main() -> None:
    url = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:5173/"
    chromium = os.environ.get("CHROMIUM_PATH") or shutil.which("chromium")
    if not chromium or not Path(chromium).is_file():
        raise SystemExit("Install Chromium or set CHROMIUM_PATH to its executable")
    errors = []
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            executable_path=chromium,
            args=["--enable-unsafe-swiftshader"],
        )
        try:
            page = browser.new_page(viewport={"width": 860, "height": 570})
            page.set_default_timeout(60_000)
            expect.set_options(timeout=60_000)
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
            exercise(page, url)
        finally:
            browser.close()
            for error in errors:
                print(error, file=sys.stderr)
    assert not errors, f"Browser logged {len(errors)} errors"


if __name__ == "__main__":
    main()
