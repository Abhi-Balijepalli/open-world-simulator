"""Run after npm run dev with Python Playwright and system Chromium installed.

    python tests/browser.py [http://localhost:5173/]

Uses an isolated profile, ANGLE Metal on macOS and a software WebGL 2
fallback on headless Linux. All interactions use the public game UI.
"""

import os
from pathlib import Path
import re
import shutil
import sys

from playwright.sync_api import Page, expect, sync_playwright


def play(page: Page) -> None:
    page.locator("#play").click()
    expect(page.locator("#arrival")).to_have_count(0)
    expect(page.locator("#alt")).to_have_text(re.compile(r"\d+"))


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


def check_world(page: Page) -> None:
    """Sample the rendered world without the overlaid HTML instruments."""
    page.wait_for_function(
        """() => {
            const world = document.querySelector('#world')
            const gl = world.getContext('webgl2')
            if (!gl || gl.isContextLost() || !gl.drawingBufferWidth) return false
            // Read during animation, before the WebGL drawing buffer is discarded.
            const ctx = new OffscreenCanvas(32, 20).getContext('2d')
            ctx.drawImage(world, 0, 0, 32, 20)
            const pixels = ctx.getImageData(0, 0, 32, 20).data
            return new Set(new Uint32Array(pixels.buffer)).size > 32
        }""",
        polling="raf",
    )


def check_atmosphere(page: Page) -> None:
    """Use the new default for unversioned settings and restore a chosen sky."""
    climate = page.locator("#climate")
    golden = "Elliott Bay golden hour"
    expect(climate.locator("option")).to_have_text(
        [golden, "Puget Sound sunset", "Marine mist", "Aurora dusk", "Clear afternoon"]
    )
    for legacy_sky in (0, 1, 5):
        page.evaluate(
            """sky => localStorage.setItem('emerald.settings',
                JSON.stringify([0, 7, false, sky]))""",
            legacy_sky,
        )
        page.reload()
        play(page)
        expect(climate).to_have_value(golden)
        expect(page.locator("#quality")).to_have_value("Ultra · Photorealistic")
        expect(page.locator("#sensitivity")).to_have_value("7")
        expect(page.locator("#showHints")).not_to_be_checked()
    page.locator("#settings").click()
    desktop = page.viewport_size
    for w, h in ((320, 590), (390, 844)):
        page.set_viewport_size({"width": w, "height": h})
        expect(climate).to_be_in_viewport(ratio=0.99)
        assert page.locator("#prefs > label > select").evaluate_all(
            """fields => fields.length === 2 && fields.every(field => {
                const width = field.offsetWidth
                field.style.width = 'max-content'
                const required = field.offsetWidth
                field.style.removeProperty('width')
                return width >= required && width <= field.parentElement.clientWidth
            })"""
        ), f"Settings label clipped at {w} × {h}"
    page.set_viewport_size(desktop)
    page.locator("#cameraMotion").uncheck()
    page.locator("#resume").click()
    page.keyboard.press("t")
    expect(climate).to_have_value("Puget Sound sunset")
    page.reload()
    play(page)
    expect(climate).to_have_value("Puget Sound sunset")
    page.keyboard.press("t")
    expect(climate).to_have_value("Marine mist")
    check_world(page)
    page.reload()
    play(page)
    expect(climate).to_have_value("Marine mist")
    expect(page.locator("#cameraMotion")).not_to_be_checked()
    page.keyboard.press("t")
    expect(climate).to_have_value("Aurora dusk")
    check_world(page)
    page.reload()
    play(page)
    expect(climate).to_have_value("Aurora dusk")
    page.keyboard.press("t")
    expect(climate).to_have_value("Clear afternoon")
    check_world(page)
    page.keyboard.press("t")
    expect(climate).to_have_value(golden)
    check_world(page)
    print("Golden hour, sunset, mist, aurora, afternoon and saved settings passed", flush=True)


