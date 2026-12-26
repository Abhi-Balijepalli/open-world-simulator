"""Check the Firebase edition through its public UI and network requests.

Run python3 tests/hosting.py [http://127.0.0.1:5055/] [--output path]
For the Vite trailer use python3 tests/hosting.py http://127.0.0.1:5173/ --trailer-only
"""

import argparse
from pathlib import Path
from urllib.parse import urljoin, urlsplit

from playwright.sync_api import expect, sync_playwright
from realism import chromium


def preview(browser, site):
    """Link readers need the metadata before the game script runs."""
    page = browser.new_page(java_script_enabled=False)
    assert page.goto(site).ok
    canonical = page.locator('link[rel="canonical"]').get_attribute("href")
    assert canonical == "https://emerald-city-flight-a79d46.web.app/"

    def meta(key):
        field = "property" if key.startswith("og:") else "name"
        value = page.locator(f'meta[{field}="{key}"]').get_attribute("content")
        assert value, key
        return value

    assert meta("og:url") == canonical and meta("og:type") == "website"
    assert meta("twitter:card") == "summary_large_image"
    assert meta("og:title") == meta("twitter:title") == page.title()
    assert meta("og:description") == meta("twitter:description") == meta("description")
    assert meta("og:image:alt") == meta("twitter:image:alt")
    assert (
        meta("og:image")
        == meta("twitter:image")
        == canonical + "emerald-city-seattle.jpg"
    )
    assert meta("og:image:type") == "image/jpeg"
    assert (meta("og:image:width"), meta("og:image:height")) == ("1200", "630")
    for file in ("favicon.ico", "favicon.svg", "apple-touch-icon.png"):
        rel = "apple-touch-icon" if file.endswith(".png") else "icon"
        assert page.locator(f'link[rel="{rel}"][href="/{file}"]').count() == 1
        response = page.request.get(urljoin(site, file))
        assert response.ok and response.headers["content-type"].startswith(
            "image/"
        ), file
    # Read the file from the site under test, including the local emulator.
    response = page.goto(urljoin(site, urlsplit(meta("og:image")).path))
    assert response.ok and response.headers["content-type"].startswith("image/jpeg")
    assert page.locator("img").evaluate("i => [i.naturalWidth, i.naturalHeight]") == [
        1200,
        630,
    ]
    page.close()
    print("Static share preview, X card and tab icons passed")


