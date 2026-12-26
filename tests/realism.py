"""Capture an Emerald City street and flight inspection in a fresh browser.

Run npm run dev, install Python Playwright and its Chromium browser, then run
    python3 tests/realism.py
    python3 tests/realism.py --url http://127.0.0.1:5173/ --renderer webgpu
    python3 tests/realism.py http://localhost:5173/ --output test-results/gl

Open the resulting index.html locally. report.json and the adjacent JPEGs
can be archived together. Set CHROMIUM_PATH to override Playwright's binary.
Requires the dev-only QA hooks. Manual mode leaves local avatar files alone.
Exit 1 indicates failed checks. Review notes call for visual inspection.
"""

import argparse
from base64 import b64encode
from datetime import datetime, timezone
from html import escape
import json
import os
from pathlib import Path
import sys
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from playwright.sync_api import sync_playwright


# x, z, elevation above the pavement, yaw, pitch. Distances are in metres.
SCENES = [
    ("pavement", "Broad Street · touchdown", [-95, 117, 4, -1.69, -0.38]),
    ("pedestrians", "Sidewalk · walking cycle", [-62, 106, 1.4, -0.2, -0.05]),
    ("traffic", "Traffic · tire contact", [-120, 128, 1.4, -0.2, -0.06]),
    ("downtown", "Fourth Avenue · markings", [245, 1380, 13, -0.03, -0.48]),
    ("flight", "Seattle Center · powered flight", [-139, -302, 150, -0.016, -0.165]),
    # Check the same menu starts available to players for the northern route.
    ("lawn", "Seattle Center · grass and light", "Seattle Center lawn"),
    ("turf", "Seattle Center · thatch at walking height", [-72.7, 68.9, 1.1, -2.49, -0.39]),
    ("curb", "Broad Street · pavement joints", [-87.974, 124.947, 1.3, -1.902, -0.72]),
    ("forecourt", "Science Center · plaza and brick storefront", [-160.669, -31.526, 1.2, -1.7285, -0.018]),
    ("displays", "Downtown · entry lights and planting", [-34.625, 1484.68, 1.1, -0.6882, -0.225]),
    ("interbay", "15th Avenue W · Interbay", "Interbay"),
    ("golf", "Interbay · hitting bays and turf", "Interbay Golf Center"),
    ("stands", "Interbay · seating and press box", "Interbay Stadium"),
    ("bridge", "Salmon Bay · Ballard Bridge", "Ballard Bridge"),
    ("ballard", "Ballard · Market Street district", "Ballard"),
    ("library", "Ballard · library entrance", "Ballard Library"),
    ("locks", "Ballard Locks · west passage", "Ballard Locks"),
    ("market", "NW Market Street · masonry and glass", "Market Street"),
    ("fifth", "Fifth Avenue · window reflections", "Fifth Avenue"),
    ("shops", "Ballard Avenue · window lighting", "Ballard Avenue"),
    ("queen-anne", "Queen Anne · ridge and broadcast towers", "Queen Anne Hill"),
    ("counterbalance", "Queen Anne Avenue N · uphill grade", "Queen Anne climb"),
    ("kerry", "Kerry Park · skyline and mountain haze", "Kerry Park"),
    ("tommer", "Ballard · The Pioneer Collective", "The Pioneer Collective"),
    # Keep the street-level inspection independent of player destinations.
    ("slate", "Interbay · Slate Apartments", [-404.45, -3744.78, 6.4013, -0.39, 0.06]),
    ("uptown", "Queen Anne · SIFF Cinema Uptown", "SIFF Cinema Uptown"),
    ("galer", "Upper Queen Anne · Galer Street", "Upper Queen Anne"),
    ("aquarium", "Seattle Aquarium · piers and pavilion", "Seattle Aquarium"),
    ("elliott", "Elliott Bay Park · shore trails", "Elliott Bay Park"),
    ("grain", "Pier 86 · grain terminal", "Pier 86"),
    ("smith", "Smith Cove · cruise terminal", "Smith Cove"),
    ("yard", "Interbay · Balmer Yard", "Balmer Yard"),
    ("market-clock", "Pike Place Market · clock and neon", "Market clock"),
    ("coffee", "Pike Place · 1912 storefront", "First Starbucks"),
    ("post-alley", "Pike Place Chowder · canopy and window", "Post Alley"),
    ("ocean-pavilion", "Seattle Aquarium · entrance plaza", "Aquarium entrance"),
    ("pier-59", "Pier 59 · timber and paving", "Pier 59"),
    ("hotel", "Ballard Avenue · Hotel Ballard", "Hotel Ballard"),
    ("cinema", "NW Market Street · Majestic Bay", "Majestic Bay"),
    ("infill", "Denny Way · apartment elevations", "Denny Way"),
    ("football", "SoDo · Lumen Field", "Lumen Field"),
    ("baseball", "SoDo · T-Mobile Park", "T-Mobile Park"),
]


