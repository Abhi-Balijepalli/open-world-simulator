"""Exercise a static browser build without development hooks.

    npm run build && npm run preview
    python3 tests/webgpu_browser.py http://127.0.0.1:4173/
"""

import argparse
from pathlib import Path
import re

from playwright.sync_api import expect, sync_playwright
from realism import chromium


def exercise(page, base, output):
    card = page.locator("#inspection")
    main = page.locator("#world")
    key = page.keyboard.press
    # Record the moment the browser actually dismisses the cover, excluding
    # screenshot time and the delay before the inspector's first sample.
    page.add_init_script(
        """
        new MutationObserver((changes,observer)=>{
          if(document.querySelector('#arrival.ready')){
            performance.mark('arrival')
            observer.disconnect()
          }
        }).observe(document,{subtree:true,attributes:true,attributeFilter:['class']})
    """
    )
    page.goto(base + "?manual&renderer=webgpu&inspect")
    expect(card.locator("strong")).to_have_text("WebGPU", timeout=60000)
    expect(card.locator("dd").first).to_contain_text("FPS", timeout=30000)
    expect(card.locator("dd").nth(5)).to_have_text(re.compile(r"WebGPU · [1-9]\d* live"))
    expect(card.locator("dd").nth(6)).to_have_text(re.compile(r"[1-9]\d*"))
    expect(page.locator("#arrival")).to_have_count(0)
    assert page.evaluate(
        "isSecureContext && !window.sim && !document.querySelector('meta[name=local-suit]')"
    )
    assert main.evaluate("canvas => !!canvas.getContext('webgpu')")
    page.wait_for_timeout(1000)
    print(
        page.evaluate(
            """() => ({
        firstViewMs:Math.round(performance.getEntriesByName('arrival')[0].startTime),
        encodedMiB:performance.getEntriesByType('resource').reduce((a,b)=>a+b.encodedBodySize,0)/1048576
    })"""
        ),
        flush=True,
    )
    print(card.inner_text(), flush=True)
    page.screenshot(path=output / "sidewalk.jpg", type="jpeg", quality=95)
    key("k")
    expect(card).to_be_hidden()
    key("y")
    expect(page.locator("#hud")).to_be_visible()
    initial = int(page.locator("#alt").inner_text())
    page.keyboard.down("Space")
    try:
        page.wait_for_function(
            "n=>Number(document.querySelector('#alt').textContent)>n+5", arg=initial
        )
    finally:
        page.keyboard.up("Space")
    key("v")
    expect(page.locator("#view span")).to_have_text("Helmet view")
    key("p")
    page.locator('[data-page="Settings"]').click()
    page.locator("#graphicsTools summary").click()
    with page.expect_navigation():
        page.locator("#switchApi").click()
    expect(card.locator("strong")).to_have_text("WebGL 2", timeout=60000)
    expect(card.locator("dd").first).to_contain_text("FPS", timeout=30000)
    assert main.evaluate("canvas => !!canvas.getContext('webgl2')")
    page.add_init_script("Object.defineProperty(navigator,'gpu',{value:undefined})")
    page.goto(base + "?manual&renderer=webgpu&inspect")
    expect(card.locator("strong")).to_have_text("WebGL 2", timeout=60000)
    expect(card.locator("dd").nth(5)).to_contain_text("CPU", timeout=30000)
    print("WebGPU flight, camera change, renderer switch and fallback passed", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url", nargs="?", default="http://127.0.0.1:4173/")
    parser.add_argument("--output", type=Path, default=Path("test-results/browser"))
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    errors = []
    with sync_playwright() as pw:
        browser = chromium(pw, False)
        try:
            page = browser.new_page(viewport={"width": 1440, "height": 900})
            page.on("pageerror", lambda err: errors.append(str(err)[:400]))
            page.on(
                "console",
                lambda msg: errors.append(msg.text[:400]) if msg.type == "error" else None,
            )
            page.on("response", lambda res: errors.append(res.url) if res.status >= 400 else None)
            exercise(page, args.url.rstrip("/") + "/", args.output)
        finally:
            browser.close()
            for error in errors[:8]:
                print(error)
    assert not errors


if __name__ == "__main__":
    main()
