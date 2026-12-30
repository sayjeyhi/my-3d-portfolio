import { createMesher } from './mesher'
import { createRandom } from './random'

const keyOf = (x, z) => `${x},${z}`
/**
 * The file of `scripts/bake-shops.mjs`, and its places in maps. `sheet` has the columns and rows of the signs in
 * `shops.webp` and the pixels of a wide and a square sign. `at` of a shop is the place of its house in the city file,
 * and `sign` its number in the picture. `houses` had a shop in the city file that stands next to them now. `walls` are
 * the signs on large buildings: x, y and z of the middle, direction, width and number in the picture. `stores` are
 * the fronts of the Bijenkorf: x and z of the left end, direction and width. `goods` are the things in the windows.
 */
let plan = null
const shops = new Map()
const houses = new Set()

/** Takes the shops. It comes before the first house. */
export function readShops(file) {
  plan = file
  for (const shop of plan.shops) shops.set(keyOf(...shop.at), shop)
  for (const at of plan.houses) houses.add(keyOf(...at))
}

/** The real business in the house at a place of the city file, or undefined. */
export const realShopAt = (x, z) => shops.get(keyOf(x, z))
/** True for a house without a shop whose place in the city file still has one. */
export const isPlainHouse = (x, z) => houses.has(keyOf(x, z))

/** Corners of a sign in `shops.webp`, from the lower left one. The edges stay out, or the neighbours show far away. */
function uvsOf(sign, isSquare) {
  const { columns, rows, wide, square } = plan.sheet
  const [width, height] = [(wide + square) * columns, square * rows]
  const left = (sign % columns) * (wide + square) + (isSquare ? wide : 0)
  const right = left + (isSquare ? square : wide)
  const top = Math.floor(sign / columns) * square
  const [u0, u1] = [(left + 2) / width, (right - 2) / width]
  const [v0, v1] = [1 - (top + square - 2) / height, 1 - (top + 2) / height]
  return [
    [u0, v0],
    [u1, v0],
    [u1, v1],
    [u0, v1]
  ]
}

/** Light box with the name, flat on the wall. `x` and `y` are its middle, and `z` its front. */
export function addNameSign({ box, quad }, sign, [x, y, z], width, deep = 0.12) {
  const [half, tall] = [width / 2, (width * plan.sheet.square) / plan.sheet.wide / 2]
  box(
    'paint',
    [x - half - 0.04, y - tall - 0.04, z - deep],
    [x + half + 0.04, y + tall + 0.04, z - 0.005],
    '#1d1f1e',
    'f'
  )
  quad(
    'shops',
    [
      [x - half, y - tall, z],
      [x + half, y - tall, z],
      [x + half, y + tall, z],
      [x - half, y + tall, z]
    ],
    '#ffffff',
    uvsOf(sign, false)
  )
}

/** Square light box across the pavement, for people who come along the street. `y` is its lower side. */
export function addSideSign({ box, quad }, sign, x, y) {
  const [near, far, size] = [0.18, 0.98, 0.8]
  box('metal', [x - 0.02, y + size / 2 - 0.03, 0], [x + 0.02, y + size / 2 + 0.03, near], '#17191b')
  box('paint', [x - 0.06, y, near], [x + 0.06, y + size, far], '#1d1f1e')
  for (const side of [-1, 1]) {
    const at = x + side * 0.065
    const [a, b] = side > 0 ? [far - 0.02, near + 0.02] : [near + 0.02, far - 0.02]
    quad(
      'shops',
      [
        [at, y + 0.02, a],
        [at, y + 0.02, b],
        [at, y + size - 0.02, b],
        [at, y + size - 0.02, a]
      ],
      '#ffffff',
      uvsOf(sign, true)
    )
  }
}

/**
 * Fills the window of a real shop, `area` is [left, right, bottom, top]. Returns false when its goods are the ones of
 * all shops. `GOODS_LOOKS` in `scripts/shop-styles.mjs` explains the fields.
 */
