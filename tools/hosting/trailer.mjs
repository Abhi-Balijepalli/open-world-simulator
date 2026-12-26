import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { sha256 } from './pack.mjs'

process.chdir(fileURLToPath(new URL('../../', import.meta.url)))
const source = 'test-results/local/launch/Emerald-City-Skyline-60.mp4'
const montageDigest = '1a943af627c508eba35e355c3eb41b1a9cd1ec944e82de7c58dc409a0c8d8c23'

assert.equal(sha256(readFileSync(source)), montageDigest, 'Review the source video first')
const dest = 'public/emerald-city.mp4'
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
  // The reviewed master carries model, map and soundtrack credits.
  '-map_metadata',
  '0',
  '-c:v',
  'libx264',
  '-threads',
  '6',
  '-preset',
  'slow',
  '-crf',
  '19',
  '-maxrate',
  '8400k',
  '-bufsize',
  '12800k',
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
