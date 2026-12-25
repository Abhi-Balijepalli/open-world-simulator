"""Survey the active city and exercise the in-game street inspector on hardware.

    python3 tests/city_audit.py --url http://127.0.0.1:5173/ --renderer webgpu

Serve the resulting folder next to the game at /city-audit/. Its links open
public flight controls. The scan uses dev-only hooks and no personal avatar.
"""

import argparse
from datetime import datetime, timezone
import json
from pathlib import Path

from playwright.sync_api import sync_playwright, expect
from realism import chromium


def audit(browser, args):
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on(
        "console", lambda m: errors.append(m.text[:240]) if m.type in ("warning", "error") else None
    )
    page.set_default_timeout(90000)
    page.goto(args.url.rstrip("/") + "/?qa&manual&renderer=" + args.renderer)
    page.wait_for_function("window.sim?.p && document.getElementById('alt').textContent")
    ev = page.evaluate
    result = ev("""async () => (await import('/tests/city_survey.js')).surveyCity(sim)""")
    result.update(
        timestamp=datetime.now(timezone.utc).isoformat(timespec="seconds"),
        browser=browser.version,
        errors=errors,
        views=[],
    )
    api = ev("sim.renderer.backend?.isWebGPUBackend ? 'WebGPU' : 'WebGL 2'")
    assert api == ("WebGPU" if args.renderer == "webgpu" else "WebGL 2"), api
    result["api"] = api
    press = page.keyboard.press
    press("y")
    card = page.locator("#inspection")
    press("k")
    expect(card).to_be_visible()
    expect(card.locator("strong")).to_have_text(api)
    for n, label in enumerate(
        ["BALLARD AVE NW", "NW MARKET ST", "15TH AVE W", "7TH NB AVE N", "CONVENTION PL", "5TH AVE"]
    ):
        press("m")
        page.locator("#streetSearch").fill(label)
        page.locator("#streetVisit").click()
        expect(page.locator("#panel")).to_be_hidden()
        page.wait_for_timeout(720)
        stats = ev(
            """()=>({
          x:sim.p.x,z:sim.p.z,
          y:sim.p.y-sim.pavementHeight(sim.p.x,sim.p.z),
          people:sim.pedestrianCoverage().near70,
          gap:sim.trafficContacts().maxFootGap,
          indicators:Array.from(document.querySelectorAll('#inspection dd'),d=>d.textContent)
        })"""
        )
        assert abs(stats["y"] - 3.65) < 0.05, (label, stats)
        assert len(stats["indicators"]) == 11 and all(stats["indicators"]), (label, stats)
        assert "asphalt" in stats["indicators"][2], (label, stats)
        assert stats["gap"] < 0.04, (label, stats)
        path = f"street-{n}.jpg"
        page.screenshot(path=args.output / path, type="jpeg", quality=91)
        result["views"].append(dict(label=label, image=path, **stats))
        print(label, stats["indicators"][0], stats["people"], "nearby pedestrians")
    assert max(v["people"] for v in result["views"]) > 0
    press("k")
    expect(card).to_be_hidden()
    # An inactive historic right-of-way cannot drop the pilot into a tunnel.
    assert ev("sim.visits.section(-1) === undefined && sim.visits.section(99999) === undefined")
    page.close()
    return result


def write_report(result, output):
    payload = json.dumps(result, separators=(",", ":"))
    (output / "report.json").write_text(payload + "\n")
    template = Path(__file__).with_name("city_audit.html.in").read_text()
    content = template.replace("__CITY_AUDIT__", payload.replace("<", "\\u003c"))
    (output / "index.html").write_text(content)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", default="http://127.0.0.1:5173/")
    parser.add_argument("--renderer", choices=("webgpu", "webgl"), default="webgpu")
    parser.add_argument("--output", type=Path, default=Path("test-results/city-audit"))
    parser.add_argument("--headed", action="store_true")
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        browser = chromium(pw, args.headed)
        result = audit(browser, args)
        write_report(result, args.output)
        # Verify filtering and the section deep link in a separate browser page.
        page = browser.new_page(viewport={"width": 1280, "height": 800})
        page.goto((args.output / "index.html").resolve().as_uri())
        page.locator("#search").fill("Ballard Ave NW")
        expect(page.locator("#rows tr")).to_have_count(
            sum(r["name"] == "BALLARD AVE NW" for r in result["records"])
        )
        link = page.locator("#rows a").first.get_attribute("href")
        page.close()
        page = browser.new_page(viewport={"width": 1280, "height": 800})
        page.goto(args.url.rstrip("/") + "/" + link.split("../")[-1] + "&qa&manual")
        page.wait_for_function(
            "window.sim?.p && document.getElementById('alt').textContent", timeout=90000
        )
        assert page.evaluate(
            """()=>{const a=sim.visits.section(Number(new URL(location).searchParams.get('section')))
          return !!a && Math.hypot(a.player.x-sim.p.x,a.player.z-sim.p.z)<.2}"""
        )
        browser.close()
    print(result["totals"], result["underpasses"], result["fixtureCounts"], result["walks"])
    for key in ("faults", "errors", "problems"):
        if result[key]:
            print(key, len(result[key]), result[key][:5])
    if any(result[k] for k in ("faults", "errors", "problems")):
        raise SystemExit(1)


if __name__ == "__main__":
    main()
