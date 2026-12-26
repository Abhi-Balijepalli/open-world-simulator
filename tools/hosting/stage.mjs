import assert from 'node:assert/strict'
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { credits, meta, pack, sha256 } from './pack.mjs'

process.chdir(fileURLToPath(new URL('../../', import.meta.url)))
const page = 'dist/index.html'
const html = readFileSync(page, 'utf8')
assert(!existsSync('dist/media') && !html.includes('name="release-'), 'Run a fresh build first')
for (const { hash, source } of pack)
  assert.equal(sha256(readFileSync(source)), hash, 'Review ' + source)

for (const { source, path } of pack) {
  const dest = 'dist/' + path
  mkdirSync(dirname(dest), { recursive: true })
  // Vite already copied public files. Give the trailer its immutable URL
  // without shipping a second copy of the same movie.
  if (source.startsWith('public/')) renameSync('dist/' + source.slice(7), dest)
  else copyFileSync(source, dest)
}
copyFileSync('tools/hosting/NOTICE.txt', 'dist/NOTICE.txt')
copyFileSync('node_modules/mgrs/mgrs.js', 'dist/licensing/mgrs.txt')
writeFileSync(
  page,
  html
    .replace('</head>', meta + '\n  </head>')
    .replace('<div id="characterCredit"', credits + '\n        <div id="characterCredit"'),
)