def check_viewpoints(page: Page) -> None:
    """Tracking changes the target. Visiting a viewpoint also moves the pilot."""
    key = page.keyboard.press
    start = page.locator("#alt").inner_text()
    page.set_viewport_size({"width": 1440, "height": 900})
    key("m")
    expect(page.locator("#visit")).to_be_in_viewport(ratio=0.99)
    page.locator("#locations").get_by_role("button", name="International Fountain").click()
    expect(page.locator("#poi")).to_contain_text("International Fountain")
    expect(page.locator("#alt")).to_have_text(start)
    for width, height, viewpoint in (
        (1440, 900, "Fifth and Union"),
        (1280, 720, "Ballard and 22nd"),
        (740, 520, "Broad Street sidewalk"),
        (610, 520, "Elliott Bay"),
        (860, 570, "Museum of Pop Culture"),
    ):
        page.set_viewport_size({"width": width, "height": height})
        key("m")
        expect(page.locator("#atlas")).to_be_visible()
        assert page.locator("#panel").evaluate(
            "panel => panel.scrollWidth <= panel.clientWidth"
        ), f"Map overflows at {width} × {height}"
        starts = page.get_by_label("Start from")
        visit = page.get_by_role("button", name="Go there")
        # Check visibility before Playwright scrolls either control into view.
        expect(starts).to_be_in_viewport(ratio=0.99)
        expect(visit).to_be_in_viewport(ratio=0.99)
        starts.select_option(label=viewpoint)
        visit.click()
        expect(page.locator("#panel")).not_to_be_visible()
        expect(page.locator("#spd")).to_have_text("0")
        if viewpoint in ("Fifth and Union", "Ballard and 22nd"):
            street, cross = (
                ("5TH AVE", "UNION ST")
                if viewpoint == "Fifth and Union"
                else ("22ND AVE NW", "BALLARD AVE NW")
            )
            expect(page.locator("#nearStreet")).to_have_text(street)
            expect(page.locator("#crossStreet")).to_have_text(re.compile(cross + r" · \d+ m"))
            expect(page.locator("#crossStreet")).to_be_in_viewport()
        elif viewpoint == "Broad Street sidewalk":
            expect(page.locator("#nearStreet")).to_have_text("BROAD ST")
            expect(page.locator("#district")).to_have_text("Seattle Center")
            expect(page.locator("#crossStreet")).to_be_hidden()
        elif viewpoint == "Elliott Bay":
            expect(page.locator("#district")).to_have_text("Elliott Bay")
            expect(page.locator("#nearStreet")).to_be_empty()
            expect(page.locator("#crossStreet")).to_be_empty()
        else:
            expect(page.locator("#poi")).to_contain_text(viewpoint)
            expect(page.locator("#district")).to_have_text("Seattle Center")
        expect(page.locator("#alt")).not_to_have_text(start)
        for selector in ("#alt", "#spd"):
            expect(page.locator(selector)).to_be_in_viewport()
        check_world(page)
    key("r")
    expect(page.locator("#alt")).to_have_text(start)
    expect(page.locator("#poi")).to_contain_text("Space Needle")
    print("Tracking, viewpoint travel, compact displays and return passed", flush=True)


