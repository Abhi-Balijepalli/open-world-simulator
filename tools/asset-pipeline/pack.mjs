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

const [source, destination] = process.argv.slice(2)
if (!source || !destination || source === destination)
  throw new Error('Expected distinct input.glb and output.glb paths')

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.encoder': MeshoptEncoder,
  'meshopt.decoder': MeshoptDecoder,
})
const input = await readFile(source)
await validate(input, source)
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
  destination,
  triangles,
  animations: root.listAnimations().length,
  bytes: bytes.length,
})
if (!triangles || !root.listScenes().length) throw new Error('Empty scene')
await writeFile(destination, bytes)
