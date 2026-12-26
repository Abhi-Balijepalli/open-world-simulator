export const promenadeName = 'Aquarium promenade stone'

// West edge follows the pier walls and seawall. East edge meets the
// separate, live alignment of Alaskan Way. All values are in grid meters.
// Each row contains the south coordinate, west edge and east edge.
export const promenade = [
  // Follow the outside of the live Alaskan Way bend. A diagonal
  // straight to the pavilion would pave across both lanes.
  [1362, -308, -307],
  [1366, -309, -300],
  [1370, -309.7, -287],
  [1374.1, -310, -257],
  [1375.5, -310.5, -248],
  [1379.8, -311, -242.5],
  [1396, -305, -240],
  [1415, -300, -238],
  [1426, -301, -237.3],
  [1463, -289, -235],
  [1478, -298, -234.8],
  [1482, -300.7, -235.8],
  [1484, -302, -235.8],
  [1489, -306, -234.8],
  [1511.58, -270.84, -230.2],
  [1542.72, -261.82, -223.8],
]

export function onPromenade(x: number, z: number) {
  if (x < -311 || x > -223.8 || z < 1362 || z > 1542.72) return false
  for (let i = 1; i < promenade.length; i++) {
    const [s, l, r] = promenade[i - 1],
      [t, a, b] = promenade[i]
    if (z > t) continue
    const u = (z - s) / (t - s)
    return x >= l + (a - l) * u && x <= r + (b - r) * u
  }
  return false
}
