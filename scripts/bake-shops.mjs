/**
 * Puts the real businesses of Damrak and Dam square on the fronts of the city: their names and addresses
 * (OpenStreetMap, ODbL) and the logos of brands (Wikimedia Commons, trademarks of their owners). Writes
 * `public/city/shops.webp` with all signs, and `public/city/shops.json` with their places. Run it again after bake-city.mjs.
 * Run: node scripts/bake-shops.mjs <folder for the downloads>
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { extname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { readLook } from '../src/components/3D/city/looks.js'
import { KIND } from '../src/components/3D/ride/grid.js'
import { getCity, kindAt, readCity, STOPS, streetsAt } from '../src/components/3D/ride/map.js'
import { cached, frame, getJson, PLAN, place, round, toWorld } from './city-geo.mjs'
import { COMMON_SHOPS, FONTS, GOODS_LOOKS, styleOf } from './shop-styles.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const cache = process.argv[2]
if (!cache) throw new Error('Give a folder for the downloads')
mkdirSync(join(cache, 'logos'), { recursive: true })
await readCity(readFileSync(join(root, 'public/city/amsterdam.dat')))

/** Pixels of one sign for the front, and of the square sign next to it. */
const SIGN = [640, 96]
const COLUMNS = 2
const STREETS = ['Damrak', 'Dam']
const AMENITIES =
  'cafe|restaurant|bar|pub|fast_food|ice_cream|bureau_de_change|pharmacy|theatre|bank'

/**
 * Fronts of large buildings without houses, on the axes of the plan: [from, to, height of the sign, metres before the line]. They are
 * the lines of `largeFront` in city-landmarks.mjs. Without the last number a sign hangs just
 * before the wall and its cornice. The sign of Krasnapolsky stands on the roof above its door.
 */
const FRONTS = {
  bijenkorfWest: [[-10.4, 187.9], [-30.1, 297.8], 4.55],
  bijenkorfSouth: [[-30.1, 297.8], [-3.8, 302.4], 4.55],
  krasnapolsky: [[47, 311.6], [42.5, 340.7], 5.2, 3.4],
  industria: [[18.5, 376.6], [-18, 383.7], 4.35],
  store: [[-45.9, 391.2], [-83.6, 409.5], 4.75]
}
/** Fronts with things in their windows. The wall stands a little before the line, as in city-landmarks.mjs. */
const STORE = ['bijenkorfWest', 'bijenkorfSouth']
const STORE_WALL = 0.5
/** Businesses in large buildings: [front, width of the sign]. */
const IN_LARGE = {
  'De Bijenkorf': [
    ['bijenkorfWest', 10],
    ['bijenkorfSouth', 9]
  ],
  Hermès: [['bijenkorfWest', 4.6]],
  Bruna: [['bijenkorfWest', 4.6]],
  'Anantara Grand Hotel Krasnapolsky': [['krasnapolsky', 8.6]],
  "Ripley's Believe It or Not": [['industria', 7]],
  'Hotel Twenty Seven': [['industria', 7]],
  Bougainville: [['industria', 5]],
  'Peek & Cloppenburg': [['store', 9]],
  'Madame Tussauds Amsterdam': [['store', 9]]
}
/** The Beurs is a plain building of the map. Its signs hang on the wall at the Damrak: [name, width]. */
const IN_BEURS = { 'Beurs van Berlage': 9, 'The Seafood Bar': 5.5, 'House of Noa': 5.5 }

/** Shops on a corner have fronts on both sides of it: [x, z] of each one in the ride. */
const CORNERS = {
  // Where the Nieuwendijk comes to the Dam
  Swarovski: [
    [-38.7, -5.5],
    [-37.4, -0.6],
    [-33.4, 1.3]
  ],
  // Where the Damrak comes to the Dam
  Dior: [
    [-34.6, 44.4],
    [-31.1, 48.2]
  ]
}
/** Businesses that OpenStreetMap does not have. */
const EXTRA = [{ name: 'Dior', kind: 'clothes', street: 'Dam', number: '2' }]
/** Large shops on the Damrak, and how many free fronts next to them they also have. */
const WIDE = { Primark: 3, 'TK Maxx': 1 }
/** Houses that stay on the Damrak between the shops. */
const HOUSES = 2

