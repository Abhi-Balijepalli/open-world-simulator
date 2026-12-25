// Run after npm ci. No network access, browser, Blender or graphics libraries.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { posix } from 'node:path'
import { fileURLToPath } from 'node:url'

process.chdir(fileURLToPath(new URL('../../', import.meta.url)))
const output = 'docs/asset-library/manifest.json'
const text = (path) => readFileSync(path, 'utf8')
const digest = (data, algorithm = 'sha256') => createHash(algorithm).update(data).digest('hex')
const ledger = Object.assign({}, ...JSON.parse(text('data/terrain-sources.json')))

function dimensions(file, data) {
  if (file.endsWith('.hdr')) {
    const m = data.toString('ascii', 0, 256).match(/-Y (\d+) \+X (\d+)/)
    assert(m, file)
    return [Number(m[2]), Number(m[1])]
  }
  if (file.endsWith('.webp')) {
    assert.equal(data.toString('ascii', 0, 4), 'RIFF', file)
    assert.equal(data.toString('ascii', 8, 16), 'WEBPVP8 ', 'Expected a lossy VP8 still in ' + file)
    assert.equal(data.readUIntBE(23, 3), 0x9d012a, file)
    return [data.readUInt16LE(26) & 0x3fff, data.readUInt16LE(28) & 0x3fff]
  }
  if (file.endsWith('.jpg')) {
    assert.equal(data.readUInt16BE(0), 0xffd8, file)
    for (let i = 2; i < data.length; i += 2 + data.readUInt16BE(i + 2)) {
      const marker = data.readUInt16BE(i)
      if (marker === 0xffc0 || marker === 0xffc2)
        return [data.readUInt16BE(i + 7), data.readUInt16BE(i + 5)]
      assert(marker !== 0xffda, 'JPEG is missing a supported frame header in ' + file)
    }
    assert.fail(file)
  }
  return null
}

// The shipped module has a single embedded PNG and indexed triangle lists.
// Reading the accessors is independent of Meshopt's compressed byte layout.
function moduleInfo(bytes) {
  assert.equal(bytes.toString('ascii', 0, 4), 'glTF')
  assert.equal(bytes.readUInt32LE(8), bytes.length)
  const end = 20 + bytes.readUInt32LE(12)
  const gltf = JSON.parse(bytes.toString('utf8', 20, end))
  let triangles = 0
  for (const mesh of gltf.meshes)
    for (const p of mesh.primitives) {
      assert.equal(p.mode ?? 4, 4)
      triangles += gltf.accessors[p.indices].count / 3
    }
  assert.equal(gltf.images.length, 1)
  const png = end + 8 + (gltf.bufferViews[gltf.images[0].bufferView].byteOffset ?? 0)
  assert.equal(bytes.readUInt32BE(png), 0x89504e47)
  return {
    polygonCount: triangles,
    textureResolution: [bytes.readUInt32BE(png + 16), bytes.readUInt32BE(png + 20)],
  }
}

// A contributor must supply provenance before a new file can be indexed.
// --write refreshes measured fields only. Unreviewed entries fail both modes.
const catalog = JSON.parse(text(output))
const { assets } = catalog
const expected = ['assets', 'data'].flatMap((dir) =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter(
      (e) =>
        e.isFile() &&
        !e.name.startsWith('.') &&
        e.name !== 'terrain-sources.json' &&
        !e.name.endsWith('.md'),
    )
    .map((e) => posix.join(e.parentPath.replaceAll('\\', '/'), e.name)),
)
const styles = text('src/style.css') + text('src/arrival.css')
for (const m of styles.matchAll(/@import ['"](@fontsource\/.+?\.css)['"]/g)) {
  const css = 'node_modules/' + m[1]
  for (const f of text(css).matchAll(/url\((\.\/files\/.+?)\)/g))
    expected.push(posix.join(posix.dirname(css), f[1]))
}
// Only the selected in-game loading view participates in the distribution.
for (const m of text('src/arrival.css').matchAll(/url\(['"](\.\.\/docs\/asset-library\/[^'"]+)['"]\)/g))
  expected.push(posix.join('src', m[1]))
expected.push('node_modules/wa-sqlite/dist/wa-sqlite.wasm')
assert.deepEqual(
  assets.map((a) => a.file).sort(),
  expected.sort(),
  'Classify new assets before release',
)
for (const file of catalog.documentation) assert(text(file).trim(), file)
for (const a of assets) {
  for (const key of [
    'name',
    'category',
    'source',
    'creator',
    'license',
    'requiredAttribution',
    'collision',
    'lod',
    'status',
  ]) {
    assert(typeof a[key] === 'string' && a[key].trim(), a.file + ' missing ' + key)
  }
  assert.equal(new URL(a.originalUrl).protocol, 'https:', a.file)
  const bytes = readFileSync(a.file)
  if (a.source === 'Poly Haven')
    assert.equal(digest(bytes, 'md5'), a.providerMD5, 'Check provider metadata for ' + a.file)
  const image = ledger[posix.basename(a.file)]
  if (image) assert.equal(digest(bytes), image.sha256, a.file)
  if (a.file.endsWith('.json')) JSON.parse(bytes)
  Object.assign(a, {
    fileSizeBytes: bytes.length,
    sha256: digest(bytes),
    polygonCount: null,
    textureResolution: dimensions(a.file, bytes),
  })
  if (a.file.endsWith('.glb')) Object.assign(a, moduleInfo(bytes))
}
const manifest = JSON.stringify(catalog, null, 2) + '\n'
if (process.argv.includes('--write')) writeFileSync(output, manifest)
else
  assert(
    text(output) === manifest,
    'Manifest out of date. Review changes and run node tools/validation/assets.mjs --write',
  )

// Data JSON is embedded in the Vite bundles. Other resources are copied as
// separate files with content hashes in their names. Compare actual bytes.
if (process.argv.includes('--dist')) {
  const files = readdirSync('dist/assets').filter((f) => !/\.(?:js|css|map)$/.test(f))
  const bundled = files.map((f) => digest(readFileSync('dist/assets/' + f)))
  assert.deepEqual(
    bundled.sort(),
    assets
      .filter((a) => !a.file.endsWith('.json'))
      .map((a) => a.sha256)
      .sort(),
    'Review dist/assets',
  )
  assert.equal(text('dist/licensing/notices.txt'), text('public/licensing/notices.txt'))
}
console.log(
  assets.length,
  'entries,',
  assets.reduce((n, a) => n + a.fileSizeBytes, 0),
  'source bytes',
)
