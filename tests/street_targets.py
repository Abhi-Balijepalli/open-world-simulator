"""Exercise street hits, cover, braking and recovery in a fresh dev game.

    python3 tests/street_targets.py
    python3 tests/street_targets.py http://127.0.0.1:5173/ --renderer webgpu

By default both renderers run in separate browser contexts. The manual QA
start keeps the test independent of local pilot files and saved damage.
"""

import argparse
from urllib.parse import urljoin, urlsplit

from playwright.sync_api import sync_playwright
from realism import chromium


# Use the game's live targets and weapon casts. Clone just the camera to
# line up each shot without moving the pilot or changing which cars stream.
EXERCISE = """async moduleURL => {
  const {braking,streetCars} = await import(moduleURL)
  const {physics, camera, pedestrianTargets, vehicleTargets} = sim
  const frame = () => new Promise(requestAnimationFrame)
  const check = (ok, message) => { if (!ok) throw Error(message) }
  const cam = camera.clone(false)
  cam.userData.reticleY = 0
  const eye = camera.position.clone()
  const vec = (x,y,z) => eye.clone().set(x,y,z)
  const center = t => t.pose ? vec(0,.75,0).applyMatrix4(t.pose) : vec(t.x,t.y+t.height/2,t.z)
  const near = (a,b) => eye.distanceToSquared(center(a))-eye.distanceToSquared(center(b))
  const scan = (t, origin = eye) => {
    cam.position.copy(origin)
    cam.lookAt(center(t))
    cam.updateMatrixWorld()
    return physics.use(cam, 2)
  }
  const people = pedestrianTargets().slice().sort(near)
  const fleet = vehicleTargets().sort(near)
  const parked = fleet.filter(t => !('speed' in t.key))
  check(streetCars.visible.includes(parked[0]), 'Street frame and QA module disagree')
  const tagged = t => braking(t.key,t.time)
  const driver = t => t.key.speed > .2 && !tagged(t)
  const inCrowd = t => pedestrianTargets().some(p => p.id === t.id)

  // A real Fifth Avenue wall must intercept the shot before the same
  // parked vehicle we will subsequently hit from its clear left side.
  const leftSide = t => vec(-3,2,0).applyMatrix4(t.pose)
  const car = parked.find(t => {
    if (!scan(t,leftSide(t)).startsWith('Vehicle')) return false
    if (!scan(t).includes('% intact')) return false
    const wall = physics.aim(cam).distanceTo(eye)
    return wall > .5 && wall+4 < center(t).distanceTo(eye)
  })
  check(car, 'No covered parked vehicle among '+parked.length)
  const wall = physics.aim(cam)
  const end = vec(0,0,0)
  const result = physics.use(cam, 0, end)
  check(result.startsWith('Structure') || result.startsWith('Support failure'), result)
  check(end.distanceTo(wall) < .001 && !tagged(car), 'Shot passed through cover')

  // The local X axis follows the banked chassis, even on a steep street.
  const left = leftSide(car)
  check(scan(car,left).startsWith('Vehicle'), 'No clear view from left of parked car')
  const panel = physics.aim(cam)
  const chassis = car.pose.clone()
  const beam = physics.breach(left,cam.getWorldDirection(end.clone()),.9,end)
  check(beam === 'Vehicle hit' && tagged(car) && end.distanceTo(panel)<.001,
        'Core beam missed parked car: '+beam)

  const person = people.find(t => scan(t).startsWith('Pedestrian') &&
    physics.aim(cam).distanceTo(center(t)) < .45)
  check(person, 'No visible pedestrian among '+people.length)
  check(physics.use(cam,0) === 'Pedestrian hit', 'Pedestrian strike failed')

  // A second car gets the projectile, so the previous impact cannot give
  // a false positive. Both drivers must actually be moving before the shot.
  function hitMoving(projectile) {
    const t = fleet.find(t => driver(t) && scan(t).startsWith('Vehicle') &&
      physics.aim(cam).distanceTo(center(t)) < 2.6)
    check(t, 'No clear moving target for '+(projectile ? 'projectile' : 'blast'))
    const at = t.key.at
    const hit = projectile
      ? physics.projectile(eye,cam.getWorldDirection(end.clone()),center(t).distanceTo(eye))
      : physics.use(cam,1) === 'Vehicle hit'
    check(hit && tagged(t), 'Wrong moving vehicle received the impact')
    return {t,at}
  }
  const moving = [hitMoving(false),hitMoving(true)]
  // A real frame advances the game clock by at most 100 ms. Watch the
  // initial response and the end of the 3.38 s recovery in simulation time.
  const start = car.time
  const deadline = performance.now()+25000
  let rocked = false, removed = false, stopped = false
  do {
    await frame()
    check(performance.now()<deadline, 'Timed out waiting for simulation recovery')
    if (car.time <= start) continue
    rocked ||= !car.pose.equals(chassis)
    removed ||= !inCrowd(person)
    stopped ||= moving.every(({t,at}) => t.key.at===at && t.key.braking && t.key.speed===0)
  } while (car.time-start < 3.65)
  check(rocked && car.pose.equals(chassis), 'Parked suspension failed to move and settle')
  check(removed && inCrowd(person), 'Pedestrian failed to react and recover')
  check(stopped && !tagged(car) && moving.every(({t}) => !tagged(t)), 'Braking or release failed')
  return {pedestrians:people.length, vehicles:fleet.length, parked:parked.length,
    coverMetres:Math.round(eye.distanceTo(wall)), beamMetres:+left.distanceTo(panel).toFixed(2)}
}"""


def exercise(page, address, renderer):
    errors = []
    # Vite adds a timestamp after edits. Importing the unversioned path
    # would create a fresh impact registry unrelated to the live fleet.
    targets = []
    page.on(
        "request",
        lambda request: targets.append(request.url)
        if urlsplit(request.url).path.endswith("/src/streetTargets.ts")
        else None,
    )
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
    page.set_default_timeout(90000)
    page.goto(urljoin(address, f"?manual&qa&start=fifth-avenue&renderer={renderer}"))
    page.wait_for_function(
        "window.sim?.pedestrianTargets().length && sim.vehicleTargets().length "
        "&& !document.querySelector('#arrival') && document.querySelector('#alt').textContent"
    )
    device = page.locator("#device").text_content()
    assert renderer in device.lower(), device
    assert page.evaluate("!!sim.renderer.backend?.isWebGPUBackend") == (renderer == "webgpu")
    if not page.locator("#hud").is_hidden():
        page.keyboard.press("y")
    page.wait_for_function("document.querySelector('#hud').hidden")
    assert targets, "Street target module missing from the dev server"
    result = page.evaluate(EXERCISE, targets[-1])
    assert not errors, errors[:4]
    print(device, result, flush=True)


def main():
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument("address", nargs="?", default="http://127.0.0.1:5173/")
    parser.add_argument("--url")
    parser.add_argument("--renderer", choices=("webgl", "webgpu"))
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = chromium(pw, False)
        try:
            for renderer in [args.renderer] if args.renderer else ["webgpu", "webgl"]:
                page = browser.new_page(viewport={"width": 1088, "height": 640})
                try:
                    exercise(page, args.url or args.address, renderer)
                finally:
                    page.close()
        finally:
            browser.close()


if __name__ == "__main__":
    main()
