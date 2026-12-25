"""Exercise weapon sound in a fresh Vite browser profile. No audio is saved.

    python3 tests/weapon_audio.py http://127.0.0.1:5173/ --webgpu --linked

Omit --linked for the single-emitter fallback. Omit --webgpu for WebGL.
"""

import argparse
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright
from realism import chromium


def exercise(page, linked):
    key = page.keyboard.press
    wait = page.wait_for_function
    ev = page.evaluate
    wait("window.sim?.reactor && !document.querySelector('#arrival')", timeout=90000)
    if linked:
        wait("sim.suit?.dual")
    key("ControlRight")
    wait("sim.audioBus()?.context.state === 'running' && !sim.audioBus().muted")
    # Observe actual samples and the master output, including silence. Leave
    # the flight mixer and browser's audio clock running normally.
    ev("""async () => {
        const bus = sim.audioBus()
        const bank = await bus.weapons
        if (!bank) throw Error('Missing weapon effects')
        window.shots = []
        const start = AudioBufferSourceNode.prototype.start
        AudioBufferSourceNode.prototype.start = function(when, offset, duration) {
            if (this.buffer === bank) {
                const shot = {offset, delay: when - this.context.currentTime}
                shots.push(shot)
                this.addEventListener('ended', () => shot.ended = true)
            }
            return start.apply(this, arguments)
        }
        const meter = bus.context.createAnalyser()
        bus.master.connect(meter)
        const data = new Float32Array(meter.fftSize)
        window.peak = () => {
            meter.getFloatTimeDomainData(data)
            return Math.max(...data)
        }
    }""")

    def resume():
        page.click("#resume")
        wait("!sim.audioBus().muted")

    page.keyboard.down("x")
    wait("sim.reactor.state.amount > .4 && peak() > .02")
    key("p")
    page.keyboard.up("x")
    wait("!sim.reactor.state.charging && peak() === 0")
    resume()
    assert ev("!shots.length && !sim.reactor.state.power")

    key("1")
    key("Enter")
    wait("shots.some(s => s.delay > .2)")
    key("p")
    wait("shots.every(s => s.ended) && peak() === 0")
    first = ev("shots")
    assert len(first) == (3 if linked else 2), first
    assert .25 < first[-1]["delay"] < .4
    assert all(s["delay"] < .01 for s in first[:-1])

    # A muted shot still hits the building. It must never be queued for later.
    page.click('[data-page="Settings"]')
    page.locator("#volume").press("Home")
    page.click("#resume")
    wait("!document.querySelector('#panel').open && sim.audioBus().muted")
    page.wait_for_timeout(400)
    ev("window.target = sim.buildings.find(b => b.hp < 3)")
    hp = ev("target.hp")
    key("Enter")
    wait("before => target.hp < before", arg=hp)
    assert ev("peak() === 0 && shots.length") == len(first)
    key("p")
    page.click('[data-page="Settings"]')
    page.locator("#volume").press("End")
    resume()
    page.wait_for_timeout(400)
    assert ev("shots.length") == len(first)

    page.keyboard.down("x")
    wait("sim.reactor.state.amount === 1")
    page.keyboard.up("x")
    wait("!target.hp && shots.filter(s => s.delay > .2).length === 3")
    last = ev("shots.slice(-3)")
    assert last[0]["delay"] < .01 and last[1]["offset"] == first[-1]["offset"]
    assert len({s["offset"] for s in last}) == 3
    wait("peak() > .04")
    key("r")
    wait("shots.every(s => s.ended)", timeout=1200)
    print("Charge cancellation, palm playback, delayed contact, mute, collapse and reset passed")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url", nargs="?", default="http://127.0.0.1:5173/")
    parser.add_argument("--webgpu", action="store_true")
    parser.add_argument("--linked", action="store_true")
    args = parser.parse_args()
    url = urlsplit(args.url)
    if url.hostname not in ("127.0.0.1", "localhost", "::1") or url.scheme != "http":
        parser.error("Use a local Vite server")
    errors = []
    with sync_playwright() as pw:
        browser = chromium(pw, False)
        try:
            page = browser.new_page(viewport={"width": 1280, "height": 720})
            page.set_default_timeout(8000)
            page.on("pageerror", lambda e: errors.append(str(e)))
            api = "webgpu" if args.webgpu else "webgl"
            query = "qa&start=tower-approach&renderer=" + api + ("" if args.linked else "&manual")
            page.goto(url._replace(query=query, fragment="").geturl())
            exercise(page, args.linked)
            assert page.evaluate("!!sim.renderer.backend?.isWebGPUBackend") == args.webgpu
            assert not errors, errors
        finally:
            browser.close()


if __name__ == "__main__":
    main()
