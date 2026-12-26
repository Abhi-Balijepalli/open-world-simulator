"""Check the real Play gesture, live approach, sound, replay, skip and mute.

Run python3 tests/opening.py http://127.0.0.1:5173/ --webgpu
Use --linked with the hosted pack or a local greeting or intro. No recordings are saved.
"""

import argparse
from playwright.sync_api import expect, sync_playwright
from realism import chromium


def play(page, args):
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
    page.set_default_timeout(20000)
    page.add_init_script(
        """{
          window.lines = []
          window.cues = []
          window.flight = { climbs: [] }
          const marked = name => performance.getEntriesByName('emerald:' + name).length > 0
          const loading = () => !marked('ready')
          // Hold the GPU acknowledgement on the first Play. Neither the
          // score nor the flight can start just because compilation returned.
          if (performance.getEntriesByType('navigation')[0]?.type !== 'reload') {
            let hold = true, release
            const done = new Promise(resolve => release = resolve)
            window.releaseGPU = () => { hold = false; release() }
            const paused = () => hold && marked('frame') && (flight.gpuHeld = true)
            const gl = WebGL2RenderingContext.prototype
            const wait = gl.clientWaitSync
            gl.clientWaitSync = function(...args) {
              return paused() ? this.TIMEOUT_EXPIRED : wait.apply(this, args)
            }
            if (window.GPUQueue) {
              const submit = GPUQueue.prototype.onSubmittedWorkDone
              GPUQueue.prototype.onSubmittedWorkDone = function(...args) {
                const work = submit.apply(this, args)
                return paused() ? work.then(() => done) : work
              }
            }
          }
          // Observe the live speedometer even while the instruments are
          // hidden. The bay pass slows below 665 km/h before it accelerates
          // through 678 km/h on the first frame of the shore curve.
          document.addEventListener('DOMContentLoaded', () => {
            const speed = document.querySelector('#spd')
            let slowed = false
            new MutationObserver(() => {
              if (!window.output || document.querySelector('#cinema').hidden) return
              const value = Number(speed.textContent)
              // A replay jumps from the final hover back to cruising speed.
              if (value > 900) {
                flight.moving = true
                slowed = false
              }
              if (value > 0 && value < 665) slowed = true
              if (slowed && value >= 678) {
                flight.climbs.push(output.context.currentTime)
                slowed = false
              }
            }).observe(speed, {childList:true})
          })
          const start = AudioBufferSourceNode.prototype.start
          AudioBufferSourceNode.prototype.start = function(...args) {
            if (!this.loop && this.buffer) {
              if (!lines.length) flight.audioDuringLoad = loading()
              lines.push(this.buffer.duration)
              cues.push(args[0] ?? this.context.currentTime)
            }
            return start.apply(this, args)
          }
          const connect = AudioNode.prototype.connect
          AudioNode.prototype.connect = function(out, ...args) {
            if (out instanceof AudioDestinationNode) {
              window.output = out.context.createAnalyser()
              connect.call(this, output)
              const data = new Float32Array(output.fftSize)
              window.peak = () => {
                output.getFloatTimeDomainData(data)
                return Math.max(...data)
              }
            }
            return connect.call(this, out, ...args)
          }
        }"""
    )
    if args.delay_intro:
        # A slow CDN response should still play with the live approach. Hold
        # the sky too, so even a fast machine is preparing the renderer.
        page.add_init_script(
            """if (performance.getEntriesByType('navigation')[0]?.type !== 'reload') {
              const fetchFile = window.fetch.bind(window)
              window.fetch = async (...args) => {
                const path = String(args[0]?.url ?? args[0])
                const delay = path.endsWith('/intro.mp3') ? 1850 : path.endsWith('.hdr') ? 2200 : 0
                const request = fetchFile(...args)
                if (delay) await new Promise(resolve => setTimeout(resolve, delay))
                return request
              }
            }"""
        )
    engine = "webgpu" if args.webgpu else "webgl"
    url = args.url.rstrip("/") + "/?renderer=" + engine + ("" if args.linked else "&manual")
    media = []
    page.on(
        "request",
        lambda r: (
            media.append(r.url)
            if r.resource_type == "media" or r.url.endswith(".mp3")
            else None
        ),
    )
    page.goto(url)
    expect(page).to_have_title("Emerald City — Seattle Flight Simulator")
    expect(page.locator("#gameTitle")).to_have_text("Emerald City Seattle Flight Simulator")
    expect(page.get_by_role("note")).to_have_text("Strictly non-commercial A fan project built for fun.")
    assert page.evaluate("!window.output") and not media, media

    def linked(name):
        return args.linked and bool(
            page.locator(f'meta[name="local-{name}"], meta[name="release-{name}"]').count()
        )

    scene = linked("intro")
    scored = scene and linked("score")
    page.click("#play")
    page.wait_for_function("flight.gpuHeld", timeout=90000)
    expect(page.locator("#arrivalStatus")).to_have_text("Rendering first frame")
    expect(page.locator("#activeApi")).to_contain_text("Ultra")
    expect(page.locator("#hud")).to_be_hidden()
    expect(page.locator("#cinema")).to_be_hidden()
    expect(page.locator("#openingDialogue")).to_be_hidden()
    expect(page.locator("#bayApproach")).to_have_count(0)
    assert page.evaluate("lines.length === 0 && peak() === 0")
    assert page.evaluate("!performance.getEntriesByName('emerald:ready').length")
    page.evaluate("releaseGPU()")
    expect(page.locator("#arrival")).to_have_count(0, timeout=90000)
    expect(page.locator("#cinema")).to_be_visible()
    expect(page.locator("#hud")).to_be_hidden()
    page.wait_for_function("flight.moving")
    expect(page.locator("#world")).to_be_visible()
    assert not any(url.endswith((".webm", ".mp4")) for url in media), media
    assert page.evaluate("output.context.state") == "running"
    if scene:
        assert not page.evaluate("flight.audioDuringLoad")
        expect(page.locator("#greeting")).to_be_empty()
        if scored:
            page.wait_for_function("flight.climbs.length === 1 && cues.length === 2")
            check_splice(page)
        durations = page.evaluate("lines")
        assert len(durations) == (2 if scored else 1) and durations[0] > 5, durations
    else:
        line = (
            "Welcome home, sir."
            if args.linked
            else "Welcome, sir. Your suit is in good condition."
        )
        expect(page.locator("#greeting")).to_have_text(line, timeout=12000)
        page.wait_for_function("peak() > .025", timeout=3800)
        durations = page.evaluate("lines")
        assert len(durations) == 2 and 1.8 < durations[0] < 2.1, durations
        if args.linked:
            assert 0.75 < durations[1] < 1.4
        else:
            assert 3.7 < durations[1] < 4.1
    expect(page.locator("#preflight")).to_be_visible(timeout=16000)
    expect(page.locator("#hud")).to_be_hidden()
    assert page.evaluate("flight.climbs.length") == 1
    expect(page.locator("#cinema")).to_be_hidden(timeout=20000)
    assert page.evaluate("lines") == durations, "Duplicate greeting"
    expect(page.locator("#alt")).to_have_text("185")
    expect(page.locator("#energy")).to_have_text("100%")
    expect(page.locator("#hud")).to_be_visible()
    page.wait_for_function("peak() > .0002")
    key = page.keyboard.press
    key("p")
    page.wait_for_function("peak() < .000001")
    page.click("#replay")
    page.wait_for_function("n => lines.length === n", arg=2 * len(durations))
    page.wait_for_function("peak() > .025")
    assert page.evaluate("lines") == durations * 2
    if scored:
        page.wait_for_function("flight.climbs.length === 2")
        check_splice(page)
    key("Space")
    expect(page.locator("#cinema")).to_be_hidden()
    expect(page.locator("#alt")).to_have_text("185")
    key("p")
    page.click("#replay")
    page.click("#skipIntro")
    expect(page.locator("#cinema")).to_be_hidden()
    # A skip before the textures arrive should cancel both stages of the opening.
    sky = []
    page.route("**/*.hdr", lambda route: sky.append(route), times=1)
    page.reload()
    page.click("#play")
    expect(page.locator("#arrivalStatus")).to_have_text(
        "Loading textures and pilot", timeout=60000
    )
    expect(page.locator("#skipApproach")).to_be_visible()
    key("Escape")
    expect(page.locator("#openingDialogue")).to_be_hidden()
    if scene:
        page.wait_for_function("peak() === 0", timeout=1800)
    sky[0].continue_()
    expect(page.locator("#arrival")).to_have_count(0, timeout=90000)
    expect(page.locator("#cinema")).to_be_hidden()
    expect(page.locator("#alt")).to_have_text("185")
    assert page.evaluate("lines.length === 0 && !flight.moving")
    key("p")
    page.click('[data-page="Settings"]')
    slider = page.locator("#volume")
    slider.press("Home")
    expect(slider).to_have_value("0")
    page.click("#resume")
    # Allow for the 35 ms volume ramp and the analyser's preceding 2048 samples.
    page.wait_for_function("peak() === 0", timeout=1000)
    page.keyboard.down("w")
    page.wait_for_function("+document.querySelector('#spd').textContent > 25")
    page.keyboard.up("w")
    assert page.evaluate("peak()") < 0.000001
    page.reload()
    expect(slider).to_have_value("0")
    page.emulate_media(reduced_motion="reduce")
    page.click("#play")
    expect(page.locator("#arrival")).to_have_count(0, timeout=90000)
    expect(page.locator("#cinema")).to_be_hidden()
    assert page.evaluate("lines.length === 0 && !flight.moving")
    assert not any(url.endswith((".webm", ".mp4")) for url in media), media
    assert not errors, errors[:3]
    print(
        engine,
        "GPU gate, live bay flight and audio",
        durations,
        "handoff, pause, replay, skip, mute, movement, reduced motion passed",
    )


def check_splice(page):
    prelude, scheduled, duration, climb = page.evaluate(
        "[cues.at(-2), cues.at(-1), lines.at(-2), flight.climbs.at(-1)]"
    )
    # Allow one slow display frame between the speedometer update and the
    # audio clock. The two audio segments should never overlap.
    assert scheduled >= prelude + duration - 0.001
    assert abs(scheduled - climb - 0.53) < 0.08, (scheduled, climb)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("url", nargs="?", default="http://127.0.0.1:5173/")
    parser.add_argument("--linked", action="store_true")
    parser.add_argument("--delay-intro", action="store_true")
    parser.add_argument("--webgpu", action="store_true")
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = chromium(pw, False)
        try:
            play(browser.new_page(viewport={"width": 1280, "height": 800}), args)
        finally:
            browser.close()
