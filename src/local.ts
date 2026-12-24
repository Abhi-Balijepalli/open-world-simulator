export type Outlines = [number, number[][]][]
export type Layer = { name: string; buildings: Outlines }
const el = (id: string) => document.getElementById(id)!

// A single atomic replacement retains the last good layer if parsing or storage fails.
export function stored(write?: Layer | null) {
  return new Promise<Layer | undefined>((resolve, reject) => {
    const req = indexedDB.open('emerald-local-map', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('layers')
    req.onerror = () => reject(req.error)
    req.onsuccess = () => {
      const db = req.result
      const tx = db.transaction('layers', write === undefined ? 'readonly' : 'readwrite')
      const store = tx.objectStore('layers')
      const op =
        write === undefined
          ? store.get('city')
          : write === null
            ? store.delete('city')
            : store.put(write, 'city')
      tx.oncomplete = () => {
        db.close()
        resolve(write === undefined ? op.result : undefined)
      }
      tx.onabort = () => {
        db.close()
        reject(tx.error)
      }
    }
  })
}
export function localMenu(current: Layer | undefined) {
  const result = el('mapStatus')
  const zip = el('zip') as HTMLInputElement,
    archive = el('mbtiles') as HTMLInputElement
  const reset = el('restoreLayer') as HTMLButtonElement,
    apply = el('applyLayer') as HTMLButtonElement
  const active = current
    ? current.name + ' • ' + current.buildings.length.toLocaleString() + ' outlines'
    : 'Bundled Seattle • 6,540 outlines'
  el('layerName').textContent = active
  el('activeLayer').textContent = active
  reset.hidden = !current
  let candidate: Layer | undefined
  async function run(fn: () => Promise<void>) {
    zip.disabled = archive.disabled = apply.disabled = reset.disabled = true
    try {
      await fn()
    } catch (e) {
      result.textContent = e instanceof Error ? e.message : 'Unable to load this file.'
    } finally {
      zip.disabled = archive.disabled = apply.disabled = reset.disabled = false
    }
  }
  zip.onchange = () =>
    run(async () => {
      const file = zip.files?.[0]
      if (!file) return
      candidate = undefined
      apply.hidden = true
      result.textContent = 'Reading Seattle outlines on this device…'
      const { importOutlines } = await import('./outlines')
      const buildings = await importOutlines(file)
      if (!buildings.length) throw new Error('No outlines inside the flight area.')
      candidate = { name: file.name, buildings }
      result.textContent =
        buildings.length.toLocaleString() +
        ' outlines found. ' +
        buildings.filter((b) => b[0] > 0).length.toLocaleString() +
        ' have usable heights. Applying restarts your flight.'
      apply.hidden = false
    })
  archive.onchange = () =>
    run(async () => {
      const file = archive.files?.[0]
      if (!file) return
      result.textContent = 'Comparing archived streets with the Seattle street index…'
      const { compareArchive } = await import('./archive')
      result.textContent = await compareArchive(file)
    })
  apply.onclick = () =>
    run(async () => {
      if (candidate) {
        await stored(candidate)
        location.reload()
      }
    })
  reset.onclick = () =>
    run(async () => {
      await stored(null)
      location.reload()
    })
}