def arguments():
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument("address", nargs="?", metavar="URL")
    parser.add_argument("--url")
    parser.add_argument("--renderer", choices=("webgl", "webgpu"))
    parser.add_argument("--output", type=Path, default=Path("test-results/realism"))
    parser.add_argument(
        "--quality", choices=["Performance", "Balanced", "Realistic", "Ultra"], default="Realistic"
    )
    parser.add_argument("--headed", action="store_true")
    args = parser.parse_args()
    url = urlsplit(args.url or args.address or "http://127.0.0.1:5173/")
    query = dict(parse_qsl(url.query, keep_blank_values=True))
    if args.renderer:
        query["renderer"] = args.renderer
    args.renderer = query.get("renderer")
    options = urlencode({k: v for k, v in query.items() if k not in ("qa", "manual")})
    args.url = urlunsplit(url._replace(query="qa&manual" + ("&" + options if options else "")))
    return args


def chromium(pw, headed):
    flags = ["--enable-gpu"]
    binary = os.environ.get("CHROMIUM_PATH")
    if sys.platform == "darwin":
        flags.append("--use-angle=metal")
        if not binary and not headed and not Path(pw.chromium.executable_path).exists():
            cache = Path.home() / "Library/Caches/ms-playwright"
            shells = cache.glob(
                "chromium_headless_shell-*/chrome-headless-shell-*/chrome-headless-shell"
            )
            binary = max((str(s) for s in shells), default=None)
    return pw.chromium.launch(executable_path=binary, args=flags, headless=not headed)


