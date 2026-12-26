import { businesses, type Business } from './businesses.ts'
import { nearby } from './streets.ts'
import type { Point } from './world.ts'

export function searchKey(name: string) {
  return name
    .normalize('NFD')
    .replace(/\p{Mark}/gu, '')
    .toLowerCase()
    .replace(/[^\p{Letter}\d]/gu, '')
}

const listings = businesses.map((shop) => ({ shop, key: searchKey(shop.name) }))
export function matches(name: string, origin: Point, limit = 25) {
  const text = searchKey(name)
  return listings
    .filter((b) => b.key.includes(text))
    .map(({ shop, key }) => ({
      shop,
      priority: key === text ? 0 : key.startsWith(text) ? 1 : 2,
      distance: Math.hypot(origin.x - shop.x, origin.z - shop.z),
    }))
    .sort((a, b) => a.priority - b.priority || a.distance - b.distance || a.shop.id - b.shop.id)
    .slice(0, limit)
}

export function rangeLabel(distance: number) {
  return distance < 1000 ? Math.round(distance) + ' m' : (distance / 1000).toFixed(1) + ' km'
}

export function directory(
  origin: Point,
  input: HTMLInputElement,
  preview: (shop: Business) => void,
) {
  const list = document.getElementById('businessList')!
  const sites = document.getElementById('locations')!
  const places = document.getElementById('placesTab')!
  const shops = document.getElementById('shopsTab')!
  let selected: Business | undefined
  function show(active: boolean, results?: ReturnType<typeof matches>) {
    sites.hidden = active
    list.hidden = !active
    places.setAttribute('aria-pressed', String(!active))
    shops.setAttribute('aria-pressed', String(active))
    if (!active) return
    const fragment = document.createDocumentFragment()
    const found = results ?? matches(input.value, origin)
    if (!found.length) {
      const empty = document.createElement('p')
      empty.textContent = 'No businesses found. Try a shorter name.'
      fragment.append(empty)
    }
    for (const { shop, distance } of found) {
      const button = document.createElement('button')
      button.type = 'button'
      button.setAttribute('aria-pressed', String(selected === shop))
      const name = document.createElement('span')
      name.textContent = shop.name
      const street = document.createElement('small')
      street.textContent = [nearby(shop.x, shop.z, 120).name, rangeLabel(distance)]
        .filter(Boolean)
        .join(' · ')
      button.append(name, street)
      button.onclick = () => {
        list.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false')
        button.setAttribute('aria-pressed', 'true')
        selected = shop
        preview(shop)
      }
      fragment.append(button)
    }
    list.replaceChildren(fragment)
    list.scrollTop = 0
  }
  places.onclick = () => show(false)
  shops.onclick = () => show(true)
  return {
    selected() {
      return selected && input.value === selected.name ? selected : undefined
    },
    first() {
      return matches(input.value, origin, 1)[0]?.shop
    },
    reset() {
      selected = undefined
      show(false)
    },
    filter(preferLandmark: boolean) {
      selected = undefined
      const q = input.value.trim()
      if (preferLandmark) return show(false)
      const found = matches(q, origin)
      show(!list.hidden || (q.length > 1 && found.length > 0), found)
    },
    locate(shop: Business) {
      selected = shop
      preview(shop)
      show(true)
    },
    refresh() {
      if (!list.hidden) show(true)
    },
  }
}
