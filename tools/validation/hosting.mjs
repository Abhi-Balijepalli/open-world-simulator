import assert from 'node:assert/strict'
import { lstatSync, readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { credits, meta, pack, sha256 } from '../hosting/pack.mjs'

export const project = 'emerald-city-flight-a79d46'
const root = fileURLToPath(new URL('../../', import.meta.url))
export const branding = [
  'favicon.ico',
  'favicon.svg',
  'apple-touch-icon.png',
  'emerald-city-seattle.jpg',
]

// Production has no SPA rewrites. A missing recording, asset or private route
// must be a 404 rather than a 200 response containing the game's HTML.
export function checkDestination(config, alias, target) {
  assert.equal(config.hosting.public, 'dist')
  assert(!config.hosting.rewrites && !config.hosting.site && !config.hosting.target)
  assert.deepEqual(config.hosting.predeploy, ['npm run hosting:verify'])
  assert.equal(alias, project, 'Review the Emerald City project alias')
  if (target) assert.equal(target, project, 'Refusing to deploy to another project')
}

export function checkRelease(dir, files = pack) {
  const required = new Set([
    'index.html',
    'NOTICE.txt',
    'licensing/notices.txt',
    'licensing/mgrs.txt',
    ...branding,
    ...files.map((f) => f.path),
  ])
  const dirs = new Set([
    'assets',
    'licensing',
    'media',
    ...files.map((f) => f.path.slice(0, f.path.lastIndexOf('/'))),
  ])
  let size = 0
  let count = 0
  function inspect(prefix) {
    for (const item of readdirSync(join(dir, prefix), { withFileTypes: true })) {
      const path = prefix + item.name
      if (item.isDirectory()) {
        assert(dirs.has(path), 'Unexpected directory ' + path)
        inspect(path + '/')
        continue
      }
      assert(item.isFile(), 'No links or special files allowed in ' + path)
      // assets.mjs independently verifies every binary in Vite's assets directory.
      assert(
        required.delete(path) ||
          /^assets\/[\w.-]+-[\w-]{8}\.(js|css|glb|hdr|jpg|webp|woff2?|mp3|webm|wasm)$/.test(path),
        'Unexpected output ' + path,
      )
      size += lstatSync(join(dir, path)).size
      count++
    }
  }
  assert(lstatSync(dir).isDirectory(), 'Build output must be a directory')
  inspect('')
  assert.deepEqual([...required], [], 'Incomplete hosting release')
  const html = readFileSync(join(dir, 'index.html'), 'utf8')
  assert(html.includes(meta) && html.includes(credits), 'Missing release media or attribution')
  assert.equal(html.match(/name="release-/g)?.length, pack.length)
  assert(!/\/__local\/|name="local-|\/Users\/|file:\/\//i.test(html), 'Private URL in index')
  // These public files are outside Vite's hashed assets directory.
  for (const file of branding) {
    const original = readFileSync(join(root, 'public', file))
    assert(original.equals(readFileSync(join(dir, file))), 'Review ' + file)
  }
  assert.equal(
    readFileSync(join(dir, 'NOTICE.txt'), 'utf8'),
    readFileSync(join(root, 'tools/hosting/NOTICE.txt'), 'utf8'),
  )
  assert.equal(
    readFileSync(join(dir, 'licensing/mgrs.txt'), 'utf8'),
    readFileSync(join(root, 'node_modules/mgrs/mgrs.js'), 'utf8'),
  )
  for (const { path, hash } of files)
    assert.equal(sha256(readFileSync(join(dir, path))), hash, 'Review ' + path)
  return { count, size }
}

if (resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const json = (f) => JSON.parse(readFileSync(join(root, f), 'utf8'))
  checkDestination(
    json('firebase.json'),
    json('.firebaserc').projects.emerald,
    process.env.PROJECT_DIR && process.env.GCLOUD_PROJECT,
  )
  const { count, size } = checkRelease(join(root, 'dist'))
  console.log('Firebase Hosting checked', count, 'files,', size, 'bytes')
}
