import test from 'node:test'
import assert from 'node:assert/strict'
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { branding, checkDestination, checkRelease, project } from '../tools/validation/hosting.mjs'
import { credits, meta, pack, sha256 } from '../tools/hosting/pack.mjs'

test('Firebase deployment stays scoped to the dedicated project and dist', () => {
  const config = { hosting: { public: 'dist', predeploy: ['npm run hosting:verify'] } }
  checkDestination(config, project, project)
  assert.throws(() => checkDestination(config, project, 'another-project'))
  assert.throws(() => checkDestination(config, 'another-project', project))
  config.hosting.public = '.'
  assert.throws(() => checkDestination(config, project, project))
})

test('release checks reject misplaced files, wrong bytes, local URLs and symlinks', (t) => {
  const base = mkdtempSync(join(tmpdir(), 'emerald-hosting-'))
  t.after(() => rmSync(base, { recursive: true, force: true }))
  const write = (path, bytes) => writeFileSync(join(base, path), bytes)
  mkdirSync(join(base, 'licensing'))
  mkdirSync(join(base, 'assets'))
  write('licensing/notices.txt', 'test')
  copyFileSync('tools/hosting/NOTICE.txt', join(base, 'NOTICE.txt'))
  copyFileSync('node_modules/mgrs/mgrs.js', join(base, 'licensing/mgrs.txt'))
  for (const file of branding) copyFileSync(join('public', file), join(base, file))
  write('index.html', meta + credits)
  // Do not require the deployment operator's media to run CI.
  const fixture = pack.map(({ key, path }) => {
    mkdirSync(join(base, path, '..'), { recursive: true })
    write(path, key)
    return { path, hash: sha256(key) }
  })
  const verify = () => checkRelease(base, fixture)
  assert.equal(verify().count, 4 + branding.length + pack.length)
  write('emerald-city-seattle.jpg', 'stale card')
  assert.throws(verify, /Review emerald-city-seattle.jpg/)
  copyFileSync('public/emerald-city-seattle.jpg', join(base, 'emerald-city-seattle.jpg'))
  for (const path of ['.env', 'source.zip', 'assets/index-12345678.js.map', 'media/original.mp3']) {
    write(path, 'unexpected')
    assert.throws(verify, /Unexpected output/)
    rmSync(join(base, path))
  }
  write('index.html', meta + credits + '/__local/intro.mp3')
  assert.throws(verify, /Private URL/)
  write('index.html', meta + credits)
  write(fixture[0].path, 'new model')
  assert.throws(verify, /Review media/)
  rmSync(join(base, fixture[0].path))
  assert.throws(verify, /Incomplete hosting/)
  symlinkSync(join(base, 'index.html'), join(base, fixture[0].path))
  assert.throws(verify, /No links/)
})
