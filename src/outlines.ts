// Import only the selected local archive. The game's building format stores exterior
// rings in latitude/longitude order and uses zero for unknown vertical dimensions.
import { unzip, type Unzipped } from 'fflate'
import proj4 from 'proj4'

type RecordRow = [number, number[][]]
type Point = number[]
const west = -122.372,
  east = -122.318,
  south = 47.593,
  north = 47.633
const decoder = new TextDecoder()
const nextFrame = () => new Promise<void>((resolve) => setTimeout(resolve, 0))
const mb = 1024 * 1024

async function archive(file: File) {
  if (file.size > 350 * mb) throw Error('Select a ZIP smaller than 350 MB.')
  const data = new Uint8Array(await file.arrayBuffer())
  let size = 0
  const files = await new Promise<Unzipped>((resolve, reject) => {
    unzip(
      data,
      {
        filter(entry) {
          if (
            !/\.(shp|prj|dbf|geojson|json)$/i.test(entry.name) ||
            /(^|\/)(__MACOSX|\._)/i.test(entry.name)
          )
            return false
          size += entry.originalSize
          if (size > 700 * mb || (/json$/i.test(entry.name) && entry.originalSize > 160 * mb)) {
            reject(
              Error(
                'Archive exceeds browser memory limits. Export a smaller area or use a shapefile.',
              ),
            )
            return false
          }
          return true
        },
      },
      (error, result) => (error ? reject(Error('Unable to read ZIP archive.')) : resolve(result)),
    )
  })
  return new Map(Object.entries(files).map(([name, bytes]) => [name.toLowerCase(), bytes]))
}

// Seattle State Plane North (US survey feet) and UTM Zone 10N.
const statePlane =
  '+proj=lcc +lat_1=48.7333333333333 +lat_2=47.5 +lat_0=47 +lon_0=-120.8333333333333 +x_0=500000 +y_0=0 +datum=NAD83 +units=us-ft'
// The 2023 city ZIP uses NAD83(HARN) State Plane North, US survey feet.
// EPSG operation 1901 has coordinate-frame rotations in arcseconds. Proj4's
// +towgs84 uses position vectors, so the three rotation signs are reversed.
const harn = statePlane.replace(
  '+datum=NAD83',
  '+ellps=GRS80 +towgs84=-0.991,1.9072,0.5129,0.0257899075194932,0.0096500989602704,0.0116599432323421,0',
)
function projection(crs: string) {
  const code = crs.match(/EPSG(?::|\/)+(?:0\/)?(\d+)$/i)?.[1]
  if (code === '4326' || /CRS84$/i.test(crs)) return (point: Point) => point
  const cityHarn = /^PROJCS\s*\[\s*"NAD_1983_HARN_StatePlane_Washington_North_FIPS_4601_Feet"/i
  const source =
    code === '2926' || cityHarn.test(crs)
      ? harn
      : code === '2285'
        ? statePlane
        : code === '26910'
          ? '+proj=utm +zone=10 +datum=NAD83 +units=m'
          : code
            ? 'EPSG:' + code
            : crs
  try {
    const transform = proj4(source, 'EPSG:4326')
    return (point: Point) => transform.forward([point[0], point[1]])
  } catch {
    throw Error('Unknown coordinate system. Export the outlines in WGS84 (EPSG:4326).')
  }
}

// A horizontal CRS unit does not specify a vertical field's unit. Do not
// mistake roof elevations, floor counts, or a bare HEIGHT for measured meters.
function heightScale(name: string) {
  const key = name.toLowerCase().replace(/[^a-z]/g, '')
  if (!/^(bldg|building)?(height|hgt|ht)(ft|feet|m|meters|metres)$/.test(key)) return 0
  return /(ft|feet)$/.test(key) ? 0.3048 : 1
}
function meters(value: unknown, scale: number) {
  const h = Number(value) * scale
  return h > 0 && h <= 400 ? Math.round(h * 100) / 100 : 0
}

function area(ring: Point[]) {
  let sum = 0
  const [x, y] = ring[0]
  for (let i = 2; i < ring.length; i++) {
    const a = ring[i - 1],
      b = ring[i]
    sum += (a[0] - x) * (b[1] - y) - (b[0] - x) * (a[1] - y)
  }
  return sum / 2
}

function collect(rows: RecordRow[], crs: string) {
  const project = projection(crs)
  let vertices = 0
  return (ring: Point[], height: number) => {
    if (ring.length < 3) return
    if (ring.length > 100000) throw Error('Unexpectedly complex polygon in building layer.')
    // Exclude distant features before projecting all their vertices.
    const [x, y] = project(ring[0])
    if (x < west - 0.02 || x > east + 0.02 || y < south - 0.02 || y > north + 0.02) return
    let points = ring.map(project)
    if (points.some((p) => !Number.isFinite(p[0]) || !Number.isFinite(p[1]))) return
    // Clip against each side of the game rectangle. Add edge intersections
    // instead of snapping every out-of-bounds vertex onto the boundary.
    for (const [axis, edge, sign] of [
      [0, west, 1],
      [0, east, -1],
      [1, south, 1],
      [1, north, -1],
    ]) {
      const clipped: Point[] = []
      let a = points[points.length - 1]
      for (const b of points) {
        const inside = (b[axis] - edge) * sign >= 0
        if (inside !== (a[axis] - edge) * sign >= 0) {
          const t = (edge - a[axis]) / (b[axis] - a[axis])
          clipped.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])])
        }
        if (inside) clipped.push(b)
        a = b
      }
      if (clipped.length < 3) return
      points = clipped
    }
    const output: Point[] = []
    let previous = ''
    for (const [lon, lat] of points) {
      const p = [Math.round(lat * 1e6) / 1e6, Math.round(lon * 1e6) / 1e6]
      if (p.join() !== previous) output.push(p)
      previous = p.join()
    }
    if (output[0].join() === previous) output.pop()
    if (output.length < 3 || Math.abs(area(output)) * 75000 * 111200 < 10) return
    vertices += output.length
    if (vertices > 600000 || rows.length >= 40000)
      throw Error('Too much detail. Try a smaller building layer.')
    rows.push([height, output])
  }
}

