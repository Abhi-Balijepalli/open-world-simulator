"""Alternate the same simulation steps between two local dev builds.

    python3 tests/paired_flight.py 5186 5187 [--ultra] [--webgpu]

Both servers need the same linked local pilot. Requires Playwright, Pillow
and NumPy. This measures batch throughput. Use fast_flight.py for live FPS.
Frames are compared in memory, never written to disk.
"""

import argparse
import base64
import io
from statistics import mean, median

import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright

from realism import chromium


def intercept_loop(route):
    # Intercept only Vite's test response. Production needs no manual clock.
    response = route.fetch()
    source = response.text()
    loop = "await renderer.setAnimationLoop((now) => tick(now));"
    assert source.count(loop) == 1, "Update the test for this version of main.ts"
    route.fulfill(
        response=response, body=source.replace(loop, "window.stepGame=dt=>tick(last+dt);")
    )


INSTALL = """() => {
    const {renderer:r, p} = sim
    const dev = r.backend?.device, gl = dev ? null : r.getContext()
    const data = new Uint8Array(4)
    const wall = performance.now.bind(performance)
    let time = 10000
    performance.now = () => time
    window.sampleBlock = async ([steps, capture]) => {
        const start = wall()
        for (let i = 0; i < steps; i++) {
            // Stay just under two physics substeps despite float rounding.
            time += 16.6665
            if (dev) {
                // Mirror Three r180 Animation.update per simulated frame.
                // Otherwise skinning and instances update once per *batch*.
                r._nodes.nodeFrame.update()
                r.info.frame = r._nodes.nodeFrame.frameId
            }
            stepGame(16.6665)
        }
        const image = capture ? r.domElement.toDataURL('image/png').split(',')[1] : null
        if (dev) await dev.queue.onSubmittedWorkDone()
        else {
            gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,data)
            if (gl.getError()) throw Error('WebGL frame failed')
        }
        return [(wall()-start)/steps, p.z, p.speed, image]
    }
    return [r.domElement.width, r.domElement.height, !!dev, !!sim.suit]
}"""


def load(browser, port, args, failures):
    page = browser.new_page(viewport={"width": 1440, "height": 900}, device_scale_factor=2)
    page.on("pageerror", lambda e: failures.append(str(e)))
    page.on("console", lambda m: failures.append(m.text) if m.type == "error" else None)
    quality = 3 if args.ultra else 2
    page.add_init_script(
        """{let seed=7311
        Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)}
        localStorage.setItem('emerald.volume','0')
        """
        + f"""localStorage.setItem('emerald.settings','[{quality},5,false,0,"sunset",true]')"""
    )
    page.route("**/src/main.ts*", intercept_loop)
    api = "webgpu" if args.webgpu else "webgl"
    page.goto(f"http://127.0.0.1:{port}/?qa&renderer={api}&start=needle-flyby")
    page.wait_for_function(
        'window.stepGame && window.sim?.suit && !document.querySelector("#arrival")', timeout=90000
    )
    dims = [2880, 1800] if args.ultra else [1944, 1215]
    assert page.evaluate(INSTALL) == [*dims, args.webgpu, True]
    return page


def pixels(encoded):
    with Image.open(io.BytesIO(base64.b64decode(encoded))) as image:
        return np.asarray(image.convert("RGB"), dtype=np.int16)


def compare(pages):
    def block(count, capture=False, reverse=False):
        samples = [
            p.evaluate("a=>sampleBlock(a)", [count, capture])
            for p in (pages[::-1] if reverse else pages)
        ]
        a, b = samples[::-1] if reverse else samples
        assert abs(a[1] - b[1]) < 0.01 and abs(a[2] - b[2]) < 0.01, "Pilot paths diverged"
        if capture:
            delta = np.abs(pixels(a[3]) - pixels(b[3])).max(axis=2)
            print(
                f"{a[2]:.1f} m/s • {np.count_nonzero(delta)} pixels differ • "
                f"{np.count_nonzero(delta > 2)} over 2/255 • peak {delta.max()}/255"
            )
        return a[0], b[0]

    block(5, capture=True)
    for page in pages:
        page.keyboard.down("Shift")
        page.keyboard.down("w")
    times = []
    for i in range(10):
        times.append(block(12, reverse=i % 2 == 0))
        if i in (2, 5, 9):
            block(1, capture=True)
    for page in pages:
        page.keyboard.down("b")
        page.keyboard.up("Shift")
        page.keyboard.up("w")
    block(21, capture=True)
    old, new = zip(*times)
    change = median(100 * (b / a - 1) for a, b in times)
    print(f"Mean {mean(old):.2f} → {mean(new):.2f} ms/frame • median paired change {change:+.1f}%")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("ports", nargs=2, type=int)
    parser.add_argument("--ultra", action="store_true")
    parser.add_argument("--webgpu", action="store_true")
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = chromium(pw, False)
        errors = []
        try:
            compare([load(browser, port, args, errors) for port in args.ports])
            assert not errors, errors
        finally:
            browser.close()
