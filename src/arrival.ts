export {}

// Keep the first response small enough to give feedback while the browser
// fetches Seattle's street and building data. Don't estimate download times.
const cover = document.getElementById('arrival')!
const status = document.getElementById('arrivalStatus')!
const retry = cover.querySelector('a')!
const url = new URL(location.href)
const native = url.searchParams.get('renderer') === 'webgpu'

function failed() {
  if (!cover.isConnected || cover.classList.contains('ready')) return
  cover.querySelector('div')!.remove()
  status.textContent =
    'Seattle could not start. Check your connection and browser graphics settings.'
  if (native) {
    url.searchParams.set('renderer', 'webgl')
    retry.textContent = 'Try WebGL 2'
  }
  retry.href = url.href
  retry.hidden = false
}

async function start() {
  const onError = () => {
    if (retry.hidden) failed()
  }
  window.addEventListener('error', onError)
  try {
    await import('./main')
    // The game registers its animation loop at the end of the import.
    // Wait for a rendered frame so a slow device never fades to black.
    await new Promise(requestAnimationFrame)
    await new Promise(requestAnimationFrame)
    if (!retry.hidden) return
    cover.classList.add('ready')
    window.setTimeout(() => cover.remove(), 300)
  } catch (error) {
    console.error(error)
    onError()
  } finally {
    window.removeEventListener('error', onError)
  }
}
void start()
