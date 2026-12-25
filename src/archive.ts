import central from '../data/streets.json' with { type: 'json' }

// Compare like extents. The worker reads the historical central tile set.
const streetNames = [...new Set(central.map(([name]) => name as string))]

/** Compare a user-selected archive locally, without replacing the game's map. */
export async function compareArchive(file: File): Promise<string> {
  if ((await file.slice(0, 16).text()) !== 'SQLite format 3\0')
    return 'Select an uncompressed SQLite MBTiles archive.'
  return new Promise((resolve) => {
    const worker = new Worker(new URL('./archive.worker.ts', import.meta.url), { type: 'module' })
    const finish = (message: string) => {
      clearTimeout(timeout)
      worker.terminate()
      resolve(message)
    }
    const timeout = setTimeout(
      () => finish('Comparison took too long. Try the offline tool.'),
      90000,
    )
    worker.onmessage = (event) => finish(event.data)
    worker.onerror = () => finish('Could not start the local map reader. Try the offline tool.')
    worker.postMessage({ file, streetNames })
  })
}
