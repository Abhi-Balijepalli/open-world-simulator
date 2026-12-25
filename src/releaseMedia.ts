// The Firebase build names each reviewed file explicitly. A clean Vite build
// has no pack. Never take a model URL or soundtrack URL from the query string.
type Media = 'suit' | 'greeting' | 'intro' | 'score' | 'flight' | 'trailer'
const manual = new URLSearchParams(location.search).has('manual')

export function releaseMedia(name: Media) {
  if (manual) return
  const url = document.querySelector<HTMLMetaElement>(`meta[name="release-${name}"]`)?.content
  if (url && /^\/media\/[a-f0-9]{16}\/[\w-]+\.(glb|mp3|webm|mp4)$/.test(url)) return url
}

export function linkedMedia(name: Media) {
  if (
    import.meta.env.DEV &&
    !manual &&
    ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)
  )
    return document.querySelector<HTMLMetaElement>(`meta[name="local-${name}"]`)?.content
  return releaseMedia(name)
}

// Start the largest request during the engine import, never on the title screen.
// Keep one in-flight promise so rapid retries cannot duplicate the download.
let pending: Promise<Response | undefined> | undefined
export function preloadPilot() {
  const url = releaseMedia('suit')
  if (url) pending ??= fetch(url, { mode: 'same-origin' }).catch(() => undefined)
}

export async function fetchPilot(url: string) {
  const loading =
    pending ??
    fetch(url, { mode: 'same-origin', cache: releaseMedia('suit') ? 'default' : 'no-store' })
  pending = undefined
  const response = await loading
  if (!response?.ok) throw new Error('Could not load DeltaPilot. Retry or choose a local GLB.')
  return response.arrayBuffer()
}
