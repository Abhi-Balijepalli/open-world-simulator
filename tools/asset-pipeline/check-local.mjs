// Inspect one export in memory. The file is reopened on each run so an
// artist can re-export over the same local path without a second copy.
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { validateBytes } from 'gltf-validator'
import { MeshoptDecoder } from 'meshoptimizer'

export function inspectRig(root) {
  const scene = root.getDefaultScene() ?? root.listScenes()[0]
  if (!scene) throw new Error('Missing default scene')
  const nodes = new Map()
  const skins = new Set()
  scene.traverse((node) => {
    nodes.set(node.getName(), node)
    if (node.getMesh() && node.getSkin()) skins.add(node.getSkin())
  })

  const hips = nodes.get('Hips')?.getWorldTranslation()[1]
  if (!(hips >= 0.001)) throw new Error('Expected Hips above the origin in the bind pose')
  for (const side of ['L', 'R']) {
    const palm = 'Palm_' + side
    if (!nodes.has('Jet_' + side) || !nodes.has(palm))
      throw new Error('Missing Jet or Palm marker on side ' + side)
    const wrist = ['Forearm_' + side, 'Hand_' + side, palm]
    const found = [...skins].some((skin) => {
      const names = skin.listJoints().map((joint) => joint.getName())
      return wrist.every((name) => names.includes(name))
    })
    if (!found) throw new Error('No active skin binds ' + wrist.join(', '))
  }

  const clips = root.listAnimations().map((clip) => clip.getName())
  if (clips.includes('') || new Set(clips).size !== clips.length)
    throw new Error('Give every motion a distinct nonempty name')
  for (const name of ['Idle', 'Hover', 'Fly']) {
    if (!clips.includes(name)) throw new Error('Missing motion ' + name)
  }
  const joints = new Set([...skins].flatMap((skin) => skin.listJoints()))
  const names = [...joints].map((joint) => joint.getName())
  return {
    hipsMeters: hips,
    joints: joints.size,
    launchers: names.filter((name) => /^Launcher_[LR]$/.test(name)),
    fingers: names.filter((name) => /^(Index|Middle|Ring|Pinky|Thumb)_[LR]$/.test(name)).length,
    meshes: root.listMeshes().length,
    skins: skins.size,
    materials: root.listMaterials().length,
    textures: root.listTextures().length,
    clips,
  }
}

export async function inspect(bytes) {
  await MeshoptDecoder.ready
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
    'meshopt.decoder': MeshoptDecoder,
  })
  // binaryToJSON rejects external images and buffers. Never pass a file
  // path or resource resolver to the glTF reader or validator.
  const json = await io.binaryToJSON(bytes)
  const doc = await io.readJSON(json)
  const root = doc.getRoot()
  const compressed = root
    .listExtensionsUsed()
    .find((e) => e.extensionName === 'EXT_meshopt_compression')
  compressed?.dispose()
  const { issues } = await validateBytes(compressed ? await io.writeBinary(doc) : bytes, {
    format: 'glb',
    maxIssues: 2000,
  })
  if (issues.numErrors) {
    const first = issues.messages.find((m) => m.severity === 0)
    throw new Error(issues.numErrors + ' glTF errors. First error ' + JSON.stringify(first))
  }
  const warnings = new Map()
  for (const issue of issues.messages) {
    if (issue.severity === 1) warnings.set(issue.code, (warnings.get(issue.code) ?? 0) + 1)
  }
  return {
    bytes: bytes.length,
    validation: compressed ? 'decoded in memory' : 'original',
    errors: issues.numErrors,
    warnings: issues.numWarnings,
    warningCodes: Object.fromEntries(warnings),
    copyright: json.json.asset.copyright ?? null,
    ...inspectRig(root),
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.length > 3) throw new Error('Expected one optional input GLB')
  const source =
    process.argv[2] ?? new URL('../../.tools/local-suits/DeltaPilot.glb', import.meta.url)
  console.log(JSON.stringify(await inspect(await readFile(source)), null, 2))
}
