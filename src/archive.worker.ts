/// <reference lib="webworker" />
/// <reference types="vite/client" />
import * as Sqlite from 'wa-sqlite'
import { Base } from 'wa-sqlite/src/VFS.js'
import loadSqlite from 'wa-sqlite/dist/wa-sqlite.mjs'
import wasm from 'wa-sqlite/dist/wa-sqlite.wasm?url'
import { VectorTile } from '@mapbox/vector-tile'
import { PbfReader } from 'pbf'
import { decompressSync } from 'fflate'

// SQLite reads pages from the selected File. No sidecar files or writes.
class LocalArchive extends Base {
  name = 'archive'
  reader = new FileReaderSync()
  constructor(private file: File) {
    super()
  }
  xOpen(_name: string | null, _id: number, flags: number, output: DataView) {
    if (!(flags & Sqlite.SQLITE_OPEN_MAIN_DB)) return Sqlite.SQLITE_CANTOPEN
    output.setInt32(0, Sqlite.SQLITE_OPEN_READONLY, true)
    return Sqlite.SQLITE_OK
  }
  xClose() {
    return Sqlite.SQLITE_OK
  }
  xWrite() {
    return Sqlite.SQLITE_READONLY
  }
  xAccess(_name: string, _flags: number, out: DataView) {
    out.setInt32(0, 0, true)
    return Sqlite.SQLITE_OK
  }
  xFileSize(_id: number, out: DataView) {
    out.setBigInt64(0, BigInt(this.file.size), true)
    return Sqlite.SQLITE_OK
  }
  xRead(_id: number, destination: Uint8Array | { value: Uint8Array }, offset: number) {
    const out = destination instanceof Uint8Array ? destination : destination.value
    const data = this.reader.readAsArrayBuffer(this.file.slice(offset, offset + out.byteLength))
    out.set(new Uint8Array(data))
    if (data.byteLength === out.byteLength) return Sqlite.SQLITE_OK
    out.fill(0, data.byteLength)
    return Sqlite.SQLITE_IOERR_SHORT_READ
  }
}

const abbreviations: Record<string, string> = {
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
}
const normalize = (s: string) =>
  (s.toUpperCase().match(/[A-Z0-9]+/g) || []).map((w) => abbreviations[w] || w).join(' ')

async function compare(file: File, streetNames: string[]) {
  const api = Sqlite.Factory(await loadSqlite({ locateFile: () => wasm }))
  const archive = new LocalArchive(file)
  api.vfs_register(archive)
  const db = await api.open_v2('local.mbtiles', Sqlite.SQLITE_OPEN_READONLY, archive.name)
  try {
    await api.exec(db, 'PRAGMA trusted_schema=OFF; PRAGMA query_only=ON; PRAGMA temp_store=MEMORY')
    const current = new Set(streetNames.map(normalize))
    const decompressed = new Uint8Array(16 * 1024 * 1024)
    for (let z = 14; z >= 11; z--) {
      const n = 2 ** z
      const x = (lon: number) => ((lon + 180) / 360) * n
      const y = (lat: number) => ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) * n) / 2
      const left = x(-122.372),
        right = x(-122.318),
        top = y(47.633),
        bottom = y(47.593)
      const historical = new Set<string>()
      let tiles = 0
      const sql = `SELECT tile_column,tile_row,tile_data FROM tiles WHERE zoom_level=${z}
        AND tile_column BETWEEN ${Math.floor(left)} AND ${Math.floor(right)}
        AND tile_row BETWEEN ${n - 1 - Math.floor(bottom)} AND ${n - 1 - Math.floor(top)}`
      await api.exec(db, sql, ([column, row, blob]) => {
        if (!(blob instanceof Uint8Array)) return
        const bytes =
          (blob[0] === 31 && blob[1] === 139) ||
          (blob[0] === 120 && (blob[0] * 256 + blob[1]) % 31 === 0)
            ? decompressSync(blob, { out: decompressed })
            : blob
        const tile = new VectorTile(new PbfReader(bytes))
        tiles++
        for (const key of ['transportation_name', 'transportation']) {
          const layer = tile.layers[key]
          if (!layer) continue
          for (let i = 0; i < layer.length; i++) {
            const feature = layer.feature(i)
            if (feature.type !== 2) continue
            const props = feature.properties
            const name = props.name || props['name:en'] || props.name_en
            if (typeof name !== 'string') continue
            const [a, b, c, d] = feature.bbox().map((v) => v / layer.extent)
            const u = Number(column),
              v = n - 1 - Number(row)
            if (u + c < left || u + a > right || v + d < top || v + b > bottom) continue
            historical.add(normalize(name))
          }
        }
      })
      if (historical.size) {
        const common = [...historical].filter((name) => current.has(name)).length
        return `${tiles} Seattle tile${tiles === 1 ? '' : 's'} at zoom ${z} · ${historical.size} archive name${historical.size === 1 ? '' : 's'} · ${common} of ${current.size} current names matched. Name comparison only.`
      }
    }
    return 'No named Seattle road lines found at zoom levels 11–14.'
  } finally {
    await api.close(db)
  }
}
self.onmessage = async ({ data }) => {
  try {
    self.postMessage(await compare(data.file, data.streetNames))
  } catch (error) {
    console.error(error)
    self.postMessage('Unable to read the archive. Check that it contains OpenMapTiles vector data.')
  }
}
