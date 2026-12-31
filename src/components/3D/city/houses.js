import { addLantern, addSpot, windowLight } from './fixtures'
import {
  AWNING_OUT,
  BRICKS,
  DOOR_SIDE,
  GABLES,
  PLASTER,
  stepsOf,
  STOOP_HALF,
  stoopDepth
} from './looks'
import { SHOP_GLASS, SHOP_NAMES, signUvs } from './materials'
import { addDisplay, addNameSign, addSideSign } from './realShops'

const WHITE = '#cfc9bb'
const STONE = '#8d8a83'
const STEP = '#7f7d78'
const ROOFS = ['#b5532f', '#a5482a', '#4a4b50', '#5a4a44', '#8f4a31']
const DOORS = ['#123c30', '#5c1717', '#17294a', '#1c1c1e', '#3d5a45', '#73502a']
const GLASS = ['#1c2429', '#222b30', '#2b2a27', '#171c20']
const AWNINGS = ['#8c2f2b', '#2f5a48', '#c9a24a', '#30466b']

/** Outline [x, y] of the top of a facade, from the left to the right. `y` starts at the eaves. */
function gableOutline(type, half, rise) {
  const mirror = right => [...right.map(([x, y]) => [-x, y]), ...right.reverse()]
  if (type === 'step') {
    const right = []
    const steps = 5
    for (let i = 0; i < steps; i++) {
      const x = half - (i * (half - 0.45)) / (steps - 1)
      right.push([x, (i * rise) / steps], [x, ((i + 1) * rise) / steps])
    }
    return mirror(right)
  }
  if (type === 'neck') {
    const neck = half * 0.42
    const curve = [0, 0.25, 0.5, 0.75, 1].map(t => [
      neck + (half - neck) * (1 - t) ** 2.2,
      rise * (0.08 + 0.42 * t)
    ])
    return mirror([
      [half, 0],
      ...curve,
      [neck, rise * 0.88],
      [neck * 0.5, rise * 0.97],
      [0.02, rise * 1.03]
    ])
  }
  if (type === 'bell') {
    const right = [[half, 0]]
    for (let i = 0; i <= 10; i++) {
      const t = i / 10
      // The sides go in, then up, then close in a round top
      right.push([half * (0.44 + 0.56 * (1 - t) ** 2.6), rise * (0.06 + 0.74 * t)])
    }
    for (let i = 1; i <= 5; i++) {
      const angle = (i / 5) * (Math.PI / 2 - 0.05)
      right.push([half * 0.44 * Math.cos(angle), rise * (0.8 + 0.2 * Math.sin(angle))])
    }
    return mirror(right)
  }
  // spout: straight slopes with a small block on the top
  return mirror([
    [half, 0],
    [0.42, rise * 0.86],
    [0.42, rise]
  ])
}

