import assert from 'node:assert/strict'
import test from 'node:test'
import { Document } from '@gltf-transform/core'
import { inspect, inspectRig } from './check-local.mjs'

function rig() {
  const doc = new Document()
  const scene = doc.createScene()
  const skin = doc.createSkin()
  scene.addChild(doc.createNode().setMesh(doc.createMesh()).setSkin(skin))
  scene.addChild(doc.createNode('Hips').setTranslation([0, 1.06, 0]))
  for (const side of ['L', 'R']) {
    for (const part of ['Jet', 'Forearm', 'Hand', 'Palm', 'Launcher', 'Thumb']) {
      const node = doc.createNode(part + '_' + side)
      skin.addJoint(node)
      scene.addChild(node)
    }
  }
  for (const name of ['Idle', 'Hover', 'Fly', 'DualFire']) doc.createAnimation(name)
  return doc.getRoot()
}

test('local rig check reports optional gear and requires both wrist bindings', () => {
  const root = rig()
  const report = inspectRig(root)
  assert.deepEqual(report.launchers, ['Launcher_L', 'Launcher_R'])
  assert.equal(report.fingers, 2)
  assert.ok(report.clips.includes('DualFire'))
  root
    .listNodes()
    .find((n) => n.getName() === 'Hand_L')
    .setName('Other')
  assert.throws(() => inspectRig(root), /No active skin binds Forearm_L/)
})

test('a missing flight pose or duplicate motion fails validation', () => {
  const root = rig()
  const fly = root.listAnimations().find((a) => a.getName() === 'Fly')
  fly.setName('Other')
  assert.throws(() => inspectRig(root), /Missing motion Fly/)
  fly.setName('Idle')
  assert.throws(() => inspectRig(root), /distinct nonempty name/)
})

test('an external image in a binary scene fails before resource resolution', async () => {
  const json = JSON.stringify({ asset: { version: '2.0' }, images: [{ uri: 'missing.png' }] })
  const length = 4 * Math.ceil(json.length / 4)
  const bytes = Buffer.alloc(20 + length, 0x20)
  bytes.write('glTF')
  bytes.writeUInt32LE(2, 4)
  bytes.writeUInt32LE(bytes.length, 8)
  bytes.writeUInt32LE(length, 12)
  bytes.write('JSON', 16)
  bytes.write(json, 20)
  await assert.rejects(inspect(bytes), /external images/i)
})
