import { streetNames } from './streets.ts'
import { footprints, northFootprints, southFootprints } from './footprints.ts'

export type Outlines = [number, number[][]][]
export type Layer = { name: string; buildings: Outlines }
const el = (id: string) => document.getElementById(id)!

// Accept historical full spellings while always returning a present-day SDOT
// name. The Seattle archive also spells out alleys, trails and driveways.
const words: Record<string, string> = {
  FIRST: '1ST',
  SECOND: '2ND',
  THIRD: '3RD',
  FOURTH: '4TH',
  FIFTH: '5TH',
  SIXTH: '6TH',
  SEVENTH: '7TH',
  EIGHTH: '8TH',
  NINTH: '9TH',
  TENTH: '10TH',
  STREET: 'ST',
  AVENUE: 'AVE',
  ROAD: 'RD',
  BOULEVARD: 'BLVD',
  PLACE: 'PL',
  DRIVE: 'DR',
  LANE: 'LN',
  COURT: 'CT',
  HIGHWAY: 'HWY',
  NORTH: 'N',
  SOUTH: 'S',
  EAST: 'E',
  WEST: 'W',
  ALLEY: 'AL',
  TRAIL: 'TRL',
  DRIVEWAY: 'DRWY',
}
const abbreviated = (name: string) =>
  (name.match(/[A-Z0-9]+/g) ?? []).map((w) => words[w] || w).join(' ')
export function resolveStreetName(input: string) {
  const name = input.trim().toUpperCase()
  if (streetNames.includes(name)) return name
  const short = abbreviated(name)
  // SDOT uses some road types as proper names, e.g. COURT PL and S LANE ST.
  const matches = streetNames.filter((s) => abbreviated(s) === short)
  return matches.length === 1 ? matches[0] : name
}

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
    ? current.name +
      ' • ' +
      current.buildings.length.toLocaleString() +
      ' core outlines + ' +
      northFootprints.length.toLocaleString() +
      ' northern outlines + ' +
      southFootprints.length.toLocaleString() +
      ' SoDo outlines'
    : 'Bundled Seattle • ' +
      (footprints.length + northFootprints.length + southFootprints.length).toLocaleString() +
      ' outlines'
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
      const [{ importOutlines }, { matchHeights }] = await Promise.all([
        import('./outlines'),
        import('./heights'),
      ])
      const rows = await importOutlines(file)
      const { buildings, matched, parts } = matchHeights(rows, footprints)
      candidate = { name: file.name, buildings }
      const supplied = rows.filter(([height]) => height > 0).length
      result.textContent =
        `${rows.length.toLocaleString()} outlines • ${supplied.toLocaleString()} supplied heights • ` +
        `${matched.toLocaleString()} matched heights • ${parts.toLocaleString()} retained tower parts. ` +
        `${(rows.length - supplied - matched).toLocaleString()} use generated heights. Applying restarts your flight.`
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
