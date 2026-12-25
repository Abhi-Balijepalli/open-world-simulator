"""Capture the title and tab icon using Playwright and the local Vite page.

Run npm run dev, then python3 tools/hosting/brand.py [http://127.0.0.1:5173/].
The resulting static files are checked in. Ordinary builds need no browser.
"""

import os
import struct
import sys
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

public = Path(__file__).resolve().parents[2] / "public"
url = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:5173/"
if urlsplit(url).hostname not in {"127.0.0.1", "localhost"}:
    raise SystemExit("Use a local development server")

# Keep the opening screen's lettering and actual in-game sunset, with a
# tighter title lockup that stays legible at small link-preview sizes.
card = """
#arrival .fanNotice, #arrival .launchControls, #arrival .mapCredit,
#arrival .launchFooter { display:none }
#arrival {
  padding: 0 0 0 76px;
  background:
    linear-gradient(90deg, #021323c9, #0617287a 38%, transparent 71%),
    linear-gradient(0deg, #0312208c, transparent 74%),
    #061728 var(--skyline) center 39% / cover;
}
#arrival #gameTitle { font-size:129px; margin:0 0 14px -3px; }
#arrival #gameTitle span { font-size:29px; letter-spacing:.275em; margin-top:.45em; }
#arrival .flightLabel { font-size:0; margin-bottom:12px; }
#arrival .flightLabel svg { width:78px; height:73px; }
"""


def capture(browser):
    page = browser.new_page(
        viewport={"width": 1200, "height": 630}, reduced_motion="reduce"
    )
    page.goto(url.rstrip("/") + "/?manual")
    page.add_style_tag(content=card)
    page.evaluate(
        r"""async () => {
      await document.fonts.ready
      const url = getComputedStyle(document.querySelector('#arrival')).backgroundImage.match(/url\("(.+?)"\)/)[1]
      const img = new Image()
      img.src = url
      await img.decode()
    }"""
    )
    page.screenshot(path=public / "emerald-city-seattle.jpg", quality=93, type="jpeg")
    page.goto((public / "favicon.svg").as_uri())
    page.evaluate(
        """() => {
        const svg = document.documentElement
        svg.setAttribute('width', '100%')
        svg.setAttribute('height', '100%')
    }"""
    )

    def icon(size):
        page.set_viewport_size({"width": size, "height": size})
        return page.screenshot(omit_background=True)

    # ICO directory followed by the PNG for each native tab size.
    sizes = (16, 32, 48)
    directory = struct.pack("<HHH", 0, 1, len(sizes))
    data = bytearray()
    for size in sizes:
        png = icon(size)
        offset = 6 + 16 * len(sizes) + len(data)
        directory += struct.pack("<BBBBHHII", size, size, 0, 0, 1, 32, len(png), offset)
        data.extend(png)
    (public / "favicon.ico").write_bytes(directory + data)
    # Home screens apply their own corner mask.
    page.locator("rect").evaluate("el => el.removeAttribute('rx')")
    (public / "apple-touch-icon.png").write_bytes(icon(180))


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        capture(browser)
        browser.close()
