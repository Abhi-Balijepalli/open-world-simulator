"""Play through Broad Street cleanup with real keyboard and map controls.

Run python3 tests/cleanup.py http://127.0.0.1:5173/ --renderer webgpu
against the development server. Add --pilot to exercise a linked local pilot.
No screenshots or models are saved.
"""

import argparse
from playwright.sync_api import sync_playwright
from realism import chromium


def play(page, args):
    ev = page.evaluate
    wait = page.wait_for_function
    press = page.keyboard.press
    url = args.url.rstrip("/") + "/?qa&renderer=" + args.renderer + "&start=street-cleanup"
    page.goto(url if args.pilot else url + "&manual", wait_until="domcontentloaded")
    wait("window.sim?.p && !document.querySelector('#arrival')", timeout=90000)
    page.set_default_timeout(8500)
    prompt = "!document.querySelector('#cleanup').hidden"
    wait(prompt)
    if args.pilot:
        wait("sim.suit?.state")
    else:
        assert not ev("!!sim.suit")
    assert ev("!!sim.renderer.backend?.isWebGPUBackend") == (args.renderer == "webgpu")
    print(
        ev(
            """() => ({
        device:document.querySelector('#device').innerText,
        quality:sim.pref.selectedOptions[0].text,
        bins:sim.cleanup.sites.length,
        items:sim.cleanup.sites.reduce((n,s)=>n+s.pieces.length,0),
        size:[sim.renderer.domElement.width,sim.renderer.domElement.height]
    })"""
        ),
        flush=True,
    )

    def visit(name="Broad Street bench"):
        press("m")
        page.select_option("#viewpoint", label=name)
        page.click("#visit")
        wait("!document.querySelector('#panel').open && sim.p.grounded")
        page.wait_for_timeout(200)

    def carry():
        wait(prompt)
        press("z")
        wait(
            "sim.cleanup.held && document.querySelector('#cleanupAction').textContent==='Toss in bin' && "
            + prompt
        )

    press("Shift+z")
    assert ev("!sim.cleanup.held")
    carry()
    press("p")
    press("z")
    assert ev("sim.cleanup.held && !sim.cleanup.held.arc && !sim.cleanup.held.queued")
    press("p")
    press("Shift+z")
    wait("!sim.cleanup.held && " + prompt)
    assert ev("sim.cleanup.total===0")
    ev(
        """() => {
      window.framesDuringCleanup = []
      function sample(t) {
        framesDuringCleanup.push(t)
        if(framesDuringCleanup.length<241) requestAnimationFrame(sample)
      }
      requestAnimationFrame(sample)
    }"""
    )
    kinds = set()
    for i in range(4):
        wait(prompt)
        assert page.inner_text("#cleanupCount") == f"{i} / 4"
        if i == 0:
            press("z")
            press("z")
        else:
            carry()
            press("v")
            page.wait_for_timeout(150)
            press("z")
        wait("!!sim.cleanup.held?.arc")
        kinds.add(ev("sim.cleanup.held.item.kind"))
        press("z")
        press("Shift+z")
        assert ev("sim.cleanup.total") == i
        wait(f"!sim.cleanup.held && sim.cleanup.total === {i+1}")
    assert kinds == {"can", "cup", "carton", "bag"}
    assert page.is_hidden("#cleanup")
    print(
        "cleanup",
        ev(
            """() => {
      const t=framesDuringCleanup, n=t.length-1
      const ms=t.slice(1).map((v,i)=>v-t[i]).sort((a,b)=>a-b)
      return {frames:n, fps:Math.round(10000*n/(t[n]-t[0]))/10, p95:ms[Math.ceil(n*.95)-1]}
    }"""
        ),
        flush=True,
    )
    visit("Broad Street bus stop")
    carry()
    press("r")
    wait("!sim.cleanup.held")
    assert ev("sim.cleanup.total===4")
    visit()
    assert page.is_hidden("#cleanup")
    press("z")
    assert ev("!sim.cleanup.held && sim.cleanup.total===4")
    press("p")
    page.click("#reset")
    visit()
    wait(prompt)
    assert ev("sim.cleanup.total===0")
    carry()
    press("f")
    wait("!sim.p.grounded && !sim.cleanup.held")
    press("z")
    assert ev("!sim.cleanup.held && !sim.cleanup.total")
    visit()
    wait(prompt)
    # Exercise the same particle contact used for a hard landing, at a known point.
    ev(
        """() => {
      const q=sim.cleanup.loose.find(q=>q.kind==='can')
      window.disturbed = {q, x:q.x, y:q.y, z:q.z}
      sim.particles.emit('impact',q.x,q.y,q.z,0,0,1)
    }"""
    )
    wait("Math.abs(disturbed.q.y-disturbed.y)>0.01")
    wait(
        "!disturbed.q.tilt && Math.hypot(disturbed.q.x-disturbed.x,disturbed.q.z-disturbed.z)>0.03"
    )
    assert ev("sim.cleanup.total===0 && !disturbed.q.disposed")
    visit("Broad Street bus stop")
    for i in range(2):
        carry()
        press("z")
        wait(f"sim.cleanup.total === {i+1} && " + prompt)
    assert page.inner_text("#cleanupAction").startswith("Walk to coffee cup")
    assert page.is_hidden("#cleanup kbd")
    press("z")
    assert ev("!sim.cleanup.held")
    page.keyboard.down("w")
    try:
        wait("!document.querySelector('#cleanup kbd').hidden")
        page.wait_for_timeout(230)
    finally:
        page.keyboard.up("w")
    for i in range(2):
        carry()
        press("z")
        wait(f"sim.cleanup.total === {i+3}")
    assert page.is_hidden("#cleanup")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url", nargs="?", default="http://127.0.0.1:5173/")
    parser.add_argument("--renderer", choices=("webgl", "webgpu"), default="webgpu")
    parser.add_argument("--pilot", action="store_true")
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = chromium(pw, False)
        page = browser.new_page(viewport={"width": 1440, "height": 900})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on(
            "console",
            lambda m: errors.append(m.text) if m.type in ("warning", "error") else None,
        )
        try:
            play(page, args)
            print(
                "Passed",
                browser.version,
                args.renderer,
                "local pilot" if args.pilot else "public view",
            )
        finally:
            browser.close()
            assert not errors, errors[:5]
