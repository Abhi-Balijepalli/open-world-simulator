"""Play the title screen, inspect the startup stages and exercise recovery.

    python3 tests/startup.py http://127.0.0.1:5173/ --webgpu
"""

import argparse
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

from realism import chromium


def exercise(page, url, webgpu, output):
    page.add_init_script(
        """
        window.steps = []
        new MutationObserver(() => {
          const bar = document.querySelector('#arrival [role=progressbar]')
          const label = document.getElementById('arrivalStatus')?.textContent
          if (!bar || !label || label === steps.at(-1)?.[0]) return
          steps.push([label, +bar.getAttribute('aria-valuenow')])
          // These would normally fire weapons or pause a running flight.
          if (label === 'Compiling shaders') {
            for (const code of ['Enter', 'KeyP']) {
              window.dispatchEvent(new KeyboardEvent('keydown', { code }))
            }
          }
        }).observe(document, { subtree:true, childList:true })
        """
    )
    page.goto(url + "?manual&start=fifth-and-union")
    play = page.get_by_role("button", name="Play", exact=True)
    expect(play).to_be_enabled()
    page.evaluate("document.fonts.ready")
    expect(page.locator("#useGL")).to_have_attribute("aria-pressed", "true")
    for width, height in [(320, 568), (812, 375), (1440, 900)]:
        page.set_viewport_size({"width": width, "height": height})
        expect(play).to_be_in_viewport(ratio=1)
        expect(page.locator("#apiChoice")).to_be_in_viewport(ratio=1)
        assert page.evaluate(
            """()=>{
          const p = document.getElementById('play').getBoundingClientRect()
          const footer = document.getElementById('apiChoice').getBoundingClientRect()
          return p.bottom < footer.top
        }"""
        )
    expect(page.locator("#hud")).to_be_hidden()
    assert page.locator("#alt").text_content() == ""
    stats = page.evaluate(
        r"""() => {
      const entries = performance.getEntriesByType('resource')
      return {
        bytes: entries.reduce((n, e) => n+e.encodedBodySize,0),
        premature: entries.filter(e => /\/(main[.-]|three[.-]|__local\/)|\.(glb|hdr|jpg|json)(\?|$)/.test(e.name)).map(e=>e.name)
      }
    }"""
    )
    assert not stats["premature"], stats
    print("Before Play", stats, flush=True)
    if webgpu:
        page.locator("#useGPU").click()
        expect(page.locator("#useGPU")).to_have_attribute("aria-pressed", "true")
    if output:
        page.screenshot(path=output / "title.png", animations="disabled")
    play.focus()
    page.keyboard.down("Enter")
    page.keyboard.down("Enter")
    expect(page.locator("#arrival")).to_have_count(0, timeout=90000)
    page.keyboard.up("Enter")
    expect(page.locator("#hud")).to_be_visible()
    expect(page.locator("#panel")).to_be_hidden()
    expect(page.locator("#energy")).to_have_text("100%")
    expect(page.locator("#nearStreet")).to_have_text("5TH AVE")
    expect(page.locator("#device")).to_contain_text("WebGPU" if webgpu else "WebGL 2")
    steps = page.evaluate("steps")
    assert [s[1] for s in steps] == list(range(1, 8)), steps
    assert steps[-2][0] == "Compiling shaders"
    times = page.evaluate(
        """()=>{
       const marks = performance.getEntriesByType('mark').filter(e=>e.name.startsWith('emerald:'))
       return marks.map(e=>[e.name.split(':')[1], Math.round(e.startTime-marks[0].startTime)])
    }"""
    )
    assert [m[0] for m in times] == [
        "engine",
        "graphics",
        "city",
        "streets",
        "assets",
        "shaders",
        "frame",
        "ready",
    ], times
    print("Milliseconds since Play", times, flush=True)
    page.keyboard.press("v")
    expect(page.locator("#view span")).to_have_text("Helmet view")


def recovery(page, url):
    # Disable both APIs for one navigation. Retry should preserve the spawn.
    page.add_init_script(
        """
      if (!location.search.includes('autoplay')) {
        Object.defineProperty(navigator,'gpu',{value:undefined})
        const normal=HTMLCanvasElement.prototype.getContext
        HTMLCanvasElement.prototype.getContext=function(type,...args){
          return type==='webgl2' ? null : normal.call(this,type,...args)
        }
      }
    """
    )
    page.goto(url + "?manual&renderer=webgpu&start=ballard-and-22nd")
    expect(page.locator("#useGPU")).to_be_disabled()
    page.locator("#play").click()
    retry = page.locator("#retryLaunch")
    expect(retry).to_be_visible(timeout=60000)
    expect(retry).to_be_focused()
    # Hold the actual sky texture to exercise a slow server. No shader work
    # or gameplay should begin until it arrives, even with reduced motion.
    sky = []
    page.route("**/*.hdr", lambda route: sky.append(route), times=1)
    with page.expect_navigation():
        page.keyboard.press("Enter")
    expect(page.locator("#arrivalStatus")).to_have_text(
        "Loading textures and pilot", timeout=60000
    )
    page.evaluate("new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
    assert sky and not page.evaluate("performance.getEntriesByName('emerald:shaders').length")
    expect(page.locator("#hud")).to_be_hidden()
    sky[0].continue_()
    expect(page.locator("#arrival")).to_have_count(0, timeout=90000)
    expect(page.locator("#device")).to_contain_text("WebGL 2")
    expect(page.locator("#nearStreet")).to_have_text("22ND AVE NW")
    print("Graphics recovery, keyboard retry, delayed sky and destination passed", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url", nargs="?", default="http://127.0.0.1:5173/")
    parser.add_argument("--webgpu", action="store_true")
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    if args.output:
        args.output.mkdir(parents=True, exist_ok=True)
    url = args.url.rstrip("/") + "/"
    errors = []
    with sync_playwright() as pw:
        browser = chromium(pw, False)
        try:
            page = browser.new_page()
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
            exercise(page, url, args.webgpu, args.output)
            assert not errors, errors[:4]
            page.close()
            recovery(browser.new_page(reduced_motion="reduce"), url)
        finally:
            browser.close()


if __name__ == "__main__":
    main()
