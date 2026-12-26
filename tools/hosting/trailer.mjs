import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { sha256 } from './pack.mjs'

process.chdir(fileURLToPath(new URL('../../', import.meta.url)))
const source = 'test-results/local/launch/Emerald-City-Ballard-60.mp4'
const montageDigest = 'afcc32d927fbf6ae52d54fd66e20b2a5cb89b6b78c623f168b5d404d15ec986b'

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
  // Allow short bursts of detail for the flying debris and fast orbit.
  // Keep seek points within two seconds of each other at 60 fps.
  '-g',
  '120',
  '-crf',
  '18',
  '-maxrate',
  '10200k',
  '-bufsize',
  '17000k',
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