def exercise(page, args, report):
    def check(ok, title, note, review=False):
        state = "Pass" if ok else "Review" if review else "Fail"
        report["checks"].append([state, title, note])

    ev = page.evaluate
    page.goto(args.url, timeout=90000)
    page.wait_for_function(
        "window.sim?.p && !document.querySelector('#arrival') && document.querySelector('#alt')?.textContent",
        timeout=90000,
    )
    ev(Path(__file__).with_suffix(".js").read_text())
    if not ev("document.querySelector('#hud').hidden"):
        page.keyboard.press("y")
    ev(
        """name=>{sim.pref.selectedIndex=Array.from(sim.pref.options).findIndex(o=>o.text.startsWith(name));sim.resize()}""",
        args.quality,
    )
    page.wait_for_timeout(700)
    require_gpu = args.renderer == "webgpu"
    device = report["device"] = ev("verify=>audit.hardware(verify)", require_gpu)
    renderer, gpu = device["renderer"], device["webgpu"]
    report["resolution"] = ev("[sim.renderer.domElement.width,sim.renderer.domElement.height]")
    report["initialParticles"] = ev("audit.particles()")
    check(
        renderer != "unknown" and (not args.renderer or renderer == args.renderer),
        "Scene renderer",
        f"Requested {args.renderer or 'default'} · active {renderer}",
    )
    check(
        gpu["compute"] and not gpu.get("isFallbackAdapter"),
        "Independent WebGPU probe",
        gpu.get("error") or ("Compute shader returned 42" if gpu["compute"] else "Unavailable"),
        not require_gpu,
    )
    if require_gpu:
        parity = gpu.get("parity")
        if not parity or parity.get("error"):
            message = (parity or {}).get("error") or gpu.get("error") or "Unavailable"
            check(False, "WebGPU particle solver", message)
        else:
            check(
                parity["snapshots"] == parity["frames"] and parity["dropped"] == 0,
                "Particle buffer wraparound",
                f"{parity['snapshots']}/{parity['frames']} snapshots · "
                f"{parity['count']} particles · {parity['dropped']} dropped",
            )
            check(
                parity["worstError"] <= 0.0002 and parity["bounces"] == parity["cpuBounces"] > 0,
                "GPU and CPU particle motion",
                f"Max absolute error {parity['worstError']:.3g} · limit 0.0002 · "
                f"{parity['bounces']} GPU and {parity['cpuBounces']} CPU bounces",
            )
    if device["gpu"]:
        check(
            not any(s in device["gpu"].lower() for s in ("swiftshader", "llvmpipe", "software")),
            "WebGL hardware",
            device["gpu"],
            True,
        )

    for key, title, pose in SCENES:
        if isinstance(pose, str):
            page.keyboard.press("m")
            page.get_by_label("Start from").select_option(label=pose)
            page.get_by_role("button", name="Go there").click()
        else:
            ev("p=>audit.place(p)", pose)
        page.wait_for_timeout(410)
        scene = {"id": key, "name": title, "images": []}
        report["scenes"].append(scene)
        if key in ("pedestrians", "traffic"):
            scene["subject"] = ev("walker=>audit.subject(walker)", key == "pedestrians")
            page.wait_for_timeout(180)
        if key == "pavement":
            # Scenic flight suppresses the pilot's wash and contact effects.
            # Descend in gameplay, then return to the same camera for the still.
            page.keyboard.press("y")
            before = ev("audit.particles().impact")
            page.keyboard.down("q")
            try:
                page.wait_for_function("sim.p.grounded", timeout=4000)
            finally:
                page.keyboard.up("q")
            above = ev("sim.p.y-sim.pavementHeight(sim.p.x,sim.p.z)")
            scene["abovePavementM"] = above
            impacts = scene["descentImpacts"] = ev("audit.particles().impact") - before
            check(
                abs(above - 1.02) < 0.015 and impacts > 0,
                "Touchdown",
                f"Player origin {above:.3f} m above the road · expected 1.020 m · {impacts} impact emissions",
            )
            page.keyboard.press("y")
            page.wait_for_function("!sim.camera.visible && document.querySelector('#hud').hidden")

        def shot():
            path = f"{key}-{len(scene['images'])+1}.jpg"
            now, camera = ev("[performance.now(), sim.camera.position.toArray()]")
            data = page.screenshot(path=args.output / path, type="jpeg", quality=95)
            levels = ev(
                "src=>audit.inspect(src)", "data:image/jpeg;base64," + b64encode(data).decode()
            )
            scene["images"].append({"path": path, "camera": camera, "timeMs": now, **levels})
            if levels["contrast"] < 3:
                check(False, title, "Almost uniform frame · inspect " + path)

        shot()
        if key == "lawn":
            grass = scene["grass"] = ev("audit.grass()")
            check(
                grass["count"] > 0 and grass["floating"] == 0 and grass["buried"] == 0,
                "Grass roots",
                f'{grass["count"]:,} clumps · {grass["floating"]} above grade · {grass["buried"]} too deep',
            )
        if key in ("interbay", "bridge"):
            traffic = scene["traffic"] = ev("audit.northernTraffic()")
            check(
                traffic["moving"] > 0,
                pose + " traffic",
                f'{traffic["moving"]} rolling wheel observations within 160 m',
            )
        if key in ("pedestrians", "traffic"):
            page.wait_for_timeout(260)
            shot()
            info = scene["contacts"] = ev("audit.contacts()")
            walking = key == "pedestrians"
            contact = info["stance" if walking else "tires"]
            if contact:
                gap = contact["p95AbsM"]
                check(
                    gap < (0.04 if walking else 0.025),
                    "Planted shoes" if walking else "Tire contact",
                    f"{contact['samples']} samples · p95 absolute gap {gap*1000:.1f} mm",
                )
            else:
                check(False, title, "No contact geometry found within 42 m")
            moved = (info["swingM"] or 0) > 0.03 if walking else info["rolling"] > 0
            check(
                moved and scene["subject"],
                "Walking" if walking else "Rolling wheels",
                (
                    f"Peak shoe lift {(info['swingM'] or 0)*100:.1f} cm"
                    if walking
                    else f"{info['rolling']} moving and rotating wheel observations"
                ),
            )

        flight = key == "flight"
        if flight:
            page.keyboard.down("w")
        try:
            stats = scene["performance"] = ev("audit.benchmark(1100)")
        finally:
            if flight:
                page.keyboard.up("w")
        if flight:
            shot()
            check(
                stats["travelM"] > 12,
                "Flight controls",
                f"{stats['travelM']:.1f} m travelled under forward thrust",
            )
        if stats["fps"] < 30 or stats["p95Ms"] > 50:
            check(False, title, "Below 30 FPS or a p95 interval over 50 ms", True)
        print(f"{title} · {stats['fps']:.1f} FPS · p95 {stats['p95Ms']:.1f} ms", flush=True)

        if key in ("market", "fifth", "shops"):
            windows = scene["frontage"] = ev("hit=>audit.shopfronts(hit)", key == "shops")
            check(
                windows["initial"] > 70,
                title,
                f'{windows["count"]} display panels nearby · {windows["initial"]} light units on the pavement',
            )
            if key == "shops":
                check(
                    windows.get("hit")
                    and windows["hp"] < 3
                    and windows["broken"] < windows["initial"] * 0.5
                    and windows["repaired"] == windows["initial"],
                    "Shop lighting after a strike and repair",
                    f'Light before {windows["initial"]}, after impact {windows.get("broken")}, after repair {windows.get("repaired")}',
                )
    end = report["particles"] = ev("audit.particles()")
    samples = [s["performance"] for s in report["scenes"]]
    if require_gpu:
        backends = {(s["particles"] or {}).get("backend", "missing") for s in samples}
        backends.add((end or {}).get("backend", "missing"))
        check(backends == {"webgpu"}, "Live particle backend", ", ".join(sorted(backends)))
        peak = max(s["peakBounces"] for s in samples)
        check(peak > 0, "Live particle rebounds", f"Peak visible bounce count {peak}")
    if end:
        start = report["initialParticles"] or {}
        for field in ("foot", "tire", "impact", "steps"):
            delta = end[field] - start.get(field, 0)
            check(
                delta > 0,
                "Particle activity",
                f"{field} +{delta} · {end['backend']}",
                not require_gpu,
            )
        counts = [s["particles"]["active"] for s in samples if s["particles"]]
        if counts:
            check(
                max(counts) > 0,
                "Active particles",
                f"Peak sample {max(counts)} · final {end['active']}",
                not require_gpu,
            )
    else:
        check(False, "Particle counters", "Unavailable in this build", not require_gpu)
    check(
        ev("!sim.renderer.isWebGLRenderer || !sim.renderer.getContext().isContextLost()"),
        "Graphics context",
        (
            "Checked for WebGL context loss after flight"
            if renderer == "webgl"
            else "WebGPU scene completed"
        ),
    )


