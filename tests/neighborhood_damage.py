"""Exercise the six detailed structures in an isolated development browser.

    python3 tests/neighborhood_damage.py http://127.0.0.1:5173/ --renderer webgpu
"""

import argparse
from urllib.parse import urljoin

from playwright.sync_api import sync_playwright
from realism import chromium

# Independent centers in the game's projected meters catch missing or displaced
# lots, even when loading a renamed destination would select a neighboring roof.
SITES = [
    ("The Pioneer Collective", 915.349, -5302.487, 12.9),
    ("Slate Apartments", -354.182, -3713.263, 21.4),
    ("SIFF Cinema Uptown", -331.189, -598.182, 9.2),
    ("Pier 59", -319.636, 1496.12, 8.55),
    ("Ocean Pavilion", -267.913, 1434.446, 15.24),
    ("Pier 86", -1095.248, -1357.343, 39.624),
]


def exercise(page, address, renderer):
    page.goto(urljoin(address, f"?qa&manual&renderer={renderer}"))
    page.wait_for_function(
        "!!window.sim && !document.querySelector('#arrival')", timeout=90000
    )
    active = page.locator("#device").text_content().lower()
    assert renderer in active, active
    page.keyboard.press("y")
    for site in SITES:
        result = page.evaluate(
            """async ([name,x,z,h])=>{
              const {inside} = await import('/src/world.ts')
              const {physics,p,camera,buildings} = sim
              const frame = () => new Promise(requestAnimationFrame)
              const b = buildings.find(b => Math.hypot(b.x-x,b.z-z)<.01)
              if (!b || Math.abs(b.h-h)>.01) throw Error(name+' footprint or deck missing')
              const origin = camera.position.clone()
              // Find a solid part of the roof even on a courtyard building.
              const offsets = [0,.1,-.1,.21,-.21,.31,-.31,.39,-.39]
              points: for (const a of offsets) for (const d of offsets) {
                origin.set(b.x+a*b.w,b.base+h+65,b.z+d*b.d)
                if (inside(b.ring,origin)) break points
              }
              if (!inside(b.ring,origin)) throw Error(name+' has no target')
              Object.assign(p,{x,y:b.base+h+47,z:z+22,speed:0,vx:0,vy:0,vz:0,
                yaw:Math.PI,pitch:-1.2,grounded:false})
              await frame()
              const hp = [b.hp]
              const down = origin.clone().set(0,-1,0)
              try {
                for(let i=0;i<12 && b.hp>0;i++){
                  if (!physics.projectile(origin,down,90)) break
                  await frame()
                  hp.push(b.hp)
                }
              } finally {
                physics.reset()
                await frame()
                hp.push(b.hp)
              }
              return hp
            }""",
            site,
        )
        print(f"{site[0]} · {len(result) - 2} shots · {result[0]} → {result[-2]} → {result[-1]}")
        assert result[0] == result[-1] == 3 and result[-2] == 0, (site[0], result)
        assert all(a >= b for a, b in zip(result, result[1:-1])), (site[0], result)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("address", nargs="?", default="http://127.0.0.1:5173/")
    parser.add_argument("--renderer", choices=["webgl", "webgpu"], default="webgpu")
    args = parser.parse_args()
    errors = []
    with sync_playwright() as pw:
        browser = chromium(pw, False)
        try:
            page = browser.new_page(viewport={"width": 1280, "height": 800})
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
            exercise(page, args.address, args.renderer)
        finally:
            browser.close()
        assert not errors, errors[:4]


if __name__ == "__main__":
    main()