/** Window with a white frame that lies in the wall. [x, y] is the middle of the bottom. */
export function addWindow(tools, random, x, y, width, height, { wall = 'brick', color, bars = 2 }) {
  const { box, panel, quad } = tools
  const [left, right, top] = [x - width / 2, x + width / 2, y + height]
  const deep = -0.16
  // Sides of the hole
  quad(
    wall,
    [
      [left, y, 0],
      [left, y, deep],
      [left, top, deep],
      [left, top, 0]
    ],
    color
  )
  quad(
    wall,
    [
      [right, y, deep],
      [right, y, 0],
      [right, top, 0],
      [right, top, deep]
    ],
    color
  )
  quad(
    wall,
    [
      [left, top, deep],
      [right, top, deep],
      [right, top, 0],
      [left, top, 0]
    ],
    color
  )
  const frame = 0.075
  const face = -0.08
  box('paint', [left, y, deep], [left + frame, top, face], WHITE, 'lfbt')
  box('paint', [right - frame, y, deep], [right, top, face], WHITE, 'rfbt')
  box('paint', [left + frame, top - frame, deep], [right - frame, top, face], WHITE, 'lrft')
  box('paint', [left + frame, y, deep], [right - frame, y + frame, face], WHITE, 'lrfb')
  // Sash bars
  const sash = y + height * 0.52
  box(
    'paint',
    [left + frame, sash - 0.03, deep],
    [right - frame, sash + 0.03, face - 0.02],
    WHITE,
    'lrf'
  )
  for (let i = 1; i < bars; i++) {
    const bar = left + (width * i) / bars
    box(
      'paint',
      [bar - 0.018, y + frame, deep],
      [bar + 0.018, top - frame, face - 0.04],
      WHITE,
      'ftb'
    )
  }
  // Curtains or a blind lie next to the glass, not in front of it: far away, two layers this close would flicker
  const pane = deep + 0.01
  const glass = random.pick(GLASS)
  let [from, to, high] = [left, right, top]
  if (random.chance(0.45)) {
    if (random.chance(0.6)) {
      const part = width * random.between(0.14, 0.26)
      from = left + frame + part
      to = right - frame - part
      panel('glass', [left, from, y, top], pane, '#a8a397')
      panel('glass', [to, right, y, top], pane, '#a8a397')
    } else {
      high = sash + random.between(-0.2, 0.3)
      panel('glass', [left, right, high, top], pane, '#b9b4a6')
    }
  }
  panel('glass', [from, to, y, high], pane, glass)
  // Sill and the flat arch above the window
  box('stone', [left - 0.08, y - 0.1, -0.1], [right + 0.08, y, 0.07], WHITE, 'fb')
  return [left, right, y, top]
}

/** Window on a wall without a hole. */
function addFlatWindow({ box, panel }, random, x, y, width, height) {
  const [left, right, top] = [x - width / 2, x + width / 2, y + height]
  panel('glass', [left, right, y, top], 0.02, random.pick(GLASS))
  box('paint', [left - 0.07, y - 0.06, 0], [left, top + 0.07, 0.06], WHITE, 'fb')
  box('paint', [right, y - 0.06, 0], [right + 0.07, top + 0.07, 0.06], WHITE, 'fb')
  box('paint', [left, top, 0], [right, top + 0.07, 0.06], WHITE, 'flr')
  box('stone', [left - 0.12, y - 0.1, 0], [right + 0.12, y, 0.1], WHITE, 'fb')
  box(
    'paint',
    [left, y + height * 0.52, 0.02],
    [right, y + height * 0.52 + 0.05, 0.05],
    WHITE,
    'flr'
  )
  box('paint', [x - 0.02, y, 0.02], [x + 0.02, top, 0.045], WHITE, 'fbt')
}

/** Wall that faces +z, with holes [left, right, bottom, top] in one row. */
export function addWall({ panel }, material, color, [x0, x1, y0, y1], holes) {
  let x = x0
  for (const [left, right, bottom, top] of [...holes].sort((a, b) => a[0] - b[0])) {
    panel(material, [x, left, y0, y1], 0, color)
    panel(material, [left, right, y0, bottom], 0, color)
    panel(material, [left, right, top, y1], 0, color)
    x = right
  }
  panel(material, [x, x1, y0, y1], 0, color)
}

