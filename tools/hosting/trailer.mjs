import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { sha256 } from './pack.mjs'

process.chdir(fileURLToPath(new URL('../../', import.meta.url)))
const source = 'test-results/local/launch/Emerald-City-Seattle.mp4'
const montageDigest = '1ea2a89976fa00ca2f4ffd6aa58acb4027c9f63b3a54b8aaf6b3fea9518285b3'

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
  '-map_metadata',
  '-1',
  '-c:v',
  'libx264',
  '-threads',
  '6',
  '-preset',
  'slow',
  '-crf',
  '20',
  '-maxrate',
  '4800k',
  '-bufsize',
  '7600k',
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
