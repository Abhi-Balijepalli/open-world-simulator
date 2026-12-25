// Rebuild from the installed, lockfile-pinned notices. Run npm ci first.
import { strict as assert } from 'node:assert'
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

process.chdir(fileURLToPath(new URL('../../', import.meta.url)))
const destination = 'public/licensing/notices.txt'
const read = (path) =>
  readFileSync(path, 'utf8')
    .trim()
    .replace(/[ \t]+$/gm, '')
const { packages } = JSON.parse(read('package-lock.json'))
const sections = [
  'Emerald City • Runtime notices\n\nMap data and art credits are in the game under Credits & map sources.',
  'Emerald City • Original code and procedural assets\n\n' + read('LICENSE'),
]

// Three embeds the meshoptimizer decoder. Its package appears as development
// only in package-lock.json via @types/three. Confirm the embedded revision.
const decoder = read('node_modules/three/examples/jsm/libs/meshopt_decoder.module.js')
const revision = packages['node_modules/meshoptimizer'].version.replace(/\.0$/, '')
assert(decoder.includes('Built from meshoptimizer ' + revision), 'Review meshoptimizer notice')
for (const [path, meta] of Object.entries(packages)) {
  if (!path || (meta.dev && path !== 'node_modules/meshoptimizer')) continue
  const { name, version } = JSON.parse(read(path + '/package.json'))
  if (name.startsWith('@types/')) continue
  assert.equal(version, meta.version, name + ' version differs from lockfile')
  const license = readdirSync(path).find((f) => /^license(\.md|\.txt)?$/i.test(f))
  assert(license, 'Check licensing of ' + name)
  let heading = name + ' ' + version
  let notice = read(path + '/' + license)
  if (name === 'three') {
    // Physical storefront signs include outlines from Three's Helvetiker Bold.
    notice += '\n\nHelvetiker Bold\n\n' + read(path + '/examples/fonts/LICENSE')
  }
  if (name === 'mgrs') {
    const info = read(path + '/readme.md')
    const start = info.indexOf('Licensed under the MIT license except')
    assert(start >= 0, 'Review mgrs provenance')
    notice += '\n\n' + info.slice(start) + '\n\n' + read(path + '/openmap.md')
  }
  if (name === '@mapbox/point-geometry') {
    // The bundled triangulator and point library use the same Mapbox ISC
    // notice, including copyright year (github.com/mapbox/earcut/tree/v3.0.1).
    assert(read('node_modules/three/src/extras/lib/earcut.js').includes('version 3.0.1'))
    assert(notice.startsWith('Copyright (c) 2024, Mapbox'))
    heading += ' and Mapbox Earcut 3.0.1 (Three.js) • ISC License'
  }
  sections.push(heading + '\n\n' + notice)
}
const result = sections.join('\n\n' + '='.repeat(72) + '\n\n') + '\n'
if (process.argv.includes('--write')) {
  mkdirSync(dirname(destination), { recursive: true })
  writeFileSync(destination, result)
} else {
  assert(
    read(destination) === result.trim(),
    'Refresh with node tools/validation/notices.mjs --write',
  )
}
console.log(destination, sections.length - 2, 'dependency notices')
