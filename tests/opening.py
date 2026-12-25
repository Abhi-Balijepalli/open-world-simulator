"""Check the real Play gesture, voice, replay, skip, mute and fallback.

Run python3 tests/opening.py http://127.0.0.1:5173/ --webgpu
Use --linked with a local pilot and greeting. No recordings are saved.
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
          const start = AudioBufferSourceNode.prototype.start
          AudioBufferSourceNode.prototype.start = function(...args) {
            if (!this.loop && this.buffer) lines.push(this.buffer.duration)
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
    engine = "webgpu" if args.webgpu else "webgl"
    url = args.url.rstrip("/") + "/?renderer=" + engine + ("" if args.linked else "&manual")
    page.goto(url)
    expect(page.locator("#gameTitle")).to_have_text("Iron Man Open World Simulator")
    assert page.evaluate("!window.output")
    page.click("#play")
    expect(page.locator("#arrival")).to_have_count(0, timeout=90000)
    expect(page.locator("#cinema")).to_be_visible()
    line = (
        "Welcome home, sir." if args.linked else "Welcome, sir. Your suit is in good condition."
    )
    expect(page.locator("#greeting")).to_have_text(line)
    assert page.evaluate("output.context.state") == "running"
    page.wait_for_function("peak() > .025", timeout=3800)
    durations = page.evaluate("lines")
    assert len(durations) == 2 and 1.8 < durations[0] < 2.1, durations
    if args.linked:
        assert 0.75 < durations[1] < 1.4
    else:
        assert 3.7 < durations[1] < 4.1
    expect(page.locator("#preflight")).to_be_visible()
    expect(page.locator("#cinema")).to_be_hidden(timeout=20000)
    expect(page.locator("#alt")).to_have_text("185")
    expect(page.locator("#energy")).to_have_text("100%")
    expect(page.locator("#hud")).to_be_visible()
    page.wait_for_function("peak() > .0002")
    key = page.keyboard.press
    key("p")
    page.wait_for_function("peak() < .000001")
    page.click("#replay")
    page.wait_for_function("lines.length === 4")
    key("Space")
    expect(page.locator("#cinema")).to_be_hidden()
    expect(page.locator("#alt")).to_have_text("185")
    key("p")
    page.click("#replay")
    page.click("#skipIntro")
    expect(page.locator("#cinema")).to_be_hidden()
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
    assert page.evaluate("lines.length === 0")
    assert not errors, errors[:3]
    print(
        engine,
        line,
        durations,
        "handoff, pause, replay, skip, mute, movement, reduced motion passed",
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("url", nargs="?", default="http://127.0.0.1:5173/")
    parser.add_argument("--linked", action="store_true")
    parser.add_argument("--webgpu", action="store_true")
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = chromium(pw, False)
        try:
            play(browser.new_page(viewport={"width": 1280, "height": 800}), args)
        finally:
            browser.close()
