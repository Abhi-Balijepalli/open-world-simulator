"""Visit northern Seattle, fly from Interbay to Ballard, check both fog banks.

    python3 tests/north_flight.py http://127.0.0.1:5173/ --renderer webgpu
"""

import argparse
import base64
import json
from pathlib import Path

from playwright.sync_api import sync_playwright
from realism import chromium


def flight(page, args):
    page.set_default_timeout(90000)
    page.goto(args.url.rstrip("/") + "/?qa&manual&renderer=" + args.renderer)
    page.wait_for_function("window.sim?.p && document.getElementById('alt').textContent")
    ev = page.evaluate
    keyboard = page.keyboard
    report = ev(
        """() => ({
      gpu: sim.renderer.backend?.isWebGPUBackend ? 'webgpu' : 'webgl',
      vendor:sim.renderer.backend?.device?.adapterInfo?.vendor || 'WebGL 2',
      size:[sim.renderer.domElement.width, sim.renderer.domElement.height],
      buildings:sim.buildings.length, quality:sim.pref.selectedOptions[0].text,
      camera:[], edges:[],
    })"""
    )
    print(report, flush=True)
    assert report["gpu"] == args.renderer
    assert report["buildings"] > 40_000

    def shot(name):
        page.screenshot(path=args.output / (name + ".jpg"), type="jpeg", quality=94)

    def visit(name):
        keyboard.press("m")
        page.get_by_label("Start from").select_option(label=name)
        page.get_by_role("button", name="Go there").click()
        page.wait_for_function("!document.getElementById('panel').open")
        page.wait_for_timeout(700)

    keyboard.press("y")
    for name, slug in (
        ("Seattle Center lawn", "lawn"),
        ("Ballard Locks", "locks"),
        ("Under Ballard Bridge", "under"),
        ("Ballard Commons Park", "park"),
        ("Ballard", "ballard"),
        ("Ballard Bridge", "bridge"),
        ("Interbay", "interbay"),
    ):
        visit(name)
        region = page.locator("#district").text_content()
        timings = ev(
            """async () => {
          const t=[]
          for(let i=0;i<=90;i++) t.push(await new Promise(requestAnimationFrame))
          const d=t.slice(1).map((v,i)=>v-t[i]).sort((a,b)=>a-b)
          return {hz:90000/(t[90]-t[0]), p95:d[85]}
        }"""
        )
        shot(slug)
        report["camera"].append(dict(name=name, region=region, **timings))
        print(name, region, timings, flush=True)
        if name in ("Ballard", "Interbay"):
            assert region == name
    keyboard.press("m")
    url = ev("document.getElementById('bigMap').toDataURL()")
    (args.output / "map.png").write_bytes(base64.b64decode(url.split(",")[1]))
    page.locator("#resume").click()
    # Launch on a level heading along 15th Avenue. No QA pose changes
    # are needed between Interbay, Salmon Bay and the northern edge.
    visit("Interbay to Ballard")
    ev(
        """() => {
        window.route = {from:performance.now(), samples:0, districts:[]}
        function sample(){
          const name = document.querySelector('#district').textContent
          route.samples++
          if(route.districts.at(-1)!==name)route.districts.push(name)
          if(name==='Ballard'){
            route.ms=performance.now()-route.from
            route.hz=route.samples*1000/route.ms
          } else requestAnimationFrame(sample)
        }
        requestAnimationFrame(sample)
    }"""
    )
    keyboard.down("Shift")
    keyboard.down("w")
    page.wait_for_function(
        "route.ms || document.querySelector('#notice').textContent.startsWith('Map edge')",
        timeout=35000,
    )
    report["flight"] = ev("route")
    print(report["flight"], flush=True)
    assert report["flight"]["districts"] == ["Interbay", "Salmon Bay", "Ballard"]
    page.wait_for_function("sim.scene.fog.density>0.0012")
    shot("approach")
    keyboard.press("y")
    for edge, limit, direction in (("north", -6710, "south"), ("south", 3010, "north")):
        if edge == "south":
            ev(
                """() => Object.assign(sim.p,sim.grid(47.601,-122.366),{
               y:140, vx:0, vy:0, vz:0, yaw:Math.PI/6, pitch:0, grounded:false
            })"""
            )
            keyboard.down("w")
        page.wait_for_function("sim.scene.fog.density>0.0129 && sim.p.speed<5", timeout=20000)
        state = ev(
            """() => ({south:sim.p.z*Math.sqrt(.75)-sim.p.x*.5,
            density:sim.scene.fog.density, altitude:sim.p.y, message:document.querySelector('#notice').textContent})"""
        )
        report["edges"].append(state)
        print(edge, state, flush=True)
        assert 0 <= (state["south"] - limit) * (1 if edge == "north" else -1) < 4
        assert 135 < state["altitude"] < 145
        assert state["message"].endswith("turn " + direction)
        shot(edge)
        keyboard.up("w")
        keyboard.down("s")
        page.wait_for_function(
            "sim.scene.fog.density<0.0002 && !document.querySelector('#notice').textContent.startsWith('Map edge')",
            timeout=9000,
        )
        keyboard.up("s")
    keyboard.up("Shift")
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url", nargs="?", default="http://127.0.0.1:5173/")
    parser.add_argument("--renderer", choices=("webgpu", "webgl"), default="webgpu")
    parser.add_argument("--output", type=Path, default=Path("test-results/north"))
    args = parser.parse_args()
    args.output.mkdir(exist_ok=True, parents=True)
    with sync_playwright() as pw:
        browser = chromium(pw, False)
        page = browser.new_page(viewport={"width": 1440, "height": 900})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        results = flight(page, args)
        browser.close()
        assert not errors, errors
        (args.output / "report.json").write_text(json.dumps(results, indent=2) + "\n")


if __name__ == "__main__":
    main()