def html(data):
    device = data.get("device", {})
    gpu = device.get("webgpu", {})
    adapter = " ".join(
        filter(None, [gpu.get("vendor"), gpu.get("architecture"), gpu.get("description")])
    )
    engine = data.get("particles") or {}
    status = (
        "Failed"
        if any(c[0] == "Fail" for c in data["checks"])
        else "Review" if any(c[0] == "Review" for c in data["checks"]) else "Passed"
    )
    checks = "".join(
        f'<tr><td class="{state}">{state}</td><th>{escape(name)}</th><td>{escape(text)}</td></tr>'
        for state, name, text in data["checks"]
    )
    gallery, navigation = [], []
    for scene in data["scenes"]:
        perf = scene.get("performance")
        if not perf:
            continue
        frames = scene["images"]
        navigation.append(
            f"""<a href="#{scene['id']}"><img alt="" src="{frames[0]['path']}">
            {scene['id'].title()}<br><strong>{perf['fps']:.1f} FPS</strong></a>"""
        )
        images = "".join(
            f"""<figure><a href="{img['path']}"><img src="{img['path']}" alt="{escape(scene['name'])}, frame {i}"></a>
            <figcaption>Frame {i} · +{img['timeMs']-frames[0]['timeMs']:.0f} ms</figcaption></figure>"""
            for i, img in enumerate(frames, 1)
        )
        gallery.append(
            f"""<article id="{scene['id']}"><h2>{escape(scene['name'])}</h2>
            <p><strong>{perf['fps']:.1f} FPS</strong> · p95 {perf['p95Ms']:.1f} ms · {perf['frames']} intervals · {perf['draws']} draws</p>
            <div>{images}</div></article>"""
        )
    return f"""<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Emerald City · Street and flight inspection</title>
<style>
*{{box-sizing:border-box}}body{{background:#0e1719;color:#ecf4f4;font:16px/1.5 system-ui;margin:0 auto;padding:4vw;max-width:1360px}}
h1{{letter-spacing:-.04em;line-height:1.08;font-size:clamp(34px,5vw,64px);margin:.3em 0}}
h2{{margin:0;letter-spacing:-.025em}}header,article{{padding-bottom:22px;border-bottom:1px solid #345054;margin-bottom:24px}}
p,figcaption{{color:#b6c9ca;margin:.45em 0 1em}}b,strong,a,.Pass,.Passed{{color:#84ecd2}}.Review{{color:#ffce84}}.Fail,.Failed{{color:#ff9285}}
table{{border-collapse:collapse;width:100%;font-size:.93em;text-align:left}}td,th{{border-bottom:1px solid #27393c;padding:8px 10px 8px 0;overflow-wrap:anywhere}}
div{{display:flex;gap:16px}}figure{{margin:0;flex:1}}img{{width:100%;display:block;border-radius:5px}}figcaption{{font-size:13px}}
nav{{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:12px;margin:24px 0}}nav a{{color:#ecf4f4;text-decoration:none}}nav img{{margin-bottom:6px}}a:hover{{text-decoration:underline}}
@media(max-width:720px){{nav{{grid-template-columns:repeat(2,minmax(0,1fr))}}div{{display:block}}table{{font-size:.8em}}}}
</style><body><header><b>EMERALD CITY</b> &nbsp; / &nbsp; <b class="{status}">{status}</b>
<h1>Street and flight inspection</h1>
<p>{escape(data["time"])} · Chromium {escape(data.get("browser",""))} · {data["quality"]} · {" × ".join(map(str,data.get("resolution",[])))}</p>
<strong>Scene</strong> {escape(device.get("renderer","unknown"))} &nbsp; <strong>Particles</strong> {escape(engine.get("backend","unreported"))}
&nbsp; <strong>WebGPU probe</strong> {escape(adapter or "unavailable")}
<p>{escape(str(device.get("gpu") or device.get("webgl") or ""))}</p>
<nav aria-label="Inspect scenes">{''.join(navigation)}</nav>
<table>{checks}</table><p>Ground gaps use the lowest rendered wheel vertex or the supporting shoe against the pavement mesh.
Review thresholds are 25 mm for tires and 40 mm for shoes. The independent WebGPU probe checks device support.
Grass roots should sit within 5 cm below the terrain. Shop light readings sum the warm and cool channels at 94 cm outside the glass, on a scale of 0 to 494. Frame intervals exclude screenshots and contact sampling. Open a frame at full size to judge materials and movement.</p>
<a href="report.json">Measurements and particle counters</a></header>
{''.join(gallery)}</body></html>"""