// --- The businesses
const osm = await cached(cache, 'businesses.json', () => {
  const where = `[name]["addr:street"~"^(${STREETS.join('|')})$"]`
  return getJson('https://overpass-api.de/api/interpreter', {
    method: 'POST',
    body: new URLSearchParams({
      data: `[out:json][timeout:90][bbox:52.3692,4.8855,52.3812,4.905];(
        nwr${where}[shop];nwr${where}[amenity~"^(${AMENITIES})$"];
        nwr${where}[tourism~"^(hotel|hostel|museum|attraction)$"];
      );out center;`
    })
  })
})
const seen = new Set()
const businesses = osm.elements
  .map(({ tags, ...element }) => {
    const [x, z] = place(element.center ?? element)
    const kind = tags.shop ?? tags.amenity ?? tags.tourism
    const [street, number] = [tags['addr:street'], tags['addr:housenumber'] ?? '']
    return { name: tags.name, kind, street, number, x, z }
  })
  .filter(({ kind }) => kind !== 'vacant')
  // Some places are in the data two times: as a building and as a point
  .filter(({ name, number }) => {
    const key = `${name} ${number}`
    return !seen.has(key) && seen.add(key)
  })
  .concat(EXTRA)
  .sort((a, b) => a.street.localeCompare(b.street) || parseInt(a.number) - parseInt(b.number) || 0)

// --- Places on the houses
const streetOf = ([x, z, turn]) => {
  const [sin, cos] = [Math.sin(turn), Math.cos(turn)]
  for (const out of [3, 8, 14]) {
    const [found] = streetsAt(x + sin * out, z + cos * out, 16, ({ name }) => name)
    if (found) return found.part.name
  }
  return null
}
const isStop = ([x, z]) =>
  Object.values(STOPS).some(({ front }) => Math.hypot(front[0] - x, front[1] - z) < 0.5)
const fronts = getCity()
  .bays.filter(bay => !isStop(bay))
  .map(bay => ({ bay, x: bay[0], z: bay[1], street: streetOf(bay) }))
const bays = fronts.filter(({ bay, x, z }) => {
  const [sin, cos] = [Math.sin(bay[2]), Math.cos(bay[2])]
  const { stairs, isAtWater } = readLook(bay[5])
  // A bike or a board before the window is no problem
  const isOnStreet = [2, 3].every(
    out => ![KIND.building, KIND.water].includes(kindAt(x + sin * out, z + cos * out))
  )
  return isOnStreet && !stairs && !isAtWater
})
/** Squares of metres, so two businesses never stand in the wrong order. A front in another street counts as far. */
const costOf = (business, bay) =>
  (business.x - bay.x) ** 2 + (business.z - bay.z) ** 2 + (STREETS.includes(bay.street) ? 0 : 400)
/** The last house that a business can move to, in square metres. */
const FARTHEST = 32 ** 2

const isLarge = ({ name }) => name in IN_LARGE || name in IN_BEURS
const homes = new Map()
const taken = new Map()
const corners = Object.entries(CORNERS).flatMap(([name, places]) => {
  const business = businesses.find(business => business.name === name)
  return places.map(([x, z]) => {
    const bay = bays.find(bay => Math.hypot(bay.x - x, bay.z - z) < 1)
    if (!business || !bay) throw new Error(`No corner for ${name}`)
    return [business, bay]
  })
})
const cornerBays = new Set(corners.map(([, bay]) => bay))
for (const business of businesses.filter(business => !isLarge(business))) {
  if (business.name in CORNERS) continue
  // A place on the water, such as a pier, has no front
  if (business.number.startsWith('Pier') || business.name === 'Nieuwe Kerk') continue
  const [best] = bays
    .filter(bay => !taken.has(bay) && !cornerBays.has(bay) && costOf(business, bay) < FARTHEST)
    .sort((a, b) => costOf(business, a) - costOf(business, b))
  if (!best) continue
  homes.set(business, best)
  taken.set(best, business)
}
// Moves and swaps until nothing gets shorter
for (let isBetter = true; isBetter; ) {
  isBetter = false
  for (const business of homes.keys())
    for (const bay of bays) {
      if (cornerBays.has(bay)) continue
      const [home, other] = [homes.get(business), taken.get(bay)]
      if (other === business || costOf(business, bay) >= FARTHEST) continue
      const before = costOf(business, home) + (other ? costOf(other, bay) : 0)
      const after = costOf(business, bay) + (other ? costOf(other, home) : 0)
      if (after >= before - 1e-6) continue
      homes.set(business, bay)
      taken.set(bay, business)
      if (other) {
        homes.set(other, home)
        taken.set(home, other)
      } else taken.delete(home)
      isBetter = true
    }
}

