import { readFile, writeFile } from 'node:fs/promises'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, meshopt, prune, weld } from '@gltf-transform/functions'
import { validateBytes } from 'gltf-validator'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'

async function validate(glb, label) {
  const { issues } = await validateBytes(glb, { maxIssues: 2000 })
  console.log(
    label,
    glb.length,
    'bytes',
    issues.numErrors,
    'errors',
    issues.numWarnings,
    'warnings',
  )
  if (issues.numErrors || issues.numWarnings)
    console.log(issues.messages.filter((m) => m.severity <= 1).slice(0, 5))
  if (issues.numErrors) throw new Error('Invalid GLB: ' + label)
}

// The standalone nozzle is the only writable asset in this workflow.
// Keep both paths under the generated work directory.
const source = new URL('./.work/nozzle.glb', import.meta.url)
const destination = new URL('./.work/nozzle.meshopt.glb', import.meta.url)
if (process.argv.length !== 2) throw new Error('Run nozzle.sh to generate the fixture')

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.encoder': MeshoptEncoder,
  'meshopt.decoder': MeshoptDecoder,
})
const input = await readFile(source)
await validate(input, 'Nozzle source')
const doc = await io.readBinary(input)
const transforms = [weld(), dedup(), prune({ keepLeaves: true, keepAttributes: true })]
await doc.transform(...transforms, meshopt({ encoder: MeshoptEncoder, level: 'high' }))
const bytes = await io.writeBinary(doc)

// The Khronos validator cannot read EXT_meshopt_compression directly.
// Decode the exact delivery buffer and validate its quantized primitives.
const decoded = await io.readBinary(bytes)
const root = decoded.getRoot()
const ext = root.listExtensionsUsed().find((e) => e.extensionName === 'EXT_meshopt_compression')
if (!ext) throw new Error('Missing meshopt stream')
ext.dispose()
await validate(await io.writeBinary(decoded), 'Decoded delivery model')
let triangles = 0
for (const mesh of root.listMeshes()) {
  for (const p of mesh.listPrimitives()) {
    if (p.getMode() !== 4) throw new Error('Expected triangle primitives')
    triangles += (p.getIndices() ?? p.getAttribute('POSITION')).getCount() / 3
  }
}
console.log({
  destination: destination.pathname,
  triangles,
  animations: root.listAnimations().length,
  bytes: bytes.length,
})
if (!triangles || !root.listScenes().length) throw new Error('Empty scene')
const animated = root
  .listAnimations()
  .some((clip) => clip.listChannels().some((channel) => channel.getTargetPath() === 'weights'))
if (!animated) throw new Error('Missing iris animation after mesh compression')
await writeFile(destination, bytes)