def main():
    args = arguments()
    args.output.mkdir(parents=True, exist_ok=True)
    report = {
        "time": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "quality": args.quality,
        "checks": [],
        "scenes": [],
        "errors": [],
        "warnings": [],
    }

    def console(message):
        if message.type in ("warning", "error"):
            events = report["errors" if message.type == "error" else "warnings"]
            text = message.text[:800]
            if len(events) < 24 and text not in events:
                events.append(text)

    try:
        with sync_playwright() as pw:
            browser = chromium(pw, args.headed)
            report["browser"] = browser.version
            page = browser.new_page(viewport={"width": 1440, "height": 900})
            page.on("pageerror", lambda e: report["errors"].append(str(e)[:800]))
            page.on("console", console)
            exercise(page, args, report)
            browser.close()
    except Exception as exc:
        report["errors"].append(str(exc)[:1500])
    for warning in report["warnings"]:
        report["checks"].append(["Review", "Browser warning", warning])
    for error in dict.fromkeys(report["errors"]):
        report["checks"].append(["Fail", "Browser", error])
        print(error, file=sys.stderr)
    (args.output / "report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    index = args.output / "index.html"
    index.write_text(html(report), encoding="utf-8")
    print(index.resolve().as_uri())
    return int(any(row[0] == "Fail" for row in report["checks"]))


if __name__ == "__main__":
    sys.exit(main())