// --- The Damrak is full of shops: the large ones get wider, and common ones fill the other fronts
const filled = [...corners]
const freeFronts = () =>
  bays
    .filter(bay => bay.street === 'Damrak' && !taken.has(bay))
    .sort((a, b) => frame.toFrame(a.x, a.z)[1] - frame.toFrame(b.x, b.z)[1])
const fill = (business, bay) => {
  filled.push([business, bay])
  taken.set(bay, business)
}
for (const [business, bay] of corners) taken.set(bay, business)
for (const [name, count] of Object.entries(WIDE)) {
  const [business, home] = [...homes].find(([business]) => business.name === name)
  const far = bay => Math.hypot(bay.x - home.x, bay.z - home.z)
  const near = freeFronts().sort((a, b) => far(a) - far(b))
  for (const bay of near.slice(0, count)) fill(business, bay)
}
const free = freeFronts()
const stay = Array.from({ length: HOUSES }, (_, i) =>
  Math.round((free.length * (i + 1)) / (HOUSES + 1))
)
free
  .filter((_, i) => !stay.includes(i))
  .forEach((bay, i) => {
    const [name, kind] = COMMON_SHOPS[i % COMMON_SHOPS.length]
    fill({ name, kind }, bay)
  })

// --- Signs
const signs = []
const signOf = ({ name, kind }) => {
  const style = styleOf(name, kind)
  const label = style.text ?? name
  let i = signs.findIndex(sign => sign.label === label)
  if (i < 0) i = signs.push({ label, ...style }) - 1
  return i
}
const shops = [...homes, ...filled].map(([business, { bay }]) => {
  const { paint, awning, goods, logo } = styleOf(business.name, business.kind)
  return {
    ...{ name: business.name, at: [bay[0], bay[1]], sign: signOf(business) },
    ...{ paint, awning, goods, isBrand: Boolean(logo) }
  }
})
/** Shops of the city file in these streets whose place went to a neighbour. They are houses now. */
const houses = fronts
  .filter(entry => entry.bay[6] && STREETS.includes(entry.street) && !taken.has(entry))
  .map(({ x, z }) => [x, z])

const walls = []
/** Hangs signs next to each other on one front, as close as possible to their real places. */
function hang(front, wanted) {
  const [from, to, high, out = 1.15] = FRONTS[front]
  const length = Math.hypot(to[0] - from[0], to[1] - from[1])
  const [da, db] = [(to[0] - from[0]) / length, (to[1] - from[1]) / length]
  let free = 1
  const list = wanted
    .map(([business, width]) => {
      const [a, b] = toPlan(business)
      // The roof above the door of the hotel is in the middle
      const along = front === 'krasnapolsky' ? length / 2 : (a - from[0]) * da + (b - from[1]) * db
      return { business, width, along }
    })
    .sort((a, b) => a.along - b.along)
  let rest = list.reduce((sum, { width }) => sum + width + 1, 0)
  for (const { business, width, along } of list) {
    const start = Math.max(free, Math.min(along - width / 2, length - rest))
    free = start + width + 1
    rest -= width + 1
    const middle = start + width / 2
    const [x, z] = toWorld(...PLAN.fromFrame(from[0] + da * middle, from[1] + db * middle))
    const [x2, z2] = toWorld(...PLAN.fromFrame(to[0], to[1]))
    // The front looks to the right of the way from its left end to its right end
    const way = Math.atan2(x2 - x, z2 - z)
    const turn = way - Math.PI / 2
    walls.push([
      ...[x + Math.sin(turn) * out, high, z + Math.cos(turn) * out, turn, width].map(v =>
        round(v, 3)
      ),
      signOf(business)
    ])
  }
}
/** The part of the plan near the Dam is not moved, so the world and the plan differ only by a turn. */
function toPlan({ x, z }) {
  const [origin, right, down] = [
    [0, 0],
    [1, 0],
    [0, 1]
  ].map(at => toWorld(...PLAN.fromFrame(...at)))
  const [dx, dz] = [x - origin[0], z - origin[1]]
  return [
    dx * (right[0] - origin[0]) + dz * (right[1] - origin[1]),
    dx * (down[0] - origin[0]) + dz * (down[1] - origin[1])
  ]
}
for (const front of Object.keys(FRONTS))
  hang(
    front,
    businesses.flatMap(business =>
      (IN_LARGE[business.name] ?? [])
        .filter(([name]) => name === front)
        .map(([, width]) => [business, width])
    )
  )