def check(page, site, folder, trailer_only=False):
    def snap(name):
        if folder:
            folder.mkdir(parents=True, exist_ok=True)
            page.screenshot(
                path=folder / (name + ".jpg"), type="jpeg", quality=86, animations="disabled"
            )

    errors = []
    requests = []
    page.on("pageerror", lambda e: errors.append(str(e)))

    def record(request):
        # Vite's .mp3?import modules contain URL strings.
        if request.resource_type != "script":
            requests.append(urlsplit(request.url).path)

    page.on("request", record)
    response = page.goto(site)
    assert response.ok and "no-cache" in response.headers["cache-control"]
    watch = page.locator("#watchTrailer")
    expect(watch).to_be_visible()
    page.evaluate("document.fonts.ready")
    for w, h in [
        (320, 320),
        (320, 400),
        (390, 420),
        (480, 550),
        (320, 568),
        (375, 667),
        (667, 375),
        (540, 540),
        (768, 1024),
        (1280, 720),
    ]:
        page.set_viewport_size({"width": w, "height": h})
        assert page.evaluate(
            """() => {
          const note = document.querySelector('.fanNotice').getBoundingClientRect()
          const brand = document.querySelector('.flightLabel').getBoundingClientRect()
          if (!note.height || note.top < 0 || note.bottom > brand.top) return false
          const api = document.getElementById('apiChoice').getBoundingClientRect()
          const play = document.getElementById('play').getBoundingClientRect()
          if (api.top < play.bottom) return false
          for (const id of ['play','watchTrailer','useGL','useGPU']) {
            const el = document.getElementById(id)
            const r = el.getBoundingClientRect()
            if (r.x < 0 || r.y < 0 || r.right > innerWidth || r.bottom > innerHeight) return false
            if (!el.contains(document.elementFromPoint(r.x + r.width/2,r.y + r.height/2))) return false
          }
          return true
        }"""
        ), (w, h)
    snap("title")
    assert not any(p.startswith(("/media/", "/__local/")) or p.endswith(".mp4") for p in requests)
    movie = page.evaluate(
        """() => document.querySelector('meta[name=release-trailer]')?.content
            ?? '/emerald-city.mp4'"""
    )
    print(
        "Title transfer",
        page.evaluate(
            "performance.getEntriesByType('resource').reduce((n,e)=>n+e.encodedBodySize,0)"
        ),
    )
    watch.focus()
    page.keyboard.press("Enter")
    expect(page.locator("#trailer")).to_be_visible()
    video = page.locator("#trailer video")
    page.wait_for_function("document.querySelector('#trailer video').currentTime > 0.3")
    assert video.evaluate(
        "v => !v.muted && v.videoWidth===1920 && v.videoHeight===1080 && Math.abs(v.duration-36)<.1"
    )
    assert {p for p in requests if p.endswith(".mp4")} == {movie}
    # An unmuted video can still be missing its soundtrack.
    assert video.evaluate("v => v.volume > 0 && v.webkitAudioDecodedByteCount > 0")
    assert not any(p.endswith((".glb", ".mp3", ".webm")) for p in requests)
    video.evaluate("v => v.currentTime = 33.7")
    page.wait_for_function("document.querySelector('#trailer video').currentTime > 34")
    snap("trailer")
    page.keyboard.press("Escape")
    expect(page.locator("#trailer")).to_be_hidden()
    expect(watch).to_be_focused()
    assert video.evaluate("v => v.paused && !v.hasAttribute('src')")
    watch.click()
    page.click("#closeTrailer")
    expect(watch).to_be_focused()
    expect(page.locator("#play")).to_be_visible()
    assert not errors, errors[:3]
    print("Trailer playback, seeking, keyboard, focus, close and lazy loading passed", movie)
    if trailer_only:
        return
    requests.clear()
    page.click("#play")
    expect(page.locator("#arrival")).to_have_count(0, timeout=90000)
    expect(page.locator("#quality")).to_have_value("Ultra · Photorealistic")
    expect(page.locator("#characterStatus")).to_contain_text("19 motions • included suit")
    expect(page.locator("#view span")).to_have_text("Third person")
    assert len([p for p in requests if p.endswith("/DeltaPilot.glb")]) == 1
    assert not any(p.endswith((".mp4", ".webm")) or "/__local/" in p for p in requests)
    print(
        "Play transfer excluding trailer",
        page.evaluate(
            """performance.getEntriesByType('resource')
      .filter(e=>!e.name.endsWith('.mp4')).reduce((n,e)=>n+e.encodedBodySize,0)"""
        ),
    )
    snap("game")
    page.keyboard.press("v")
    expect(page.locator("#view span")).to_have_text("Helmet view")
    page.wait_for_timeout(350)
    snap("helmet")
    page.keyboard.press("p")
    page.click('[data-page="Credits"]')
    for name in ["Grant Riley", "AC/DC", "City of Seattle"]:
        expect(page.locator("#credits")).to_contain_text(name)
    expect(page.locator('#credits a[href="/NOTICE.txt"]')).to_be_visible()
    expect(page.locator("#characterCredit")).to_be_hidden()
    snap("credits")
    page.click("#resume")
    page.click("#settings")
    page.click("details:has(#characterFile) summary")
    expect(page.locator("#clipPreview")).to_be_hidden()
    page.click("#reloadSuit")
    expect(page.locator("#characterStatus")).to_contain_text(
        "19 motions • included suit", timeout=30000
    )
    assert not errors, errors[:3]
    print("DeltaPilot, views, credits and restore passed")


def recovery(page, site):
    """Hold the voice line past its deadline and lose two file requests."""
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    for pattern in ("**/*.mp4", "**/*.glb"):
        page.route(pattern, lambda r: r.fulfill(status=404, body="Unavailable"), times=1)
    page.add_init_script(
        """{
          const send = window.fetch.bind(window)
          window.fetch = async (...args) => {
            if (String(args[0]).endsWith('/intro.mp3'))
              await new Promise(resolve => window.resumeIntro = resolve)
            return send(...args)
          }
        }"""
    )
    page.goto(site)
    page.click("#watchTrailer")
    expect(page.locator("#trailer p")).to_be_visible()
    page.click("#closeTrailer")
    page.click("#play")
    expect(page.locator("#arrival")).to_have_count(0, timeout=90000)
    expect(page.locator("#characterStatus")).to_contain_text("Could not load")
    expect(page.locator("#greeting")).to_contain_text("Welcome home", timeout=12000)
    with page.expect_response("**/intro.mp3") as response:
        page.evaluate("window.resumeIntro()")
    assert response.value.ok and response.value.body()
    page.wait_for_timeout(400)
    expect(page.locator("#openingDialogue")).to_be_hidden()
    page.keyboard.press("Space")
    page.click("#settings")
    page.click("details:has(#characterFile) summary")
    expect(page.locator("#clipPreview")).to_be_hidden()
    page.click("#reloadSuit")
    expect(page.locator("#characterStatus")).to_contain_text("19 motions", timeout=30000)
    assert not errors, errors[:3]
    print("Trailer error, pilot retry, stalled audio and greeting fallback passed")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url", nargs="?", default="http://127.0.0.1:5055/")
    parser.add_argument("--output", type=Path)
    parser.add_argument("--recovery", action="store_true")
    parser.add_argument("--preview-only", action="store_true")
    parser.add_argument("--trailer-only", action="store_true")
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = chromium(pw, False)
        try:
            if args.recovery:
                recovery(browser.new_page(reduced_motion="no-preference"), args.url)
            elif args.trailer_only:
                check(browser.new_page(reduced_motion="reduce"), args.url, args.output, True)
            else:
                preview(browser, args.url)
                if not args.preview_only:
                    check(
                        browser.new_page(reduced_motion="reduce"), args.url, args.output
                    )
        finally:
            browser.close()