function addDoor(tools, random, x, y, color, wallColor) {
  const { box, panel, quad } = tools
  const [width, height, deep] = [1.05, 2.95, -0.28]
  const [left, right] = [x - width / 2, x + width / 2]
  quad(
    'paint',
    [
      [left, y, 0],
      [left, y, deep],
      [left, y + height, deep],
      [left, y + height, 0]
    ],
    WHITE
  )
  quad(
    'paint',
    [
      [right, y, deep],
      [right, y, 0],
      [right, y + height, 0],
      [right, y + height, deep]
    ],
    WHITE
  )
  quad(
    'paint',
    [
      [left, y + height, deep],
      [right, y + height, deep],
      [right, y + height, 0],
      [left, y + height, 0]
    ],
    WHITE
  )
  panel('paint', [left, right, y, y + 2.2], deep, color)
  // Panels of the door, a window above it, a knob and a letter box
  for (const [low, high] of [
    [0.2, 0.9],
    [1.05, 2.05]
  ]) {
    for (const side of [-1, 1]) {
      const middle = x + side * 0.24
      box(
        'paint',
        [middle - 0.17, y + low, deep],
        [middle + 0.17, y + high, deep + 0.025],
        color,
        'f'
      )
    }
  }
  // Doorstep in the hole of the wall. It is never lower than the pavement
  const step = Math.max(y, 0.08)
  quad(
    'stone',
    [
      [left, step, 0],
      [right, step, 0],
      [right, step, deep],
      [left, step, deep]
    ],
    STEP
  )
  box('paint', [left, y + 2.2, deep], [right, y + 2.3, deep + 0.1], WHITE, 'lrf')
  panel('glass', [left, right, y + 2.3, y + height], deep + 0.01, '#39342a')
  box('metal', [x - 0.03, y + 0.98, deep], [x + 0.03, y + 1.04, deep + 0.09], '#c9a24a', 'f')
  box('stone', [left - 0.16, y, -0.02], [left, y + height + 0.16, 0.05], WHITE, 'fb')
  box('stone', [right, y, -0.02], [right + 0.16, y + height + 0.16, 0.05], WHITE, 'fb')
  box(
    'stone',
    [left - 0.26, y + height + 0.16, -0.02],
    [right + 0.26, y + height + 0.32, 0.14],
    WHITE,
    'f'
  )
  return [left, right, y, y + height]
}

/** Stairs to a door. Returns how far they come out of the wall. */
function addStoop({ box, pipe }, x, height) {
  const [steps, depth] = [stepsOf(height), stoopDepth(height)]
  for (let i = 0; i < steps; i++) {
    const out = 0.35 + (steps - i) * 0.24
    box(
      'stone',
      [x - STOOP_HALF, (i * height) / steps, 0],
      [x + STOOP_HALF, ((i + 1) * height) / steps, out],
      STEP,
      'fb'
    )
  }
  if (steps < 3) return depth
  const out = 0.3 + steps * 0.24
  for (const side of [-0.76, 0.76]) {
    pipe(
      'metal',
      [
        [x + side, height, 0.1],
        [x + side, height + 0.95, 0.1],
        [x + side, height + 0.95, 0.35],
        [x + side, 0.95, out]
      ],
      0.018,
      '#17191b',
      5
    )
    pipe(
      'metal',
      [
        [x + side, 0, out],
        [x + side, 0.98, out],
        [x + side, 0.99, out]
      ],
      [0.026, 0.026, 0],
      '#17191b',
      5
    )
  }
  return depth
}

/**
 * Canal house. It stands on the origin of `tools`, looks along +z and goes back to -depth.
 * `ground` is 'house', 'shop', or a function that draws its own ground floor with a height of 3.4 m.
 * `stairs` is the height of the door above the street, on the right side or on the left one.
 * `real` is a real business, see `realShops.js`: the shop has its colours, goods and signs.
 * `lamps` gets the lights of the lamps that the house has on its front, see `fixtures.js`.
 * Returns the space that its door needs, { x, half, out }: the middle, half of the width, and how far the stairs
 * come out of the wall.
 */
/** Pipe for the rain from the gutter to the street, with its clamps. It sits where two houses meet. */
function addDrain(pipe, x, top) {
  const line = (points, radius, color) => pipe('metal', points, radius, color, 7)
  line(
    [
      [x, top, 0.03],
      [x, top - 0.15, 0.075],
      [x, 0.25, 0.075],
      [x, 0.12, 0.14]
    ],
    0.04,
    '#5a605f'
  )
  for (let y = 1.1; y < top - 0.4; y += 2.1)
    line(
      [
        [x, y, 0.075],
        [x, y + 0.06, 0.075]
      ],
      0.053,
      '#33383a'
    )
}