const stores = STORE.map(name => {
  const [from, to] = FRONTS[name]
  const [[x, z], [x2, z2]] = [from, to].map(at => toWorld(...PLAN.fromFrame(...at)))
  const turn = Math.atan2(x2 - x, z2 - z) - Math.PI / 2
  const [dx, dz] = [Math.sin(turn) * STORE_WALL, Math.cos(turn) * STORE_WALL]
  return [x + dx, z + dz, turn, Math.hypot(x2 - x, z2 - z)].map(value => round(value, 3))
})
/** The first wall from the middle of the Damrak to the east, for a place along the street. */
function wallAt(along) {
  for (let across = 38; across < 90; across += 0.05) {
    const place = frame.fromFrame(across, along)
    if (kindAt(...place) === KIND.building) return place
  }
  throw new Error('No wall of the Beurs')
}
const inBeurs = businesses
  .filter(({ name }) => name in IN_BEURS)
  .map(business => ({ business, along: frame.toFrame(business.x, business.z)[1] }))
// The wall is not parallel to the frame. Its direction comes from a long piece, because the cells are steps.
const [first, last] = [Math.min, Math.max].map(pick => wallAt(pick(...inBeurs.map(b => b.along))))
const beursTurn = Math.atan2(last[0] - first[0], last[1] - first[1]) - Math.PI / 2
for (const { business, along } of inBeurs) {
  const [x, z] = wallAt(along)
  const out = 0.45
  walls.push([
    ...[x + Math.sin(beursTurn) * out, 3.55, z + Math.cos(beursTurn) * out, beursTurn].map(v =>
      round(v, 3)
    ),
    ...[IN_BEURS[business.name], signOf(business)]
  ])
}

// --- The picture of all signs
async function loadLogo(name) {
  const file = join(cache, 'logos', name)
  if (!existsSync(file)) {
    const response = await fetch(
      `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(name)}`,
      { headers: { 'User-Agent': 'map-data-check/1.0' } }
    )
    if (!response.ok) throw new Error(`${response.status} for ${name}`)
    writeFileSync(file, Buffer.from(await response.arrayBuffer()))
  }
  const type = { '.svg': 'svg+xml', '.png': 'png', '.jpg': 'jpeg' }[extname(name)]
  return `data:image/${type};base64,${readFileSync(file).toString('base64')}`
}
for (const sign of signs) if (sign.logo) sign.logo = await loadLogo(sign.logo)

const rows = Math.ceil(signs.length / COLUMNS)
const browser = await chromium.launch()
const page = await browser.newPage()
const families = Object.entries(FONTS)
  .map(([name, weight]) => `family=${name.replaceAll(' ', '+')}:wght@${weight}`)
  .join('&')