export function addDisplay({ pipe, face, panel }, random, { goods, awning }, area) {
  const look = plan.goods[goods]
  if (!look) return false
  const [left, right, low, high] = area
  const { step, shape, colors, sides, size = [1, 1], count = [1], rise, hanging } = look
  const places = gap => {
    const all = Math.max(1, Math.floor((right - left - 0.2) / gap))
    return Array.from({ length: all }, (_, i) => left + ((right - left) * (i + 0.5)) / all)
  }
  if (shape)
    for (const x of places(step))
      for (let i = random.pick(count) - 1; i >= 0; i--) {
        const tall = random.between(...size)
        pipe(
          'paint',
          shape.map(([y]) => [x, low + i * rise + y * tall, -0.05]),
          shape.map(([, radius]) => radius),
          random.pick(colors),
          sides
        )
      }
  if (hanging)
    for (const x of places(0.62)) {
      const outline = hanging.map(([a, b]) => [x + a, high - 0.85 + b])
      face('cloth', outline, -0.07, random.pick(colors))
    }
  // Posters on the inside of the glass
  if (!shape)
    for (const x of places(step)) {
      panel('paint', [x - 0.3, x + 0.3, low + 0.22, low + 1.25], -0.1, '#f7f4ec')
      panel('paint', [x - 0.26, x + 0.26, low + 0.5, low + 1.2], -0.095, awning)
    }
  return true
}

/** The shop windows of the Bijenkorf, from `LOOKS.bijenkorf` in city-landmarks.mjs: width of a bay, and the window. */
const STORE = { bay: 5.3, pier: 1.1, low: 0.35, high: 4.25 }
/** Back wall and floor of the windows, and the colours of the things in them. One look for each window. */
const STORE_LOOKS = [
  ['#e9d9c3', ['#26262a', '#b8926a', '#7c2f3a']],
  ['#c9d6d3', ['#e8c33a', '#1f4f5c', '#f2efe8']],
  ['#e7c7c4', ['#7a1f3d', '#f4ece2', '#c98a5a']],
  ['#d8d2e4', ['#3d3566', '#cfae5b', '#f3f1f6']]
]
const SKIN = '#efe9df'

/** A figure of a shop window in a coat or a dress, 1.8 m high. */
function addMannequin({ pipe }, x, y, coat, isDress) {
  const z = -0.2
  const turned = (material, profile, color, sides = 12) =>
    pipe(
      material,
      profile.map(([height]) => [x, y + height, z]),
      profile.map(([, radius]) => radius),
      color,
      sides
    )
  for (const side of [-0.07, 0.07])
    pipe(
      'paint',
      [0, 0.85].map(height => [x + side, y + height, z]),
      [0.04, 0.065],
      SKIN,
      7
    )
  const hem = isDress ? [0.45, 0.17] : [0.75, 0.15]
  turned('cloth', [hem, [1.05, 0.11], [1.2, 0.13], [1.42, 0.15], [1.48, 0.06], [1.481, 0.01]], coat)
  turned(
    'paint',
    [
      ...[
        [1.46, 0.04],
        [1.56, 0.045],
        [1.62, 0.085]
      ],
      ...[
        [1.72, 0.09],
        [1.8, 0.05],
        [1.81, 0.005]
      ]
    ],
    SKIN
  )
  for (const side of [-1, 1])
    pipe(
      'cloth',
      [
        [x + side * 0.14, y + 1.42, z],
        [x + side * 0.22, y + 1.12, z + 0.02],
        [x + side * 0.17, y + 0.86, z + 0.08]
      ],
      [0.05, 0.045, 0.035],
      coat,
      7
    )
}

/** A handbag with its handle. */
function addBag({ box, pipe }, x, y, size, color) {
  box('paint', [x - size, y, -0.26], [x + size, y + size * 1.3, -0.12], color)
  const top = y + size * 1.3
  pipe(
    'paint',
    [
      [-0.55, 0],
      [-0.45, 0.6],
      [0, 0.85],
      [0.45, 0.6],
      [0.55, 0]
    ].map(([a, b]) => [x + a * size, top + b * size, -0.19]),
    0.012,
    color,
    5
  )
  box('metal', [x - 0.025, y + size * 0.85, -0.12], [x + 0.025, y + size * 1.05, -0.112], '#d9b65c')
}