export function addHouse(
  tools,
  random,
  {
    width,
    depth = 10,
    ground = 'house',
    sign,
    brand,
    floors,
    gable,
    color,
    corner = false,
    stairs = 0,
    isDoorRight = true,
    hasAwning = false,
    real,
    lamps = []
  }
) {
  const { box, panel, quad, face, pipe } = tools
  const half = width / 2
  const plaster = Boolean(brand) || PLASTER.includes(color) || (!color && random.chance(0.12))
  const wall = plaster ? 'stone' : 'brick'
  const tint = brand ?? color ?? random.pick(plaster ? PLASTER : BRICKS)
  const roof = random.pick(ROOFS)
  const type = gable ?? random.pick(GABLES)
  const count = floors ?? random.pick([2, 3, 3, 3])
  // The shop of a stop has room for a larger sign
  const groundHeight = brand
    ? 4.35
    : real
    ? 4.05
    : 3.4 + (typeof ground === 'function' ? 0 : random.between(-0.1, 0.5))
  const columns = width > 6.4 ? 4 : width > 4.6 ? 3 : 2
  const holes = []
  let entrance = null
  let shopWindow = null

  // Ground floor
  if (typeof ground === 'function') ground(tools, { half, height: groundHeight, tint })
  else if (ground === 'shop') {
    const door = half - 0.95
    const paint = brand ? '#f4f1e8' : real?.paint ?? random.pick(DOORS)
    const window = [-half + 0.35, door - 0.7, 0.55, 2.7]
    addWall(
      tools,
      'paint',
      paint,
      [-half, half, 0, groundHeight],
      [window, [door - 0.52, door + 0.52, 0, 2.95]]
    )
    addDoor(tools, random, door, 0, paint, tint)
    entrance = { x: door, half: 0.7, out: 0 }
    const [left, right, low, high] = window
    shopWindow = window
    // Shop window with goods on shelves in warm light
    panel('glass', [left, right, low, high], -0.14, SHOP_GLASS)
    const middle = (left + right) / 2
    for (const bar of [left, middle, right]) {
      box('paint', [bar - 0.04, low, -0.14], [bar + 0.04, high, 0.02], WHITE, 'fbt')
    }
    box('paint', [left, high - 0.06, -0.14], [right, high + 0.02, 0.02], WHITE, 'lrf')
    box('stone', [left - 0.1, low - 0.1, -0.14], [right + 0.1, low, 0.08], '#cfc9bb', 'f')
    const hasGoods = real && addDisplay(tools, random, real, window)
    for (let x = left + 0.2; !hasGoods && x < right - 0.2; x += random.between(0.17, 0.34)) {
      const goods = random.pick(['#a8712a', '#8f3a32', '#cdb98c', '#476b50', '#4a6680', '#b98a78'])
      const [size, wide] = [random.between(0.1, 0.32), random.between(0.045, 0.062)]
      if (random.chance(0.4)) {
        box('paint', [x - wide * 1.4, low, -0.135], [x + wide * 1.4, low + size, -0.03], goods, 'b')
        continue
      }
      // Pots and bottles
      const neck = random.between(0.3, 0.85)
      const heights = [0, 0.05, 0.55, 0.75, 1, 1.001]
      pipe(
        'paint',
        heights.map(part => [x, low + part * size, -0.075]),
        [0.8, 1, 1, neck, neck, 0.01].map(part => part * wide),
        goods,
        8
      )
    }
    if (!real) {
      const text = sign ?? random.pick(SHOP_NAMES)
      const wide = brand ? half - 0.25 : Math.min(half - 0.15, 2.4)
      const tall = brand ? 0.5 : 0.28
      const y = groundHeight - (brand ? 0.62 : 0.32)
      box(
        'paint',
        [-wide - 0.05, y - tall - 0.04, 0],
        [wide + 0.05, y + tall + 0.04, 0.1],
        '#20241f',
        'f'
      )
      quad(
        'sign',
        [
          [-wide, y - tall, 0.105],
          [wide, y - tall, 0.105],
          [wide, y + tall, 0.105],
          [-wide, y + tall, 0.105]
        ],
        '#ffffff',
        signUvs(text)
      )
      if (sign) {
        // Sign across the pavement, for people who come along the street
        const arm = -half + 0.12
        const [low, high] = [groundHeight + 0.15, groundHeight + 0.75]
        pipe(
          'metal',
          [
            [arm, high + 0.12, 0],
            [arm, high + 0.12, 2.35]
          ],
          0.025,
          '#17191b'
        )
        box('paint', [arm - 0.05, low, 0.2], [arm + 0.05, high, 2.3], '#20241f')
        for (const side of [-1, 1]) {
          const x = arm + side * 0.055
          const [near, far] = side > 0 ? [2.28, 0.22] : [0.22, 2.28]
          quad(
            'sign',
            [
              [x, low + 0.02, near],
              [x, low + 0.02, far],
              [x, high - 0.02, far],
              [x, high - 0.02, near]
            ],
            '#ffffff',
            signUvs(text)
          )
        }
      }
    }
    if (hasAwning) {
      const awning = brand ?? real?.awning ?? random.pick(AWNINGS)
      const stripes = 10
      for (let i = 0; i < stripes; i++) {
        const [a, b] = [i, i + 1].map(k => left + ((right - left) * k) / stripes)
        const paint = i % 2 && !real?.isBrand ? '#e9e2d0' : awning
        quad(
          'cloth',
          [
            [a, 2.35, AWNING_OUT],
            [b, 2.35, AWNING_OUT],
            [b, 2.85, 0.03],
            [a, 2.85, 0.03]
          ],
          paint
        )
        quad(
          'cloth',
          [
            [a, 2.17, AWNING_OUT],
            [b, 2.17, AWNING_OUT],
            [b, 2.35, AWNING_OUT],
            [a, 2.35, AWNING_OUT]
          ],
          paint
        )
      }
    }
  } else {
    const rise = stairs
    const side = isDoorRight ? 1 : -1
    const door = side * (half - DOOR_SIDE)
    const row = [addDoor(tools, random, door, rise, random.pick(DOORS), tint)]
    row[0][3] = Math.min(row[0][3], groundHeight + rise - 0.02)
    const room = width - 1.9
    const windows = room > 3.2 ? 2 : 1
    for (let i = 0; i < windows; i++) {
      const x = -side * (half - 0.35 - (room / windows) * (i + 0.5))
      row.push(
        addWindow(tools, random, x, rise + 0.75, Math.min(1.25, room / windows - 0.3), 1.95, {
          wall,
          color: tint
        })
      )
    }
    addWall(tools, wall, tint, [-half, half, 0, groundHeight + rise], row)
    // The stone base stops at the frame of the door
    const [left, right] = row[0]
    box('stone', [-half, 0, 0], [left - 0.16, 0.42, 0.04], STONE, 'fb')
    box('stone', [right + 0.16, 0, 0], [half, 0.42, 0.04], STONE, 'fb')
    entrance = { x: door, half: STOOP_HALF, out: rise ? addStoop(tools, door, rise) : 0 }
    holes.base = groundHeight + rise
  }
  let y = holes.base ?? groundHeight
  if (real) {
    addNameSign(tools, real.sign, [0, y - 0.55, 0.12], Math.min(width - 0.3, 5.6))
    addSideSign(tools, real.sign, -half + 0.12, y + 0.15)
  }

  // Upper floors, each one lower than the one below it
  for (let i = 0; i < count; i++) {
    const height = 3.15 - i * 0.28
    const tall = height - 1.15
    const row = []
    for (let c = 0; c < columns; c++) {
      const x = -half + (width * (c + 0.5)) / columns
      row.push(
        addWindow(tools, random, x, y + 0.65, Math.min(1.15, width / columns - 0.42), tall, {
          wall,
          color: tint
        })
      )
    }
    addWall(tools, wall, tint, [-half, half, y, y + height], row)
    if (random.chance(0.3)) box('stone', [-half, y - 0.06, 0], [half, y + 0.06, 0.05], WHITE, 'f')
    y += height
  }

  // Top
  const flat = type === 'cornice'
  const rise = Math.min(width * 0.62, 4) * (type === 'step' ? 1.05 : 1.12)
  const slope = flat ? 1.9 : rise * 0.86
  if (flat) {
    box('stone', [-half - 0.02, y, -0.3], [half + 0.02, y + 0.42, 0.06], WHITE, 'fb')
    box('stone', [-half - 0.05, y + 0.42, -0.3], [half + 0.05, y + 0.62, 0.42], WHITE, 'f')
    for (let x = -half + 0.3; x < half; x += 0.62) {
      box('stone', [x - 0.07, y + 0.16, 0.06], [x + 0.07, y + 0.42, 0.32], WHITE, 'ft')
    }
  } else {
    const outline = gableOutline(type, half, rise).map(([x, height]) => [x, y + height])
    addDrain(pipe, half - 0.07, y)
    face(wall, outline, 0, tint)
    face(wall, outline, -0.32, tint, true)
    // White stone along the edge
    for (let i = 0; i < outline.length - 1; i++) {
      const [a, b] = [outline[i], outline[i + 1]]
      const length = Math.hypot(b[0] - a[0], b[1] - a[1])
      if (length < 0.01) continue
      const inward = [((b[1] - a[1]) / length) * 0.16, (-(b[0] - a[0]) / length) * 0.16]
      quad(
        'stone',
        [
          [...a, 0.06],
          [a[0] + inward[0], a[1] + inward[1], 0.06],
          [b[0] + inward[0], b[1] + inward[1], 0.06],
          [...b, 0.06]
        ],
        WHITE
      )
      quad(
        'stone',
        [
          [...a, -0.36],
          [...a, 0.06],
          [...b, 0.06],
          [...b, -0.36]
        ],
        WHITE
      )
    }
    // Attic door, with the beam that lifts furniture
    const attic = Math.min(1, half * 0.5)
    box(
      'paint',
      [-attic / 2 - 0.07, y + 0.45, 0],
      [attic / 2 + 0.07, y + 0.45 + 1.45, 0.05],
      WHITE,
      'f'
    )
    panel('glass', [-attic / 2, attic / 2, y + 0.52, y + 1.83], 0.055, random.pick(GLASS))
    box('paint', [-0.025, y + 0.52, 0.05], [0.025, y + 1.83, 0.075], WHITE, 'fbt')
    box('paint', [-attic / 2, y + 1.15, 0.05], [attic / 2, y + 1.2, 0.075], WHITE, 'flr')
    if (type === 'neck') {
      // Carved stone at both sides of the neck
      for (const side of [-1, 1])
        box(
          'stone',
          [side * half * 0.5 - 0.12, y + rise * 0.3, 0],
          [side * half * 0.5 + 0.12, y + rise * 0.62, 0.1],
          WHITE,
          'f'
        )
    }
  }
  const beam = flat ? y + 0.2 : y + rise * (type === 'step' ? 0.74 : 0.66)
  if (!flat || random.chance(0.5)) {
    box('paint', [-0.08, beam, -0.1], [0.08, beam + 0.2, 0.95], '#2a221b', 'f')
    pipe(
      'metal',
      [
        [0, beam, 0.82],
        [0, beam - 0.28, 0.82]
      ],
      0.02,
      '#17191b',
      5
    )
  }

  // Roof, side walls and back wall
  const [front, back] = [flat ? -0.3 : -0.3, -depth]
  const eaves = flat ? y + 0.4 : y
  for (const side of [-1, 1]) {
    const low = [side * half, eaves]
    const corners =
      side > 0
        ? [
            [...low, front],
            [...low, back],
            [0, eaves + slope, back],
            [0, eaves + slope, front]
          ]
        : [
            [...low, back],
            [...low, front],
            [0, eaves + slope, front],
            [0, eaves + slope, back]
          ]
    quad('roof', corners, roof)
    const wallSide =
      side > 0
        ? [
            [half, 0, 0],
            [half, 0, back],
            [half, eaves, back],
            [half, eaves, 0]
          ]
        : [
            [-half, 0, back],
            [-half, 0, 0],
            [-half, eaves, 0],
            [-half, eaves, back]
          ]
    quad(wall, wallSide, tint)
  }
  face(
    wall,
    [
      [-half, eaves],
      [half, eaves],
      [0, eaves + slope]
    ],
    back,
    tint,
    true
  )
  if (flat)
    face(
      'roof',
      [
        [-half, eaves],
        [half, eaves],
        [0, eaves + slope]
      ],
      front,
      roof
    )
  quad(
    wall,
    [
      [half, 0, back],
      [-half, 0, back],
      [-half, eaves, back],
      [half, eaves, back]
    ],
    tint
  )
  // Back windows are flat, only the gardens see them
  for (let level = 1; level < eaves - 2; level += 3) {
    for (const x of [-half / 2, half / 2]) {
      quad(
        'glass',
        [
          [x + 0.5, level, back - 0.02],
          [x - 0.5, level, back - 0.02],
          [x - 0.5, level + 1.6, back - 0.02],
          [x + 0.5, level + 1.6, back - 0.02]
        ],
        '#20282d'
      )
    }
  }
  // The side walls of corner houses have windows
  if (corner) {
    for (const side of [-1, 1]) {
      const wallTools = tools.at(side * half, 0, -depth / 2, (side * Math.PI) / 2)
      for (let level = 1.1; level < eaves - 2.2; level += 3) {
        for (const x of [-depth / 3.2, 0, depth / 3.2])
          addFlatWindow(wallTools, random, x, level, 1.05, 1.8)
      }
      wallTools.box('stone', [-depth / 2, 0, 0], [depth / 2, 0.42, 0.04], STONE, 'fb')
    }
  }
  // Lamps. They come late, so the dice before them give the same house as without them
  if (shopWindow) {
    const [left, right] = shopWindow
    lamps.push(windowLight((left + right) / 2, right - left))
    const top = (holes.base ?? groundHeight) - 0.06
    const spots = width > 5.2 ? 3 : 2
    // The signs across the pavement have an arm at the left side, so the lamps stay in the middle
    for (let i = 0; i < spots; i++)
      lamps.push(addSpot(tools, ((i + 0.5) / spots - 0.5) * Math.min(width - 0.6, 4.6), top))
    if (random.chance(0.4)) lamps.push(addLantern(tools, half - 0.22, 2.15))
  } else if (entrance && random.chance(0.6)) {
    const side = Math.sign(entrance.x) || 1
    lamps.push(addLantern(tools, entrance.x - side * 0.86, stairs + 2.05))
  }
  // Chimney
  const chimney = random.between(-0.5, 0.5) * half
  const deep = random.between(-0.75, -0.3) * depth
  box(
    'brick',
    [chimney - 0.35, eaves, deep - 0.3],
    [chimney + 0.35, eaves + slope + 0.9, deep + 0.3],
    '#6a4335',
    'b'
  )
  for (const x of [-0.16, 0.16])
    box(
      'roof',
      [chimney + x - 0.1, eaves + slope + 0.9, deep - 0.1],
      [chimney + x + 0.1, eaves + slope + 1.25, deep + 0.1],
      '#a5482a',
      'b'
    )
  return entrance
}