await page.setContent(
  `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?${families}">`,
  { waitUntil: 'networkidle' }
)
const picture = await page.evaluate(
  async ({ signs, rows, SIGN, COLUMNS, FONTS }) => {
    for (const [name, weight] of Object.entries(FONTS)) {
      const found = await document.fonts.load(`${weight} 40px "${name}"`)
      if (!found.length) throw new Error(`No font ${name}`)
    }
    const [wide, high] = SIGN
    const canvas = document.createElement('canvas')
    Object.assign(canvas, { width: (wide + high) * COLUMNS, height: high * rows })
    const context = canvas.getContext('2d')
    Object.assign(context, { textAlign: 'center', textBaseline: 'middle' })

    /** Writes lines as large as they fit in a box. */
    const write = (lines, { ink, font }, [x, y, w, h]) => {
      const setSize = size => (context.font = `${FONTS[font]} ${size}px "${font}", sans-serif`)
      setSize(100)
      const widest = Math.max(...lines.map(line => context.measureText(line).width))
      const size = Math.min((w / widest) * 100, h / lines.length / 1.12)
      setSize(size)
      context.fillStyle = ink
      lines.forEach((line, i) =>
        context.fillText(line, x + w / 2, y + h / 2 + (i - (lines.length - 1) / 2) * size * 1.08)
      )
    }
    const draw = (image, [x, y, w, h]) => {
      const scale = Math.min(w / image.width, h / image.height)
      const size = [image.width * scale, image.height * scale]
      context.drawImage(image, x + (w - size[0]) / 2, y + (h - size[1]) / 2, ...size)
    }
    const loadImage = async ({ logo, isWhite }) => {
      const image = new Image()
      image.src = logo
      await image.decode()
      // Large, so a small vector file stays sharp
      const copy = document.createElement('canvas')
      const scale = 900 / Math.max(image.width, image.height)
      Object.assign(copy, { width: image.width * scale, height: image.height * scale })
      const paper = copy.getContext('2d')
      paper.drawImage(image, 0, 0, copy.width, copy.height)
      if (isWhite) {
        paper.globalCompositeOperation = 'source-in'
        paper.fillStyle = '#ffffff'
        paper.fillRect(0, 0, copy.width, copy.height)
      }
      return copy
    }
    /** Up to three lines of words that are about as long as each other. */
    const breakLines = text => {
      const words = text.split(' ')
      const lines = ['']
      const limit = Math.max(text.length / 3, ...words.map(word => word.length))
      for (const word of words) {
        const last = lines[lines.length - 1]
        if (last && last.length + word.length + 1 > limit) lines.push(word)
        else lines[lines.length - 1] = last ? `${last} ${word}` : word
      }
      return lines
    }

    for (const [i, sign] of signs.entries()) {
      const x = (i % COLUMNS) * (wide + high)
      const y = Math.floor(i / COLUMNS) * high
      context.save()
      context.beginPath()
      context.rect(x, y, wide + high, high)
      context.clip()
      context.fillStyle = sign.back
      context.fillRect(x, y, wide + high, high)
      const text = sign.text && (sign.isLoud ? sign.text.toUpperCase() : sign.text)
      const logo = sign.logo && (await loadImage(sign))
      const inside = [x + 24, y + 12, wide - 48, high - 24]
      if (logo && text) {
        draw(logo, [x + 90, y + 12, 90, high - 24])
        write([text], sign, [x + 195, y + 14, 340, high - 28])
      } else if (logo) draw(logo, inside)
      else write([text], sign, inside)
      const square = [x + wide + 9, y + 9, high - 18, high - 18]
      if (logo) draw(logo, square)
      else write(breakLines(text), sign, square)
      context.restore()
    }
    return canvas.toDataURL('image/webp', 0.86)
  },
  { signs, rows, SIGN, COLUMNS, FONTS }
)
await browser.close()
writeFileSync(join(root, 'public/city/shops.webp'), Buffer.from(picture.split(',')[1], 'base64'))

// --- The places
// `realShops.js` in the ride explains the fields
writeFileSync(
  join(root, 'public/city/shops.json'),
  JSON.stringify({
    sheet: { columns: COLUMNS, rows, wide: SIGN[0], square: SIGN[1] },
    shops,
    houses,
    walls,
    stores,
    goods: GOODS_LOOKS
  })
)

const placed = new Set([
  ...homes.keys(),
  ...corners.map(([business]) => business),
  ...businesses.filter(isLarge)
])
console.log({
  businesses: businesses.length,
  shops: shops.length,
  walls: walls.length,
  houses: houses.length,
  commonShops: free.length - HOUSES,
  blocked: fronts.filter(entry => entry.street === 'Damrak' && !bays.includes(entry)).length,
  signs: signs.length,
  picture: `${Math.round((picture.length * 0.75) / 1000)} kB`,
  farthest: [...homes]
    .map(([a, b]) => [Math.round(Math.hypot(a.x - b.x, a.z - b.z)), a.name, b.street])
    .sort((a, b) => b[0] - a[0])
    .slice(0, 6),
  withoutPlace: businesses.filter(business => !placed.has(business)).map(({ name }) => name)
})
