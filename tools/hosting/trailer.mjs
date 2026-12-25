import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { sha256 } from './pack.mjs'

process.chdir(fileURLToPath(new URL('../../', import.meta.url)))
const source = 'test-results/local/launch/Seattle-Flight-X.mp4'
const montageDigest = 'bf3742ecd8ff09f4111f8e1f459bc0cd7845106bc0fe7b55d0af1a1cf63b0227'

assert.equal(sha256(readFileSync(source)), montageDigest, 'Review the source video first')
mkdirSync('.tools/hosting', { recursive: true })
const dest = '.tools/hosting/seattle-flight.mp4'
assert(!existsSync(dest), 'Move the previous web encode before making another')
// Keep the original audio stream and resolution. Move metadata ahead
// of the frames so the player can start without fetching the whole movie.
const ffmpeg = existsSync('.tools/bin/ffmpeg') ? '.tools/bin/ffmpeg' : 'ffmpeg'
execFileSync(ffmpeg, [
  '-nostdin',
  '-hide_banner',
  '-loglevel',
  'error',
  '-i',
  source,
  '-map',
  '0:v:0',
  '-map',
  '0:a:0',
  '-map_metadata',
  '-1',
  '-c:v',
  'libx264',
  '-threads',
  '6',
  '-preset',
  'medium',
  '-crf',
  '19',
  '-maxrate',
  '5800k',
  '-bufsize',
  '9000k',
  '-pix_fmt',
  'yuv420p',
  '-c:a',
  'copy',
  '-movflags',
  '+faststart',
  dest,
])

console.log(
  'Review the new encode and update the trailer pin in pack.mjs',
  sha256(readFileSync(dest)),
)