/** A bottle of perfume. */
function addBottle({ box }, x, y, tall, color) {
  box('gloss', [x - 0.06, y, -0.24], [x + 0.06, y + tall, -0.15], color)
  box('metal', [x - 0.022, y + tall, -0.215], [x + 0.022, y + tall + 0.06, -0.175], '#d9b65c')
}

/** A present with a ribbon. */
function addPresent({ box }, x, y, size, color, ribbon) {
  box('paint', [x - size, y, -0.34], [x + size, y + size * 1.4, -0.08], color)
  box('paint', [x - 0.025, y, -0.345], [x + 0.025, y + size * 1.4 + 0.008, -0.072], ribbon)
}

/** Fills one window: clothes, bags, perfume or presents, before a light back wall and behind real glass. */
function addStoreWindow(tools, random, [left, right, low, high], number) {
  const { box, panel } = tools
  const [back, colors] = STORE_LOOKS[number % STORE_LOOKS.length]
  const middle = (left + right) / 2
  const step = low + 0.18
  // It covers the dark glass and the bars of the model
  panel('paint', [left, right, low, high], -0.385, back)
  box('paint', [left, low, -0.385], [right, step, -0.03], '#f4efe6', 'fblr')
  /** Things next to each other on a shelf: their places from the left to the right. */
  const row = (count, half) =>
    Array.from(
      { length: count },
      (_, i) => middle + half * (count > 1 ? (2 * i) / (count - 1) - 1 : 0)
    )
  const shelf = (y, half) =>
    box('paint', [middle - half, y - 0.05, -0.38], [middle + half, y, -0.06], '#fbf8f1', 'f')
  const kind = number % 4
  if (kind === 0 || kind === 2) {
    row(3, 1.35).forEach((x, i) =>
      addMannequin(tools, x, step, colors[(i + number) % colors.length], (i + kind) % 2 === 0)
    )
    for (const x of row(2, 0.68)) addBag(tools, x, step, 0.15, random.pick(colors))
  } else if (kind === 1)
    for (const y of [step, 1.45, 2.4]) {
      if (y > step) shelf(y, 1.7)
      for (const x of row(4, 1.35))
        addBag(tools, x, y, random.between(0.17, 0.24), random.pick(colors))
    }
  else {
    for (const y of [1.3, 2.05]) {
      shelf(y, 1.6)
      for (const x of row(9, 1.4))
        addBottle(
          tools,
          x,
          y,
          random.between(0.14, 0.3),
          random.pick(['#f0c9a0', '#e7a9b4', '#b9d3dc', '#e6d27a'])
        )
    }
    for (const x of row(5, 1.45))
      addPresent(tools, x, step, random.between(0.16, 0.25), random.pick(colors), '#f7e3a1')
  }
  // The coloured disc of the season hangs above the things
  const [y, size] = [3.35, 0.42]
  for (const x of kind === 1 || kind === 3 ? row(3, 1.2) : row(2, 0.68))
    tools.face(
      'paint',
      Array.from({ length: 20 }, (_, i) => {
        const angle = (i / 20) * Math.PI * 2
        return [x + Math.cos(angle) * size, y + Math.sin(angle) * size]
      }),
      -0.3,
      colors[(number + 1) % colors.length]
    )
  panel('pane', [left, right, low, high], -0.02, '#ffffff')
}

/** One geometry for the signs on the large buildings and the windows of the Bijenkorf, for each material. */
export function buildWallSigns() {
  const mesher = createMesher()
  for (const [x, y, z, turn, width, sign] of plan.walls)
    addNameSign(mesher.standing(x, z, turn), sign, [0, y, 0], width, 0.35)
  const random = createRandom(1870)
  let number = 0
  for (const [x, z, turn, width] of plan.stores) {
    const tools = mesher.standing(x, z, turn)
    const count = Math.round(width / STORE.bay)
    const wide = width / count
    for (let i = 0; i < count; i++) {
      const area = [
        wide * i + STORE.pier / 2,
        wide * (i + 1) - STORE.pier / 2,
        STORE.low,
        STORE.high
      ]
      addStoreWindow(tools, random, area, number++)
    }
  }
  return mesher.build()
}
