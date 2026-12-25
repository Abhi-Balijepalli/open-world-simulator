"""Check the ambient street layer on the development server with Python Playwright.

    python3 tests/street_clutter.py http://127.0.0.1:5173/ --renderer webgpu
    python3 tests/street_clutter.py --renderer webgl

The optional --pilot run never saves frames.
"""

import argparse
from pathlib import Path
from playwright.sync_api import sync_playwright
from realism import chromium


def inspect(page, args):
    ev = page.evaluate
    wait = page.wait_for_function
    press = page.keyboard.press
    start = args.url.rstrip("/") + "/?qa&start=broad-street-curb&renderer=" + args.renderer
    page.goto(start if args.pilot else start + "&manual", wait_until="domcontentloaded")
    wait("window.sim?.clutter && !document.querySelector('#arrival')", timeout=90000)
    page.set_default_timeout(6000)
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
      service:sim.clutter.areas.filter(p=>p.source==='service').length,
      delivery:sim.clutter.areas.filter(p=>p.source==='delivery').length
    })"""
        ),
        flush=True,
    )

    def shot(name):
        if args.output and not args.pilot:
            page.screenshot(path=args.output / (name + ".jpg"), type="jpeg", quality=95)

    def visit(name):
        press("m")
        page.select_option("#viewpoint", label=name)
        page.click("#visit")
        wait("!document.querySelector('#panel').open")
        page.wait_for_timeout(260)

    def ambient():
        press("z")
        assert page.is_hidden("#cleanup") and page.is_hidden("#cleanupTarget")
        assert ev("!sim.cleanup.held && sim.cleanup.total===0")
        assert ev("!document.querySelector('#notice').innerText.includes('litter')")

    # Check every large placement, including areas that have not streamed in.
    audit = ev(
        """() => {
      const bins=sim.clutter.areas.filter(q=>q.source==='service')
      const props=sim.clutter.areas.flatMap(q=>q.cargo)
      const mesh=sim.scene.children.filter(q=>q.name.startsWith('Curb detail'))
      const height=q=>Math.abs(q.y-sim.pavementHeight(q.x,q.z))
      return [bins.length,props.length,Math.max(...props.map(height)),
        Math.min(...bins.map((a,i)=>Math.min(...bins.slice(i+1).map(b=>Math.hypot(a.x-b.x,a.z-b.z))))),
        mesh.length,mesh.every(m=>m.isInstancedMesh && m.count<=m.instanceMatrix.count)]
    }"""
    )
    print(
        "bins, props, largest height error, minimum spacing, batches, instancing",
        audit,
        flush=True,
    )
    assert audit[0] > 100 and audit[1] > 700 and audit[2] < 0.002 and audit[3] >= 34
    assert audit[4] <= 11 and audit[5]

    page.wait_for_timeout(300)
    shot("chase")
    press("v")
    for name, area, material in [
        ("Broad Street curb", "broad", "recycling"),
        ("Fifth Avenue shops", "fifth", "waste"),
        ("Ballard curbside", "ballard", "waste"),
    ]:
        if area != "broad":
            visit(name)
        page.wait_for_timeout(350)
        ambient()
        assert ev(
            """k=>sim.clutter.cargo.some(q=>q.kind===k &&
          Math.hypot(q.x-sim.p.x,q.z-sim.p.z)<5)""",
            material,
        )
        assert ev("sim.clutter.scraps.length && sim.clutter.scraps.some(q=>q.kind==='leaf')")
        assert ev("sim.clutter.scraps.every(q=>Math.abs(sim.pavementHeight(q.x,q.z)-q.y)<.005)")
        shot(area)
        print(
            area,
            ev(
                """async()=>{const frame=()=>new Promise(requestAnimationFrame)
          const t=[await frame()]
          for(let i=0;i<144;i++)t.push(await frame())
          const dt=t.slice(1).map((v,i)=>v-t[i]).sort((a,b)=>a-b)
          return {fps:Math.round(1440000/(t[144]-t[0]))/10,p95:Math.round(dt[136]*10)/10}
        }"""
            ),
            flush=True,
        )

    visit("Broad Street bench")
    ambient()
    press("h")
    assert not page.locator("[data-cleanup]:visible").count()
    press("h")
    visit("Broad Street bus stop")
    ambient()
    shot("bus-stop")
    visit("Broad Street curb")
    # Walk directly at the dumpster and verify that it remains solid.
    ev(
        """() => {
       const p=sim.p
       const q=sim.clutter.cargo.find(q=>q.kind==='recycling'&&Math.hypot(q.x-p.x,q.z-p.z)<5)
       window.bin=q
       p.yaw=Math.atan2(p.x-q.x,q.z-p.z)
    }"""
    )
    page.keyboard.down("w")
    try:
        wait("Math.hypot(sim.p.x-bin.x,sim.p.z-bin.z)<1.54")
        page.wait_for_timeout(500)
    finally:
        page.keyboard.up("w")
    assert ev("!sim.clutter.contact.avoid(sim.p.x,sim.p.z)")
    assert ev("Math.hypot(sim.p.x-bin.x,sim.p.z-bin.z)<1.65")
    press("v")
    press("f")
    wait("!sim.p.grounded && !sim.lift.active")
    press("Shift+f")
    wait("sim.p.grounded && !sim.lift.active")
    ambient()
    visit("Ballard and 22nd")
    # Sample an impact at a known gutter coordinate, even without a pilot pack.
    ev(
        """() => {
        const p=sim.p
        const q=sim.clutter.scraps.filter(q=>q.kind==='leaf').sort(
          (a,b)=>Math.hypot(a.x-p.x,a.z-p.z)-Math.hypot(b.x-p.x,b.z-p.z))[0]
        window.leaf={q,x:q.x,y:q.y,z:q.z}
        sim.particles.emit('impact',q.x,q.y,q.z,0,0,1)
    }"""
    )
    wait("leaf.q.y-leaf.y>.04")
    wait("leaf.q.tilt===0 && Math.abs(leaf.q.y-sim.pavementHeight(leaf.q.x,leaf.q.z))<.002")
    assert ev("Math.hypot(leaf.x-leaf.q.x,leaf.z-leaf.q.z)<=1.41")
    visit("Interbay")
    wait("!sim.clutter.cargo.length && !sim.clutter.scraps.length")
    assert ev(
        "sim.scene.children.filter(m=>m.name.startsWith('Curb detail')).every(m=>!m.visible)"
    )
    visit("Broad Street curb")
    assert ev("sim.clutter.cargo.includes(bin)")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url", nargs="?", default="http://127.0.0.1:5173/")
    parser.add_argument("--renderer", choices=("webgpu", "webgl"), default="webgpu")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--pilot", action="store_true")
    mode.add_argument("--output", type=Path)
    args = parser.parse_args()
    if args.output:
        args.output.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        browser = chromium(pw, False)
        page = browser.new_page(viewport={"width": 1440, "height": 900})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on(
            "console",
            lambda msg: errors.append(msg.text) if msg.type in ("warning", "error") else None,
        )
        try:
            inspect(page, args)
        finally:
            browser.close()
            assert not errors, errors[:4]
        print("Passed", browser.version, args.renderer)