def exercise(page: Page, url: str) -> None:
    page.add_init_script(
        """if (!localStorage.getItem('emerald.settings'))
            localStorage.setItem('emerald.settings', JSON.stringify([0, 5, true]))"""
    )
    page.goto(url)
    play(page)
    check_world(page)
    device = page.locator("#world").evaluate(
        """canvas => {
            const gl = canvas.getContext('webgl2')
            const debug = gl.getExtension('WEBGL_debug_renderer_info')
            return gl.getParameter(debug ? debug.UNMASKED_RENDERER_WEBGL : gl.RENDERER)
        }"""
    )
    check_chart(page, "#mini")
    print("World, WebGL 2 and radar ready •", device, flush=True)

    key = page.keyboard.press
    key("v")
    expect(page.locator("#hud")).to_have_class(re.compile(r"\bfirst\b"))
    expect(page.locator("#view span")).to_have_text("Helmet view")
    key("2")
    expect(page.locator("#toolName")).to_have_text("Impact wave")
    key("Enter")
    expect(page.locator("#energy")).not_to_have_text("100%")
    print("Impact wave •", page.locator("#notice").text_content(), flush=True)

    key("m")
    expect(page.locator("#atlas")).to_be_visible()
    check_chart(page, "#bigMap")
    locations = page.locator("#locations")
    expect(locations).to_contain_text("Space Needle")
    expect(locations).to_contain_text("Interbay")
    expect(locations).not_to_contain_text("Slate Apartments")
    starts = page.locator("#viewpoint option, #streetNames option")
    expect(starts.filter(has_text="Slate Apartments")).to_have_count(0)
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
    key("m")
    page.locator("#overview").click()
    # A pin over the Ship Canal stays visible outside the land clip.
    search.fill("Ballard Bridge")
    search.press("Enter")
    expect(search).to_have_value("Ballard Bridge")
    assert page.locator("#bigMap").evaluate(
        """c => {const pixel = c.getContext('2d').getImageData(c.width/2,c.height/2,1,1).data
        return pixel[0]===118 && pixel[1]===255 && pixel[2]===220}"""
    )
    page.locator("#overview").click()
    page.locator("#shopsTab").click()
    search.fill("NoSuchStoreInTheCity")
    expect(page.locator("#businessList")).to_contain_text("No businesses found")
    search.fill("tower")
    first_match = page.locator("#businessList button span").first.inner_text()
    search.press("Enter")
    expect(search).to_have_value(first_match)
    search.fill("Starbucks")
    branches = page.locator("#businessList button")
    expect(branches.nth(1)).to_be_visible()
    branches.nth(1).click()
    expect(branches.nth(1)).to_have_attribute("aria-pressed", "true")
    expect(search).to_have_value("Starbucks")
    page.locator("#streetGo").click()
    expect(page.locator("#poi")).to_contain_text("Starbucks")
    key("m")
    search.fill("pike place chowder")
    search.press("Enter")
    expect(search).to_have_value("Pike Place Chowder")
    check_chart(page, "#bigMap")
    page.locator("#streetVisit").click()
    expect(page.locator("#panel")).not_to_be_visible()
    expect(page.locator("#notice")).to_contain_text("Pike Place Chowder")
    key("m")
    search.fill("KAVU")
    page.locator("#streetVisit").click()
    expect(page.locator("#poi")).to_contain_text(re.compile("Kavu", re.I))
    # A hotel without an OSM retail node and a viewpoint sharing a street
    # alias must both open their hand-placed camera from map search.
    for view in ["Hotel Ballard", "Post Alley", "Aquarium entrance"]:
        key("m")
        expect(page.locator(f'#streetNames option[data-place][value="{view}"]')).to_have_count(1)
        search.fill(view.lower())
        search.press("Enter")
        expect(search).to_have_value(view)
        page.locator("#streetVisit").click()
        expect(page.locator("#panel")).not_to_be_visible()
        expect(page.locator("#viewpoint")).to_have_value(view)
        expect(page.locator("#notice")).to_contain_text(view)
    key("r")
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
    expect(quality).to_have_value("Ultra · Photorealistic")
    assert page.locator("#world").evaluate("canvas => canvas.width === Math.floor(innerWidth * 1.5)")
    quality.select_option(index=0)
    width = page.locator("#world").evaluate("canvas => canvas.width")
    expect(page.locator("#clipPreview")).to_be_hidden()
    expect(page.locator("#check")).to_be_hidden()
    page.locator("#graphicsTools summary").click()
    page.locator("#check").click()
    expect(page.locator("#device")).to_have_text(re.compile(r"\d+ FPS"))
    expect(page.locator("#device")).to_contain_text("Suggested preset")
    print("Scene benchmark •", page.locator("#device").text_content(), flush=True)
    for index in (1, 2, 3):
        quality.select_option(index=index)
        assert page.locator("#world").evaluate("canvas => canvas.width") > width
        page.locator("#resume").click()
        check_world(page)
        page.locator("#settings").click()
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
    check_viewpoints(page)
    key("y")
    expect(page.locator("#hud")).to_be_hidden()
    key("]")
    page.mouse.wheel(0, 70)
    key("Enter")
    key("y")
    expect(page.locator("#hud")).to_be_visible()
    expect(page.locator("#energy")).to_have_text("100%")
    check_world(page)
    print("Photo mode, zoom and safe return passed", flush=True)
    check_atmosphere(page)


def main() -> None:
    url = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:5173/"
    chromium = os.environ.get("CHROMIUM_PATH") or shutil.which("chromium")
    if not chromium or not Path(chromium).is_file():
        raise SystemExit("Install Chromium or set CHROMIUM_PATH to its executable")
    errors = []
    with sync_playwright() as playwright:
        flags = ["--enable-gpu"]
        if sys.platform == "darwin":
            flags.append("--use-angle=metal")
        elif sys.platform.startswith("linux"):
            flags.append("--enable-unsafe-swiftshader")
        browser = playwright.chromium.launch(
            executable_path=chromium,
            args=flags,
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
