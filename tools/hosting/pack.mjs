import { createHash } from 'node:crypto'

// Review new exports before changing these pins. Never glob Downloads, the
// recordings directory, or test results into a public Firebase release.
const linked = '.tools/local-suits/'
export const sha256 = (data) => createHash('sha256').update(data).digest('hex')

function asset(key, file, hash) {
  return {
    key,
    source: key === 'trailer' ? '.tools/hosting/' + file : linked + file,
    hash,
    path: 'media/' + hash.slice(0, 16) + '/' + file,
  }
}

export const pack = [
  asset(
    'suit',
    'DeltaPilot.glb',
    'b5d5330b71fba756d085696e54df5dc113269eed8b2bd38e1eeddbee59890c8b',
  ),
  asset('intro', 'intro.mp3', '32dfddfae85da569bd525037611aa222ab3beba462511b4591154c97ae4cca85'),
  asset('score', 'inbound.mp3', 'b2b7ffbaa8e42e014d699350f7b3410fddb87a7fc2a30993e71662fc9f01a0b9'),
  asset(
    'greeting',
    'welcome-home.mp3',
    'a432308237bc60501355d10c8fbe0e5afdfd0deff7d03b0efa58d7278f63efaf',
  ),
  asset(
    'flight',
    'flight.webm',
    '59e1756479a34e297891381b5daafc405ec131ce0bff804101aebf485b9243b7',
  ),
  asset(
    'trailer',
    'seattle-flight.mp4',
    'a3398c3dae1973ed04d923efb63a49d3b2759e1d86c44714e93e8fbbf8da2290',
  ),
]
export const meta = pack
  .map(({ key, path }) => `<meta name="release-${key}" content="/${path}" />`)
  .join('\n    ')
export const credits = `<h3>DeltaPilot and flight films</h3>
        <p>Iron Man by Grant Riley • CC BY-NC 4.0 • Adapted armor, rig and animations</p>
        <p>AC/DC • Shoot to Thrill · Dialogue from Iron Man 2</p>
        <p><a href="/NOTICE.txt" target="_blank" rel="noopener">Model and recording credits</a></p>`
