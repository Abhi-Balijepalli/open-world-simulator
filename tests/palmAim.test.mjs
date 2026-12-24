import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { palmAim } from '../src/palmAim.ts'

for (const [name, pitch, lean] of [
  ['standing', 0.3, 0],
  ['cruise', 0, Math.PI / 2],
  ['dive', -1.4, Math.PI / 2],
]) {
  test('paired launch tracks both arms during ' + name + ' and restores the authored pose', () => {
    const camera = new T.PerspectiveCamera()
    camera.rotation.set(pitch, 0.6, 0.1, 'YXZ')
    const root = new T.Group()
    root.rotation.set(lean - pitch, Math.PI + 0.6, 0.18, 'YXZ')
    root.scale.setScalar(0.962)
    const arms = ['L', 'R'].map((side, i) => {
      const upper = new T.Bone(),
        fore = new T.Bone(),
        hand = new T.Bone()
      upper.name = 'UpperArm_' + side
      fore.name = 'Forearm_' + side
      hand.name = 'Hand_' + side
      root.add(upper)
      upper.add(fore)
      fore.add(hand)
      upper.position.x = i ? -0.2 : 0.2
      upper.rotation.set(0.67, 0.18, 0.23)
      fore.rotation.set(0.29, 0.05, 0.23)
      hand.rotation.y = 0.75
      fore.position.y = 0.26
      hand.position.y = 0.272
      return { upper, fore, hand, rest: [upper, fore, hand].map((b) => b.quaternion.clone()) }
    })
    const aim = palmAim(root, camera)
    const direction = camera.getWorldDirection(new T.Vector3())
    aim.fire()
    for (let i = 0; i < 4; i++) {
      aim.prepare()
      aim.tick(0.056)
    }
    for (const { upper, hand } of arms) {
      const line = hand
        .getWorldPosition(new T.Vector3())
        .sub(upper.getWorldPosition(new T.Vector3()))
        .normalize()
      assert.ok(line.dot(direction) > 0.95)
    }
    aim.reset()
    for (const { upper, fore, hand, rest } of arms) {
      for (const [i, bone] of [upper, fore, hand].entries())
        assert.ok(bone.quaternion.equals(rest[i]))
    }
  })
}