function dbfHeight(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length)
  const header = view.getUint16(8, true),
    stride = view.getUint16(10, true)
  if (!stride || header > bytes.length) throw Error('Invalid DBF table.')
  let offset = 1,
    length = 0,
    scale = 0
  for (let i = 32; i + 32 <= header && bytes[i] !== 13; i += 32) {
    scale = heightScale(decoder.decode(bytes.subarray(i, i + 11)).split('\0')[0])
    length = bytes[i + 16]
    if (scale) break
    offset += length
  }
  return (index: number) => {
    const row = header + stride * index
    if (row + stride > bytes.length) throw Error('SHP and DBF record counts do not match.')
    if (bytes[row] === 42) return -1 // deleted record
    if (!scale || offset + length > stride) return 0
    return meters(decoder.decode(bytes.subarray(row + offset, row + offset + length)), scale)
  }
}

async function readShapes(bytes: Uint8Array, dbf: Uint8Array, prj: Uint8Array, rows: RecordRow[]) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length)
  const int = (pos: number) => view.getUint32(pos, true)
  if (view.getUint32(0) !== 9994 || ![5, 15, 25].includes(int(32)))
    throw Error('Choose a polygon shapefile.')
  const crs = decoder.decode(prj).trim()
  if (!/^(PROJCS|GEOGCS|PROJCRS|GEOGCRS)\s*\[/i.test(crs))
    throw Error('Missing or invalid shapefile projection.')
  const add = collect(rows, crs)
  const height = dbfHeight(dbf)
  // Read one record at a time. PolygonZ and PolygonM append their extra
  // dimensions after the XY array. Neither is a building height.
  let record = 0,
    offset = 100
  while (offset < bytes.length) {
    if (++record % 4096 === 0) await nextFrame()
    const start = offset + 8
    offset = start + view.getUint32(offset + 4) * 2
    if (offset > bytes.length || offset < start + 4) throw Error('Truncated building shapefile.')
    if (int(start) === 0) continue
    const parts = int(start + 36),
      count = int(start + 40)
    const xy = start + 44 + parts * 4
    if (parts > count || xy + count * 16 > offset || count > 100000)
      throw Error('Invalid polygon record.')
    const h = height(record - 1)
    if (h < 0) continue
    const rings: Point[][] = []
    let outer = 0
    for (let i = 0; i < parts; i++) {
      const begin = int(start + 44 + i * 4)
      const end = i + 1 === parts ? count : int(start + 48 + i * 4)
      if (begin >= end || end > count) throw Error('Invalid shapefile part.')
      const ring: Point[] = []
      for (let j = begin; j < end; j++) {
        ring.push([view.getFloat64(xy + j * 16, true), view.getFloat64(xy + j * 16 + 8, true)])
      }
      const signed = area(ring)
      if (Math.abs(signed) > Math.abs(outer)) outer = signed
      rings.push(ring)
    }
    // Exterior rings wind opposite to courtyards. Using the largest exterior
    // also handles exporters that reverse both winding conventions.
    for (const ring of rings) if (rings.length === 1 || area(ring) * outer > 0) add(ring, h)
  }
}

async function readGeoJSON(bytes: Uint8Array, rows: RecordRow[]) {
  const json = JSON.parse(decoder.decode(bytes))
  if (json.type !== 'FeatureCollection' || !Array.isArray(json.features))
    throw Error('Expected a GeoJSON FeatureCollection.')
  const add = collect(rows, json.crs ? json.crs.properties?.name || 'unknown' : 'EPSG:4326')
  for (let i = 0; i < json.features.length; i++) {
    if (i % 4096 === 0) await nextFrame()
    const { geometry, properties } = json.features[i]
    if (!geometry || !['Polygon', 'MultiPolygon'].includes(geometry.type)) continue
    let height = 0
    for (const [key, value] of Object.entries(properties || {})) {
      height = meters(value, heightScale(key))
      if (height) break
    }
    const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
    for (const polygon of polygons) if (polygon.length) add(polygon[0], height)
  }
}

export async function importOutlines(file: File): Promise<[number, number[][]][]> {
  const files = await archive(file)
  const names = Array.from(files.keys())
  const shapes = names.filter((n) => n.endsWith('.shp'))
  const geo = names.filter((n) => n.endsWith('.geojson') || n.endsWith('.json'))
  const rows: RecordRow[] = []
  if (shapes.length) {
    if (shapes.length !== 1) throw Error('Choose an archive containing just one shapefile layer.')
    const stem = shapes[0].slice(0, -4)
    const dbf = files.get(stem + '.dbf'),
      prj = files.get(stem + '.prj')
    if (!dbf || !prj) throw Error('Keep matching .shp, .dbf and .prj files together in the ZIP.')
    await readShapes(files.get(shapes[0])!, dbf, prj, rows)
  } else if (geo.length === 1) {
    await readGeoJSON(files.get(geo[0])!, rows)
  } else throw Error('Select a ZIP with a building shapefile or a single GeoJSON file.')
  if (!rows.length)
    throw Error('No usable outlines in central Seattle. Check the projection and coverage.')
  return rows
}
