// The storefront coordinates on the west side of Ballard Avenue advance
// towards Market Street. These approximate spans follow the 34 surveyed
// window bays in ballardFront, including the two separate side entrances.
const shops: [number, number, string][] = [
  [0, 6.5, 'KAVU'],
  [8.1, 13.7, 'a & bé'],
  [16, 21.6, 'BON VOYAGE VINTAGE'],
  [21.6, 29.7, 'HOT CAKES'],
  [29.7, 37.9, 'SKÅL BEER HALL'],
  [37.9, 51.4, 'LA CARTA DE OAXACA'],
  [51.4, 64.9, 'SUNSET TAVERN'],
  [64.9, 81.1, 'BALLARD SMOKE SHOP'],
  [81.1, 92, 'SOARING HEART'],
]

export function ballardShopName(offset: number, width: number) {
  if (Math.abs(width - 91.96) > 0.1) return
  const along = offset + width / 2
  return shops.find(([a, b]) => along >= a && along < b)?.[2]
}
