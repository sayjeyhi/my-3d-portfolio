import { createLine } from '../src/components/3D/city/lines.js'
import { createRandom } from '../src/components/3D/city/random.js'
import {
  AWNING_OUT,
  BRICKS,
  DOOR_SIDE,
  GABLES,
  packLook,
  PLASTER,
  STAIRS,
  STOOP_HALF,
  stoopDepth
} from '../src/components/3D/city/looks.js'
import {
  ALLEY,
  ASPHALT,
  CELL,
  KIND,
  KIND_BITS,
  RAIL,
  TRACK,
  WALL
} from '../src/components/3D/ride/grid.js'
import { HOME_BOX, planBlocks } from './city-blocks.mjs'
import { BORDER_BAND, findBorder } from './city-border.mjs'
import { findRounds } from './city-cars.mjs'
import { createGrid } from './city-grid.mjs'

/** Width of the streets in metres. The first kinds are under the later ones. */
const WIDTHS = {
  footway: 2.2,
  path: 2,
  service: 4,
  pedestrian: 6,
  living_street: 5,
  residential: 5,
  unclassified: 6,
  busway: 6,
  tertiary_link: 5,
  tertiary: 7,
  secondary: 8,
  primary: 9,
  cycleway: 2.4
}
const ASPHALT_KINDS = ['busway', 'tertiary_link', 'tertiary', 'secondary', 'primary', 'cycleway']
/** People ride bikes here. Shopping streets and footways are for people who walk. */
const BIKE_KINDS = [
  ...['living_street', 'residential', 'unclassified', 'tertiary_link', 'tertiary', 'secondary'],
  'cycleway'
]

/** Length of a board between two posts of a fence, in metres. */
const BOARD = 1.2

/** Places on the plan: metres to the right and down on the map with the station at the top. */
const STOPS = {
  projects: ['Damrak', -8, 48],
  talks: ['Nieuwendijk', -90, 144],
  books: ['Warmoesstraat', 114, 0],
  contact: ['Singel', -325, 150]
}
const TULIPS = [
  [-323, -11],
  [-277, 105],
  [-235, 224],
  [-53, 329],
  [-75, 26],
  [0, -40],
  [26, 144],
  [86, 144],
  [138, 79],
  [227, -37],
  [42, -304]
]
/** Large buildings with their own look: a place inside of each, and its name on the map. */
const LANDMARKS = [
  ['Central Station', 76, -400],
  ['Royal Palace', -128, 390],
  ['Beurs van Berlage', 24, 40],
  ['Oude Kerk', 174, 46],
  ['Nieuwe Kerk', -178, 296]
]
/** Large buildings around the Dam that keep their real place: a place inside of each, and the number of its colour. */
const LARGE = [
  [-15, 280, 9],
  [20, 300, 9],
  [50, 325, 3],
  [5, 395, 2],
  [-55, 403, 2]
]
/** The name on the map for a place without a building. */
const SQUARES = [['Dam', -55, 335]]
/** Ways of the boats: [kind, from, to]. */
const BOAT_WAYS = [
  ['tour', [-323, -245], [-323, 300]],
  ['sloop', [232, -150], [196, 300]],
  ['tour', [72, -185], [66, -70]]
]
const FLOCKS = [
  // The Dam is full of pigeons
  ...[-94, -82, -70, -58, -46, -34].flatMap((a, i) =>
    [318, 331, 344].map((b, k) => [a + 4 * (k % 2), b + 5 * (i % 2)])
  ),
  [50, -290],
  [15, -300],
  [26, 140],
  [138, 85],
  [-200, 330],
  [-310, 60],
  [-310, -90],
  [100, -210],
  [215, 120],
  [0, 250],
  [-90, -10]
]

/** How far a bridge goes up in its middle, in metres, and the length of its slope. */
const RISE = 1.05
const SLOPE = 7.5
/** The fronts stand this far before the wall, so doors and windows have depth. */
const OUT = 0.3
/** Half of the place that a tram needs, and the least metres between somebody who walks and a wall. */
const TRAM_HALF = 1.6
const BODY = 1
/** Where the visitor gets on the bike, and the free space in front of the house. */
const START = [2.7, 4.2]
const HOME = [-3, 6, 0, 13]
/** Somebody to talk with, next to the parked bike. */
const IN_FRONT_OF_HOUSE = [0.2, 5.9]
/** Half of the size of the things on the street: to the sides, and to the front. */
const SIZES = {
  trees: [0.3, 0.3],
  lamps: [0.2, 0.2],
  bikes: [0.3, 0.9],
  cars: [0.95, 2.2],
  benches: [0.9, 0.35],
  planters: [0.5, 0.35],
  plants: [0.4, 0.4],
  tables: [0.7, 1],
  carts: [1.6, 0.8],
  barrels: [0.35, 0.35],
  frames: [0.35, 0.35],
  meters: [0.2, 0.2],
  signs: [0.2, 0.2],
  bins: [0.3, 0.3],
  boxes: [0.5, 0.25],
  masts: [0.15, 0.15]
}
/** Metres between two supports of the wires over the trams, and the longest way from a track to a wall that holds one. */
const [SUPPORT_STEP, SUPPORT_REACH] = [24, 17]
/** Metres from the middle of the smallest lane for a bike to its walls. */
const LANE = 1.25
/** Cars stand along these streets. */
const PARKING_KINDS = ['living_street', 'residential', 'unclassified', 'tertiary', 'secondary']
/** A place this far from all walls and canals is on an open square, in metres. */
const SQUARE_SPACE = 7
/** The square before the station is open, without houses: [from, to] on both axes of the frame. */
const STATION_SQUARE = [
  [
    [53, 183],
    [-388, -343]
  ],
  [
    [53, 158],
    [-343, -297]
  ]
]
/** No trees here, so the palace, the Nieuwe Kerk and the station are in view. */
const VIEWS = [
  [
    [-90, 22],
    [262, 378]
  ],
  ...STATION_SQUARE
]
/** The whole Dam has no trees, as the real one. `put` takes them away, so all other things stay at their places. */
const DAM = [
  [
    [-100, 90],
    [262, 378]
  ]
]
const CAFES = ['cafe', 'restaurant', 'pub', 'bar', 'fast_food', 'ice_cream']

const round = (value, digits = 2) => Number(value.toFixed(digits))
const smoothstep = t => t * t * (3 - 2 * t)
const wrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle))

/**
 * Finds out where everything of the city is: where a bike can go, the fronts of the houses, the things on the
 * streets, the ways of the people, the trams and the boats.
 */
export function planCity({ frame, fromPlan, footprints, ways, water, bridges, trees, shops }) {
  const grid = createGrid(frame)
  const { indexAt, placeOf, fill, stroke, distances } = grid
  const count = grid.width * grid.height
  const cells = new Uint8Array(count)
  const ground = new Uint8Array(count)
  const isCanal = new Uint8Array(count)
  const isBridge = new Uint8Array(count)
  const kindAt = (x, z) => cells[indexAt(x, z)] ?? KIND.building
  const { isInside } = frame
  const isIn = (areas, x, z) => {
    const place = frame.toFrame(x, z)
    return areas.some(ranges => ranges.every(([from, to], i) => place[i] > from && place[i] < to))
  }
  const streets = ways.filter(way => way.kind in WIDTHS)
  const tracks = spreadTracks(ways.filter(way => way.kind === 'tram'))

  // --- Water, bridges and buildings
  for (const rings of water)
    fill(rings, i => {
      isCanal[i] = 1
      cells[i] = KIND.water
    })
  const addBridge = i => {
    isBridge[i] = 1
    if (isCanal[i]) cells[i] = KIND.free
  }
  for (const rings of bridges) fill(rings, addBridge)
  // Some bridges have no outline in the data, only the line in the middle
  const decks = []
  for (const way of ways)
    if (way.bridge && !way.area) {
      const half = (WIDTHS[way.kind] ?? 3) / 2 + 1
      stroke(way.points, half, addBridge)
      decks.push([outlineOf(way.points, half)])
    }
  // Some canals have a gap under a bridge: there is water when both sides of a line through the place have it
  const wasCanal = isCanal.slice()
  const reachesWater = (i, step) => {
    for (let k = 1; k < 9 / CELL; k++) {
      if (wasCanal[i + step * k]) return true
      if (!isBridge[i + step * k]) return false
    }
    return false
  }
  const across = [1, grid.width, grid.width + 1, grid.width - 1]
  for (let i = 0; i < count; i++)
    if (isBridge[i] && !isCanal[i])
      if (across.some(step => reachesWater(i, step) && reachesWater(i, -step))) isCanal[i] = 1
  // A bridge and the water next to it can have a gap of one or two cells
  for (let i = 0; i < count; i++)
    if (!isCanal[i])
      if (
        across.some(step => [1, -1].every(way => [1, 2].some(k => isCanal[i + step * k * way])))
      ) {
        isCanal[i] = 1
        isBridge[i] = 1
      }
  const buildingAt = (name, a, b) => {
    const [x, z] = fromPlan(a, b)
    const own = new Set()
    stroke([x, z, x + 0.01, z], 8, i => own.add(i))
    const building = footprints.findIndex(outlines => {
      let isIn = false
      for (const rings of outlines) fill(rings, i => (isIn ||= own.has(i)))
      return isIn
    })
    if (building < 0) throw new Error(`No building for ${name}`)
    return { name, x: round(x, 1), z: round(z, 1), building }
  }
  const landmarks = LANDMARKS.map(place => buildingAt(...place))
  const large = LARGE.map(([a, b, color]) => ({ ...buildingAt(`${a}, ${b}`, a, b), color }))
  /** Buildings that keep their measured shape: the famous ones, and the large parts of the station. */
  const isKept = new Set([...landmarks, ...large].map(({ building }) => building))
  // The last one is the National Monument
  isKept.add(footprints.length - 1)
  footprints.forEach((outlines, i) => {
    const points = outlines.flat(2)
    const places = Array.from({ length: points.length / 2 }, (_, k) =>
      frame.toFrame(...points.slice(k * 2, k * 2 + 2))
    )
    const sizeOf = k => Math.max(...places.map(p => p[k])) - Math.min(...places.map(p => p[k]))
    if (places.every(([, b]) => b < 66 - frame.half[1]) && Math.max(sizeOf(0), sizeOf(1)) > 30)
      isKept.add(i)
  })
  const solid = new Uint8Array(count)
  const kept = new Uint8Array(count)
  footprints.forEach((outlines, number) => {
    for (const rings of outlines)
      fill(rings, i => {
        if (isKept.has(number)) kept[i] = 1
        if (kept[i] || !isIn(STATION_SQUARE, ...placeOf(i))) solid[i] = 1
      })
  })
  const blocks = planBlocks({
    ...{ grid, frame, measured: solid, kept, isBridge, start: START, random: createRandom(8) },
    ways: ways.filter(({ kind }) => kind in WIDTHS || kind === 'tram'),
    tracks,
    isWater: isCanal
  })
  const addWall = i => (cells[i] = KIND.building)
  for (let i = 0; i < count; i++) if (kept[i]) addWall(i)
  fill(
    blocks.rings.map(ring => ring.flat()),
    addWall
  )
  /** The floor of a house: the four corners, `space` metres larger. */
  const floorOf = ({ x, z, nx, nz, width, depth }, space = 0) =>
    [
      [-width / 2 - space, 0],
      [width / 2 + space, 0],
      [width / 2 + space, -depth],
      [-width / 2 - space, -depth]
    ].flatMap(([side, out]) => [x + nz * side + nx * out, z - nx * side + nz * out])
  for (const house of blocks.houses) fill([floorOf(house)], addWall)
  fill([floorOf({ x: 0, z: 0, nx: 0, nz: 1, width: 2 * HOME_BOX[0], depth: HOME_BOX[1] })], addWall)
  for (const way of streets)
    if (!way.area && ASPHALT_KINDS.includes(way.kind))
      stroke(way.points, WIDTHS[way.kind] / 2, i => (ground[i] |= ASPHALT))

  const toShore = distances(i => !isCanal[i], SLOPE)
  const toBridge = distances(i => isBridge[i] && isCanal[i], 2)
  const heights = new Uint8Array(count).map((_, i) =>
    isCanal[i] && toBridge[i] < 2 ? Math.round(255 * smoothstep(toShore[i] / SLOPE)) : 0
  )

  // --- The network of streets. Each straight piece of a street is one part.
  const nodes = []
  const nodeIds = new Map()
  const nodeAt = (x, z) => {
    const key = `${x},${z}`
    if (!nodeIds.has(key)) nodeIds.set(key, nodes.push([x, z]) - 1)
    return nodeIds.get(key)
  }
  const names = []
  const nameId = name => {
    if (!name) return -1
    if (!names.includes(name)) names.push(name)
    return names.indexOf(name)
  }
  let parts = []
  const seen = new Set()
  for (const { kind, name, area, points } of streets) {
    if (area) continue
    for (let i = 0; i + 3 < points.length; i += 2) {
      const [ax, az, bx, bz] = points.slice(i, i + 4)
      const length = Math.hypot(bx - ax, bz - az)
      const [from, to] = [nodeAt(ax, az), nodeAt(bx, bz)]
      const key = [from, to].sort().join()
      if (length < 0.05 || seen.has(key)) continue
      seen.add(key)
      const steps = Math.ceil(length / 0.5)
      const [nx, nz] = [(bz - az) / length, (ax - bx) / length]
      const free = [12, 12]
      let isOpen = true
      for (let k = 0; k <= steps && isOpen; k++) {
        const [x, z] = [ax + ((bx - ax) * k) / steps, az + ((bz - az) * k) / steps]
        isOpen = kindAt(x, z) === KIND.free && isInside(x, z, -frame.margin + 4)
        for (const [n, side] of [1, -1].entries())
          for (let out = 0.5; out < free[n]; out += 0.25)
            if (kindAt(x + nx * out * side, z + nz * out * side) !== KIND.free) free[n] = out - 0.25
      }
      if (isOpen) parts.push({ from, to, length, kind, name, free })
    }
  }
  /** Keeps only what somebody can reach from the house. */
  const connected = (list, start) => {
    const around = new Map()
    for (const part of list)
      for (const node of [part.from, part.to]) around.set(node, [...(around.get(node) ?? []), part])
    const reached = new Set([start])
    const next = [start]
    while (next.length)
      for (const { from, to } of around.get(next.pop()) ?? [])
        for (const node of [from, to])
          if (!reached.has(node)) {
            reached.add(node)
            next.push(node)
          }
    return list.filter(part => reached.has(part.from))
  }
  const closestNode = (list, x, z) =>
    list
      .flatMap(part => [part.from, part.to])
      .reduce((a, b) =>
        Math.hypot(nodes[b][0] - x, nodes[b][1] - z) < Math.hypot(nodes[a][0] - x, nodes[a][1] - z)
          ? b
          : a
      )
  parts = connected(parts, closestNode(parts, ...START))

  const isLine = new Uint8Array(count)
  for (const { from, to } of parts)
    stroke([...nodes[from], ...nodes[to]], 0.36, i => (isLine[i] = 1))
  /** Metres to the middle of the closest street. */
  const toLine = distances(i => isLine[i], 4)

  /** The closest named street: { name, distance, x, z }, or null further than `reach` metres. */
  const streetAt = (x, z, reach) => {
    let [best, found] = [reach, null]
    for (const { from, to, name } of parts) {
      if (!name) continue
      const [[ax, az], [bx, bz]] = [nodes[from], nodes[to]]
      const [dx, dz] = [bx - ax, bz - az]
      const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)))
      const [px, pz] = [ax + dx * t, az + dz * t]
      const distance = Math.hypot(x - px, z - pz)
      if (distance < best) [best, found] = [distance, { name, distance, x: px, z: pz }]
    }
    return found
  }

  // --- Trams: the longest ways over the tracks, in the direction of the traffic
  const lines = findLines(tracks, isInside)
  for (const line of lines)
    for (let i = 0; i + 3 < line.length; i += 2) {
      const [ax, az, bx, bz] = line.slice(i, i + 4)
      const length = Math.hypot(bx - ax, bz - az)
      const [nx, nz] = [((bz - az) / length) * 0.72, ((ax - bx) / length) * 0.72]
      for (const side of [-1, 1])
        stroke(
          [ax + nx * side, az + nz * side, bx + nx * side, bz + nz * side],
          0.3,
          cell => (ground[cell] |= RAIL)
        )
    }
  for (const line of lines) stroke(line, TRAM_HALF, i => (ground[i] |= TRACK))
  const toHouse = distances(i => cells[i] === KIND.building, 2)
  for (let i = 0; i < count; i++) if (toHouse[i] && toHouse[i] < BODY) ground[i] |= WALL
  const isTrack = new Uint8Array(count)
  for (const { points } of tracks) stroke(points, 0.36, i => (isTrack[i] = 1))
  const toTrack = distances(i => isTrack[i], 4)

  // --- Rounds of the moving cars. The walls and the canals are not on their way.
  const isWall = i => [KIND.building, KIND.water].includes(cells[i])
  const toWall = distances(isWall, SQUARE_SPACE)
  const found = findRounds({
    ...{ parts, nodes, fromPlan, isInside },
    toWall: (x, z) => toWall[indexAt(x, z)] ?? 0
  })
  const rounds = found.map(({ points }) => points)
  const isRound = new Uint8Array(count)
  for (const round of rounds) stroke([...round, ...round.slice(0, 2)], 1.5, i => (isRound[i] = 1))
  const pairs = new Set(
    found.flatMap(({ corners }) =>
      corners.map((node, i) => [node, corners[(i + 1) % corners.length]].sort().join())
    )
  )
  for (const part of parts) {
    part.hasCars = pairs.has([part.from, part.to].sort().join())
    // Nobody walks along the rails. In a street with cars, people walk along the houses.
    const [[ax, az], [bx, bz]] = [nodes[part.from], nodes[part.to]]
    const isOnTrack = [0.2, 0.5, 0.8].every(
      t => toTrack[indexAt(ax + (bx - ax) * t, az + (bz - az) * t)] < 2.4
    )
    part.isRoad = isOnTrack && !part.hasCars
  }

  // --- Fronts of the houses
  /** True when a person at the wall can walk to the street: the front is not in a garden. */
  const seesStreet = (x, z) => {
    const street = streetAt(x, z, 14)
    if (!street) return false
    const steps = Math.ceil(street.distance)
    for (let i = 1; i < steps; i++) {
      const [px, pz] = [x + ((street.x - x) * i) / steps, z + ((street.z - z) * i) / steps]
      if (kindAt(px, pz) === KIND.building) return false
    }
    return true
  }
  /** True when there is a wall close to the other side of the street. */
  const isNarrow = (x, z, nx, nz, wide) =>
    [-0.35, 0, 0.35].some(t =>
      Array.from({ length: 16 }, (_, k) => 2 + k * 0.5).some(
        out => kindAt(x + nz * wide * t + nx * out, z - nx * wide * t + nz * out) === KIND.building
      )
    )
  const bays = blocks.houses
  // One generator for all houses: generators with seeds close to each other give the same first numbers
  const luck = createRandom(3)
  for (const bay of bays) {
    const { x, z, nx, nz, width } = bay
    // Bricks are more common than plaster
    const color = luck.chance(0.12)
      ? BRICKS.length + Math.floor(luck.next() * PLASTER.length)
      : Math.floor(luck.next() * BRICKS.length)
    Object.assign(bay, {
      color,
      floors: width < 4.2 ? 2 : luck.pick([2, 3, 3, 3, 4]),
      gable: Math.floor(luck.next() * GABLES.length),
      isNarrow: isNarrow(x, z, nx, nz, width),
      canWalk: !bay.isAtWater && isInside(x, z, -BORDER_BAND - 5) && seesStreet(x + nx, z + nz),
      shop: null
    })
  }
  // Real shops go to the closest free front
  for (const [x, z, kind] of shops) {
    let [best, found] = [18, null]
    for (const bay of bays) {
      if (!bay.canWalk) continue
      const distance = Math.hypot(bay.x - x, bay.z - z)
      if (distance < best && !bay.shop) [best, found] = [distance, bay]
    }
    if (found) found.shop = kind
  }
  const stops = Object.entries(STOPS).map(([name, [street, a, b]]) => {
    const [x, z] = fromPlan(a, b)
    const far = bay => Math.hypot(bay.x - x, bay.z - z)
    const bay = bays
      .filter(bay => bay.canWalk && bay.width > 5.6)
      .filter(
        ({ x, z, nx, nz }) =>
          // Room to look at the shop
          [2, 3, 4].every(out => kindAt(x + nx * out, z + nz * out) === KIND.free) &&
          streetAt(x + nx * 2, z + nz * 2, 15)?.name === street
      )
      .reduce((a, b) => (far(b) < far(a) ? b : a))
    Object.assign(bay, { stop: name, floors: 3, gable: GABLES.indexOf('bell'), color: 0 })
    return { name, bay, door: [bay.x + bay.nx * 3, bay.z + bay.nz * 3] }
  })

  // --- Awnings. In a narrow alley only one of two shops that face each other has one, and none hangs over a tram.
  const look = createRandom(17)
  const withAwning = []
  /** Places along the front of a house, `out` metres away from it. */
  const placesAlong = ({ x, z, nx, nz, width }, out) =>
    [-0.5, -0.25, 0, 0.25, 0.5].map(t => [
      x + nz * width * t + nx * out,
      z - nx * width * t + nz * out
    ])
  const isOverTrack = (bay, out) =>
    placesAlong(bay, out).some(at => toTrack[indexAt(...at)] < TRAM_HALF)
  const facesAwning = bay =>
    withAwning.some(other => {
      if (bay.nx * other.nx + bay.nz * other.nz > -0.3) return false
      const [dx, dz] = [other.x - bay.x, other.z - bay.z]
      const out = dx * bay.nx + dz * bay.nz
      const aside = Math.abs(dx * bay.nz - dz * bay.nx)
      return out > 0 && out < ALLEY + 1 && aside < (bay.width + other.width) / 2 + 1
    })
  // The shops of the stops come first
  for (const bay of [
    ...stops.map(stop => stop.bay),
    ...bays.filter(bay => bay.shop && !bay.stop)
  ]) {
    const wants = bay.stop || look.chance(0.6)
    bay.hasAwning = Boolean(wants && !isOverTrack(bay, OUT + AWNING_OUT) && !facesAwning(bay))
    if (bay.hasAwning) withAwning.push(bay)
  }

  // --- Things on the streets
  const isReserved = new Uint8Array(count)
  const reserve = (x, z, radius) => stroke([x, z, x + 0.01, z], radius, i => (isReserved[i] = 1))
  fill(
    [[...[HOME[0], HOME[2], HOME[1], HOME[2]], ...[HOME[1], HOME[3], HOME[0], HOME[3]]]],
    i => (isReserved[i] = 1)
  )
  for (const { door } of stops) reserve(...door, 7)
  const places = Object.fromEntries(Object.keys(SIZES).map(name => [name, []]))
  const cellsOf = (x, z, [wide, deep], turn) => {
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)]
    const corner = (a, b) => [x + a * cos + b * sin, z - a * sin + b * cos]
    const ring = [
      ...[corner(-wide, -deep), corner(wide, -deep), corner(wide, deep), corner(-wide, deep)]
    ]
    const found = new Set([indexAt(x, z), ...ring.map(point => indexAt(...point))])
    fill([ring.flat()], i => found.add(i))
    return [...found]
  }
  /** Puts a thing on the street, when there is room and it is not in the way of the traffic. */
  const put = (name, x, z, turn, { size = 1, raised = 0, gap = 1.2 } = {}) => {
    const own = cellsOf(x, z, SIZES[name], turn)
    const isPossible = own.every(
      i =>
        cells[i] === KIND.free &&
        !isReserved[i] &&
        !isRound[i] &&
        toLine[i] >= gap &&
        toTrack[i] > 1.9 &&
        i >= 0
    )
    if (!isPossible || (name === 'trees' && isIn(DAM, x, z))) return false
    for (const i of own) cells[i] = KIND.object
    places[name].push([round(x), round(z), round(wrap(turn)), round(size), raised])
    return true
  }
  // The stairs of the houses, where the street has room for them. Nobody walks or rides through them.
  for (const bay of bays) {
    const { x, z, nx, nz, turn, width } = bay
    const stairs = look.pick([1, 2, 3, 4])
    Object.assign(bay, { isDoorRight: look.chance(0.5), stairs: 0 })
    if (bay.isNarrow || bay.isAtWater || bay.shop || bay.stop) continue
    const side = (bay.isDoorRight ? 1 : -1) * ((width - 0.03) / 2 - DOOR_SIDE)
    const deep = stoopDepth(STAIRS[stairs])
    const own = cellsOf(
      ...[x + nz * side + nx * (OUT + deep / 2), z - nx * side + nz * (OUT + deep / 2)],
      ...[[STOOP_HALF, deep / 2], turn]
    ).filter(i => cells[i] !== KIND.building)
    const hasRoom = own.every(
      i =>
        cells[i] === KIND.free &&
        !isReserved[i] &&
        !isRound[i] &&
        toLine[i] >= 1.2 &&
        toTrack[i] > 1.9
    )
    if (!hasRoom) continue
    for (const i of own) cells[i] = KIND.object
    bay.stairs = stairs
  }
  const random = createRandom(5)
  trees.forEach(
    ([x, z]) =>
      !isIn(VIEWS, x, z) &&
      put('trees', x, z, random.between(0, 6), { size: random.between(0.85, 1.2), gap: 0.8 })
  )

  bays.forEach((bay, i) => {
    const { x, z, nx, nz, turn, width } = bay
    const isWide = [3, 4, 5].every(out => kindAt(x + nx * out, z + nz * out) === KIND.free)
    const luck = random.next()
    if (!isWide || bay.stop || !bay.canWalk || width < 4.6) return
    const add = (name, side, out, way, options) =>
      put(name, x + nz * side + nx * (out + OUT), z - nx * side + nz * (out + OUT), way, options)
    // Lamps stand between two houses
    if (i % 5 === 0) add('lamps', width / 2, 1.1, turn)
    // The door of a shop is at the right side
    const left = -width / 2
    if (CAFES.includes(bay.shop) && luck < 0.55) add('tables', left + 1.3, 0.8, turn + Math.PI / 2)
    else if (CAFES.includes(bay.shop) && luck < 0.7)
      add('barrels', left + 0.6, 0.45, luck * 60, { size: 0.8 })
    else if (bay.shop && luck < 0.72) add('frames', 0, 0.9, turn + Math.PI / 2)
    else if (bay.shop && luck < 0.85) add('planters', left + 0.9, 0.35, turn)
    else if (!bay.shop && luck < 0.35) add('bikes', 0, 0.45, turn + Math.PI / 2)
    else if (!bay.shop && luck < 0.5) add('plants', 0, 0.35, luck * 60, { size: 0.9 })
  })
  for (const [a, b] of [
    [-40, 318],
    [30, -285],
    [35, 150]
  ]) {
    const cart = near(...fromPlan(a, b), 12, (x, z) => put('carts', x, z, 0.4))
    if (!cart) throw new Error('No room for a coffee cart')
  }

  // Along the canals: trees, lamps, benches, cars, and bikes against the edge
  /** Points of the edges of the canals: [x, z, nx, nz], where n points to the land. */
  const quays = []
  const walkEdges = visit => {
    for (const ring of water.flat())
      for (let i = 0; i + 3 < ring.length; i += 2) {
        const [ax, az, bx, bz] = ring.slice(i, i + 4)
        const length = Math.hypot(bx - ax, bz - az)
        if (length) visit({ ax, az, length, tx: (bx - ax) / length, tz: (bz - az) / length })
      }
  }
  const landSide = (x, z, tx, tz) =>
    [1, -1].find(
      side =>
        [0.8, 1.6].every(
          out =>
            ![KIND.water, KIND.building].includes(kindAt(x - tz * side * out, z + tx * side * out))
        ) &&
        !isCanal[indexAt(x - tz * side * 0.8, z + tx * side * 0.8)] &&
        kindAt(x + tz * side * 1.2, z - tx * side * 1.2) === KIND.water
    )
  let ahead = 1
  walkEdges(({ ax, az, length, tx, tz }) => {
    for (; ahead < length; ahead += 2) {
      const [x, z] = [ax + tx * ahead, az + tz * ahead]
      const side = isInside(x, z, -frame.margin + 3) && landSide(x, z, tx, tz)
      if (side) quays.push([x, z, -tz * side, tx * side])
    }
    ahead -= length
  })
  const spacing = [2, 4.4, 2.6, 5.4, 5.4, 1.6, 4.4, 2]
  let slot = 0
  ahead = 3
  walkEdges(({ ax, az, length, tx, tz }) => {
    for (; ahead < length; ahead += spacing[slot++ % spacing.length]) {
      const [x, z] = [ax + tx * ahead, az + tz * ahead]
      const side = isInside(x, z, -BORDER_BAND) && landSide(x, z, tx, tz)
      if (!side) continue
      const [nx, nz] = [-tz * side, tx * side]
      const way = Math.atan2(nx, nz)
      const add = (name, along, out, turn, options) =>
        put(name, x + tx * along + nx * out, z + tz * along + nz * out, turn, options)
      const kind = slot % spacing.length
      if (kind === 0 || kind === 5)
        add('trees', 0, 0.9, random.between(0, 6), { size: random.between(0.85, 1.2) })
      else if (kind === 2) add('lamps', 0, 0.7, way)
      else if ((kind === 3 || kind === 4) && random.chance(0.85))
        add('cars', 0, 1.35, way + (random.chance(0.8) ? 1 : -1) * (Math.PI / 2), { gap: 1.5 })
      else if (kind === 7)
        add(random.pick(['benches', 'meters', 'signs', 'bins', 'boxes']), 0, 0.8, way)
      else
        for (let k = 0; k < 4; k++)
          if (random.chance(0.8))
            add('bikes', k * 0.75 - 1.2, 1.2, way + random.between(-0.08, 0.08))
    }
    ahead -= length
  })

  // Along the wide streets: cars in a row, with a tree or a lamp after some of them
  for (const { from, to, free, length, kind } of parts) {
    if (!PARKING_KINDS.includes(kind)) continue
    const [[ax, az], [bx, bz]] = [nodes[from], nodes[to]]
    const [dx, dz] = [(bx - ax) / length, (bz - az) / length]
    for (const [n, side] of [1, -1].entries())
      for (let along = 3; along < length - 2; along += 5.6) {
        if (free[n] < 4.6) continue
        const out = Math.min(free[n] - 1.9, 3.4) * side
        const [x, z] = [ax + dx * along + dz * out, az + dz * along - dx * out]
        const turn = Math.atan2(dx, dz) + (side > 0 ? Math.PI : 0)
        if (!isInside(x, z, 4)) continue
        if (random.chance(0.75)) put('cars', x, z, turn, { gap: 2 })
        else put(random.pick(['trees', 'lamps']), x, z, turn, { gap: 2 })
      }
  }
  // Rows of trees, lamps, benches and flowers make the open squares smaller, and show the way over them
  const [HALF_A, HALF_B] = frame.half
  let row = 0
  for (let b = -HALF_B + 6; b < HALF_B - 6; b += 8, row++)
    for (let a = -HALF_A + 6 + (row % 2) * 4; a < HALF_A - 6; a += 8) {
      const [x, z] = frame.fromFrame(a + random.between(-1, 1), b + random.between(-1, 1))
      if (toWall[indexAt(x, z)] < SQUARE_SPACE) continue
      const turn = frame.turn + (Math.PI / 2) * random.pick([0, 1, 2, 3])
      const thing = random.pick(['trees', 'trees', 'trees', 'lamps', 'benches', 'planters'])
      if (thing === 'trees' && isIn(VIEWS, x, z)) continue
      const size = thing === 'trees' ? random.between(0.85, 1.2) : 1
      if (!put(thing, x, z, turn, { size, gap: 2.6 }) || thing !== 'benches') continue
      for (const side of [-1.6, 1.6])
        put('planters', x + Math.cos(turn) * side, z - Math.sin(turn) * side, turn, { gap: 2.4 })
    }

  /** Looks at places in a growing circle, and returns the first one that `isGood` accepts. */
  function near(x, z, reach, isGood) {
    for (let r = 0; r < reach; r += 0.5)
      for (let k = 0; k < (r ? 24 : 1); k++) {
        const angle = (k / 24) * Math.PI * 2
        const point = [x + Math.sin(angle) * r, z + Math.cos(angle) * r]
        if (isGood(...point)) return point.map(value => round(value))
      }
    return null
  }

  // --- Groups who talk: at the house and the shops, on the squares, and in all streets
  const talks = []
  const addTalk = (x, z, turn, reach = 4) => {
    const point = near(x, z, reach, (px, pz) => {
      const own = cellsOf(px, pz, [0.9, 0.9], 0)
      return own.every(
        i =>
          cells[i] === KIND.free &&
          !isRound[i] &&
          !(ground[i] & ASPHALT) &&
          toLine[i] > 0.9 &&
          toTrack[i] > 2
      )
    })
    if (!point) return false
    talks.push([...point, round(turn)])
    for (const i of cellsOf(...point, [0.8, 0.8], 0)) isReserved[i] = 1
    return true
  }
  talks.push([...IN_FRONT_OF_HOUSE, Math.PI])
  for (const { bay, door } of stops)
    addTalk(door[0] + bay.nz * 5.5, door[1] - bay.nx * 5.5, bay.turn, 8)
  for (const [a, b] of [
    [-60, 325],
    [-85, 340],
    [-30, 335],
    [-110, 345],
    [30, -300],
    [60, -285],
    [45, -330],
    [30, 135]
  ])
    addTalk(...fromPlan(a, b), 0, 10)
  const spread = parts.filter(({ from, length }) => length > 4 && isInside(...nodes[from], 8))
  for (let tries = 0; tries < 6000 && talks.length < 72; tries++) {
    const { from, to, free, length } = random.pick(spread)
    const [[ax, az], [bx, bz]] = [nodes[from], nodes[to]]
    const n = free[0] > free[1] ? 0 : 1
    const side = n ? -1 : 1
    if (free[n] < 2.4 || free[0] + free[1] < ALLEY) continue
    const [nx, nz] = [((bz - az) / length) * side, ((ax - bx) / length) * side]
    const [x, z] = [(ax + bx) / 2 + nx * 2, (az + bz) / 2 + nz * 2]
    if (talks.every(talk => Math.hypot(talk[0] - x, talk[1] - z) > 22))
      addTalk(x, z, Math.atan2(-nx, -nz), 1.5)
  }

  // --- Wires over the trams. Cables between two walls hold them, and masts where no wall is close.
  /** Each is [x, z] over the track, and then twice [x, z, 1 for a mast] for both ends of the cable. */
  const supports = []
  /** The end of a cable from the track to one side, or null. */
  const holdAt = (x, z, nx, nz) => {
    for (let out = 1; out < SUPPORT_REACH; out += CELL / 2)
      if (kindAt(x + nx * out, z + nz * out) === KIND.building)
        return [x + nx * out, z + nz * out, 0]
    for (let out = 2.2; out < SUPPORT_REACH; out += CELL) {
      const [mx, mz] = [x + nx * out, z + nz * out]
      if (put('masts', mx, mz, Math.atan2(-nx, -nz))) return [mx, mz, 1]
    }
    return null
  }
  for (const points of lines) {
    const line = createLine(points)
    for (let at = SUPPORT_STEP / 2; at < line.length; at += SUPPORT_STEP) {
      const { x, z, turn } = line.placeAt(at, 2)
      if (!isInside(x, z, -frame.margin + 3)) continue
      // One cable holds the wires of all tracks next to each other
      if (supports.some(other => Math.hypot(other[0] - x, other[1] - z) < SUPPORT_STEP * 0.6))
        continue
      const [nx, nz] = [Math.cos(turn), -Math.sin(turn)]
      const ends = [holdAt(x, z, nx, nz), holdAt(x, z, -nx, -nz)].filter(Boolean)
      // A single mast holds the wire with an arm. A single wall cannot.
      if (ends.length < 2 && !ends[0]?.[2]) continue
      supports.push([x, z, ...ends.flat()].map(value => round(value)))
    }
  }

  // --- Where the ride ends: a border that crosses the streets, with fences on them
  const border = findBorder({ grid, frame, cells })
  const isClosed = new Uint8Array(count)
  for (const { from, to } of border)
    stroke([...from, ...to], 0.45, i => {
      isClosed[i] = 1
    })
  const wasFree = cells.map(kind => kind === KIND.free)

  // --- Where the middle of the bike can go
  for (let i = 0; i < count; i++) if (cells[i] === KIND.free && isClosed[i]) cells[i] = KIND.edge
  const toThing = distances(i => cells[i] !== KIND.free, 1)
  for (let i = 0; i < count; i++)
    if (cells[i] === KIND.free && toThing[i] < 0.6) cells[i] = KIND.edge
  const reached = new Uint8Array(count)
  const first = indexAt(...START)
  if (cells[first] !== KIND.free) throw new Error('The bike does not fit in front of the house')
  reached[first] = 1
  const next = [first]
  while (next.length) {
    const i = next.pop()
    for (const j of [i - 1, i + 1, i - grid.width, i + grid.width])
      if (cells[j] === KIND.free && !reached[j]) {
        reached[j] = 1
        next.push(j)
      }
  }
  for (let i = 0; i < count; i++) if (cells[i] === KIND.free && !reached[i]) cells[i] = KIND.edge
  for (let i = 0; i < count; i++)
    if (reached[i] && !isInside(...placeOf(i), -BORDER_BAND))
      throw new Error(`The border has a hole at ${placeOf(i).map(Math.round)}`)

  // --- Fences, only where the bike can come to them
  const toReached = distances(i => reached[i] === 1, 2.5)
  const posts = []
  const ends = []
  for (const { from, to, out, length } of border) {
    const steps = Math.max(1, Math.round(length / BOARD))
    const [dx, dz] = [(to[0] - from[0]) / length, (to[1] - from[1]) / length]
    const at = t => {
      const along = length / 2 + (t - steps / 2) * BOARD
      return [from[0] + dx * along, from[1] + dz * along]
    }
    const isOpen = t => {
      const cell = indexAt(...at(t))
      return wasFree[cell] && toTrack[cell] > 1.8 && toReached[cell] < 2.5
    }
    const turn = round(Math.atan2(-dz, dx))
    let isUsed = false
    for (let t = 0; t <= steps; t++) {
      if (!isOpen(t)) continue
      isUsed = true
      posts.push([...at(t).map(value => round(value)), turn, 0])
      if (t < steps && isOpen(t + 1))
        posts.push([...at(t + 0.5).map(value => round(value)), turn, 1])
    }
    if (isUsed)
      ends.push(
        [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, Math.atan2(...out), length / 2].map(value =>
          round(value, 2)
        )
      )
  }
  const isFree = (x, z) => kindAt(x, z) === KIND.free
  const toFree = distances(i => cells[i] === KIND.free, 1.5)

  /** Parts where a bike fits over the whole length. In a very narrow lane there is no place for the camera. */
  for (const part of parts) {
    const [[ax, az], [bx, bz]] = [nodes[part.from], nodes[part.to]]
    const steps = Math.ceil(part.length / 0.5)
    part.isRide = Array.from({ length: steps + 1 }, (_, k) =>
      indexAt(ax + ((bx - ax) * k) / steps, az + ((bz - az) * k) / steps)
    ).every(i => toFree[i] < 0.8 && toWall[i] >= LANE)
  }
  const rides = connected(
    parts.filter(part => part.isRide),
    closestNode(
      parts.filter(part => part.isRide),
      ...START
    )
  )
  for (const part of parts) part.isRide = rides.includes(part)

  const stopPlaces = Object.fromEntries(
    stops.map(({ name, bay, door }) => {
      const options = [1, -1].flatMap(side =>
        [6.5, 6, 5.5, 5, 4.5].flatMap(along =>
          [0.6, 0, 1.2, 1.8, -0.6].map(out => [
            door[0] + bay.nz * side * along + bay.nx * out,
            door[1] - bay.nx * side * along + bay.nz * out
          ])
        )
      )
      const isGood = ([x, z]) =>
        [0, 0.25, 0.5, 0.75, 1].every(t => isFree(x + (door[0] - x) * t, z + (door[1] - z) * t))
      const arrival = options.find(isGood)
      if (!arrival) throw new Error(`No place for the bike at ${name}`)
      return [
        name,
        {
          x: round(arrival[0]),
          z: round(arrival[1]),
          turn: round(Math.atan2(door[0] - arrival[0], door[1] - arrival[1])),
          door: door.map(value => round(value)),
          front: [
            ...[bay.x + bay.nx * OUT, bay.z + bay.nz * OUT, bay.turn, bay.width].map(value =>
              round(value, 3)
            )
          ]
        }
      ]
    })
  )
  const onStreet = (x, z, reach) => {
    const free = near(x, z, reach, (px, pz) => toLine[indexAt(px, pz)] < 1.2 && isFree(px, pz))
    if (!free) throw new Error(`No street at ${x}, ${z}`)
    return free
  }
  const tulips = [onStreet(15, 5, 10), ...TULIPS.map(([a, b]) => onStreet(...fromPlan(a, b), 40))]

  // --- Boats, ducks and pigeons
  const boatWays = findBoatWays(grid, fromPlan, isCanal, toShoreOf(6))
  function toShoreOf(reach) {
    return distances(i => !isCanal[i], reach)
  }
  const isTaken = new Uint8Array(count)
  for (const { points, kind } of boatWays)
    stroke(points, kind === 'tour' ? 3.4 : 2.4, i => (isTaken[i] = 1))
  const boats = []
  /** Half of the length and of the width, metres to the wall, and the smallest width of the canal. */
  const BOATS = { house: [8.6, 2.6, 0.7, 17], tour: [8.9, 1.9, 0.5, 15], sloop: [3.9, 1.3, 0.4, 7] }
  const pattern = ['sloop', 'house', 'sloop', 'sloop', 'tour', 'house', 'sloop']
  quays.forEach(([x, z, nx, nz], i) => {
    if (i % 2) return
    const isWide = far =>
      Array.from({ length: far * 2 }, (_, k) => 1 + k * 0.5).every(
        out => isCanal[indexAt(x - nx * out, z - nz * out)]
      )
    for (const kind of [pattern[boats.length % pattern.length], 'sloop']) {
      const [long, half, space, wide] = BOATS[kind]
      const out = half + space
      const [bx, bz] = [x - nx * out, z - nz * out]
      const turn = Math.atan2(nx, nz) + (boats.length % 3 ? 0 : Math.PI)
      const own = cellsOf(bx, bz, [long + 0.4, half], turn)
      const isPossible = own.every(
        cell => cells[cell] === KIND.water && !isTaken[cell] && toBridge[cell] >= 2
      )
      if (!isPossible || !isWide(wide) || random.chance(0.25)) continue
      for (const cell of own) isTaken[cell] = 1
      boats.push([kind, round(bx), round(bz), round(wrap(turn))])
      break
    }
  })
  const ducks = []
  for (const [x, z, nx, nz] of quays) {
    const [dx, dz] = [x - nx * 2.2, z - nz * 2.2]
    const isClear = [-9, -4.5, 0, 4.5, 9].every(along => {
      const cell = indexAt(dx + nz * along, dz - nx * along)
      return cells[cell] === KIND.water && !isTaken[cell]
    })
    if (isClear && ducks.every(other => Math.hypot(other[0] - dx, other[1] - dz) > 30))
      ducks.push([round(dx), round(dz), round(Math.atan2(nz, -nx))])
  }
  const flocks = [
    onStreet(-13, 3, 12),
    ...FLOCKS.map(([a, b]) => near(...fromPlan(a, b), 25, isFree))
  ].filter(Boolean)

  // --- The lists of the file
  const used = new Map()
  const usedNodes = []
  const idOf = node => {
    if (!used.has(node)) used.set(node, usedNodes.push(...nodes[node]) / 2 - 1)
    return used.get(node)
  }
  for (let i = 0; i < count; i++) cells[i] = (cells[i] & KIND_BITS) | ground[i]
  const seeds = new Map([...isKept].map(number => [number, 251]))
  landmarks.forEach(({ building }, i) => seeds.set(building, 251 + i))
  large.forEach(({ building, color }) => seeds.set(building, color))
  const freeCells = cells.reduce((sum, cell) => sum + ((cell & KIND_BITS) === KIND.free), 0)
  return {
    seeds,
    blocks,
    layers: { cells, heights },
    plan: {
      rise: RISE,
      ways: streets
        .concat(tracks)
        .map(way => ({ ...way, width: WIDTHS[way.kind], name: undefined })),
      ...{
        water,
        bridges: bridges.concat(decks),
        names,
        talks,
        posts,
        ends,
        lines,
        supports,
        rounds,
        boats,
        boatWays,
        ducks,
        flocks
      },
      quays: quays.map(point => point.map(value => round(value))),
      // Houses with details, close to the ride. `looks.js` has the look.
      bays: bays
        .filter(({ x, z }) => isInside(x, z, -BORDER_BAND - 20))
        .map(({ x, z, turn, width, depth, shop, stop, ...look }) => [
          ...[x, z, turn, width - 0.03, depth].map(value => round(value, 3)),
          ...[packLook(look), stop ?? shop ?? 0]
        ]),
      places,
      nodes: usedNodes,
      // From, to, free metres to the left and to the right, the name, 1 for a bike, 2 for cyclists, 4 for cars, 8 without walkers
      parts: parts.flatMap(({ from, to, free, name, isRide, hasCars, isRoad, kind }) => [
        ...[idOf(from), idOf(to), ...free, nameId(name)],
        (isRide ? 1 : 0) +
          (isRide && BIKE_KINDS.includes(kind) ? 2 : 0) +
          (hasCars ? 4 : 0) +
          (isRoad ? 8 : 0)
      ])
    },
    constants: {
      FRAME: {
        text: 'The part of the city for the ride: a turned rectangle, in metres. The front door is at 0, 0.',
        value: { center: frame.center, turn: frame.turn, half: frame.half, margin: frame.margin }
      },
      STOP_PLACES: {
        text: 'The shops with the content: where the bike arrives, the door, and the front [x, z, turn, width].',
        value: stopPlaces
      },
      TULIP_PLACES: { text: 'Places of the tulips, as [x, z].', value: tulips },
      LANDMARKS: {
        text: 'Names on the large map.',
        value: [
          ...landmarks.map(({ name, x, z }) => ({ name, x, z })),
          ...SQUARES.map(([name, a, b]) => {
            const [x, z] = fromPlan(a, b).map(value => round(value, 1))
            return { name, x, z }
          })
        ]
      }
    },
    report: {
      free: `${Math.round(freeCells * CELL * CELL)} m2`,
      bays: bays.length,
      shops: bays.filter(bay => bay.shop).length,
      places: Object.fromEntries(Object.entries(places).map(([name, list]) => [name, list.length])),
      talks: talks.length,
      parts: parts.length,
      rides: rides.length,
      cyclists: rides.filter(({ kind }) => BIKE_KINDS.includes(kind)).length,
      lines: lines.map(line => line.length / 2),
      supports: supports.length,
      rounds: rounds.map(round => {
        const points = Array.from({ length: round.length / 2 }, (_, i) =>
          round.slice(i * 2, i * 2 + 2)
        )
        const tight = points.filter(([x, z]) => toWall[indexAt(x, z)] < 1.2).length
        return `${points.length} points, ${tight} close to a wall`
      }),
      boats: boats.length,
      boatWays: boatWays.map(({ points }) => points.length / 2),
      ducks: ducks.length,
      posts: posts.length,
      ends: ends.map(end => (end[3] * 2).toFixed(0)).join(' '),
      quays: quays.length,
      landmarks: landmarks.map(({ name, building }) => `${name} ${building}`)
    }
  }
}

/** Metres between the middles of two tracks, so two trams have room. */
const TRACK_SPACE = 3
/** Where the city is made shorter, tracks for the two directions come too close. This moves them apart. */
function spreadTracks(tracks) {
  let places = new Map()
  for (const { points } of tracks)
    for (let i = 0; i < points.length; i += 2) {
      const point = points.slice(i, i + 2)
      places.set(point.join(), point)
    }
  const pieces = tracks.flatMap(({ points }) =>
    Array.from({ length: points.length / 2 - 1 }, (_, i) =>
      [i * 2, i * 2 + 2].map(k => points.slice(k, k + 2).join())
    ).filter(([from, to]) => from !== to)
  )
  const wayOf = ([[ax, az], [bx, bz]]) => {
    const length = Math.hypot(bx - ax, bz - az) || 1
    return [(bx - ax) / length, (bz - az) / length, length]
  }
  for (let turns = 0; turns < 20; turns++) {
    const lines = pieces.map(piece => piece.map(key => places.get(key)))
    const ways = lines.map(wayOf)
    const next = new Map(places)
    pieces.forEach(([key], n) => {
      const [[x, z], [dx, dz]] = [places.get(key), ways[n]]
      lines.forEach(([[ax, az]], k) => {
        const [ex, ez, length] = ways[k]
        if (dx * ex + dz * ez > -0.7) return
        const along = Math.min(length, Math.max(0, (x - ax) * ex + (z - az) * ez))
        const [gx, gz] = [x - ax - ex * along, z - az - ez * along]
        const gap = Math.hypot(gx, gz)
        if (gap < 0.5 || gap >= TRACK_SPACE) return
        const push = (TRACK_SPACE - gap) / 4 / gap
        const [nx, nz] = next.get(key)
        next.set(key, [nx + gx * push, nz + gz * push])
      })
    })
    places = next
  }
  return tracks.map(way => ({
    ...way,
    points: Array.from({ length: way.points.length / 2 }, (_, i) =>
      places.get(way.points.slice(i * 2, i * 2 + 2).join()).map(value => round(value))
    ).flat()
  }))
}

/** The closed outline of a street with its middle line, `half` metres to each side. */
function outlineOf(line, half) {
  const points = Array.from({ length: line.length / 2 }, (_, i) => [line[i * 2], line[i * 2 + 1]])
  const sides = points.map(([x, z], i) => {
    const [before, after] = [points[Math.max(0, i - 1)], points[Math.min(points.length - 1, i + 1)]]
    const length = Math.hypot(after[0] - before[0], after[1] - before[1]) || 1
    const [dx, dz] = [(after[0] - before[0]) / length, (after[1] - before[1]) / length]
    // The first and the last end go a little into the quay
    const along = (i === points.length - 1 ? half : 0) - (i ? 0 : half)
    return [1, -1].map(side =>
      [x + dx * along + dz * half * side, z + dz * along - dx * half * side].map(value =>
        Number(value.toFixed(1))
      )
    )
  })
  const ring = [...sides.map(side => side[0]), ...sides.map(side => side[1]).reverse()]
  return [...ring, ring[0]].flat()
}

/** Joins the tracks to long lines: [x, z, x, z, ...]. */
function findLines(tracks, isInside) {
  const next = new Map()
  const starts = new Map()
  for (const { points } of tracks)
    for (let i = 0; i + 3 < points.length; i += 2) {
      const [a, b] = [points.slice(i, i + 2), points.slice(i + 2, i + 4)]
      if (a.join() === b.join()) continue
      next.set(a.join(), [...(next.get(a.join()) ?? []), b])
      starts.set(b.join(), (starts.get(b.join()) ?? 0) + 1)
      if (!starts.has(a.join())) starts.set(a.join(), 0)
    }
  const found = []
  const covered = new Set()
  const gain = path =>
    path
      .slice(1)
      .reduce(
        (sum, point, i) =>
          sum +
          (isInside(...point) && !covered.has(point.join())
            ? Math.hypot(point[0] - path[i][0], point[1] - path[i][1])
            : 0),
        0
      )
  const paths = []
  const walk = path => {
    const [before, here] = path.slice(-2)
    const way = Math.atan2(here[0] - before[0], here[1] - before[1])
    const options = (next.get(here.join()) ?? []).filter(
      point =>
        Math.abs(wrap(Math.atan2(point[0] - here[0], point[1] - here[1]) - way)) < 0.7 &&
        !path.includes(point)
    )
    if (!options.length || path.length > 900) paths.push(path)
    // A line that only turns around is not a ride through the city
    else for (const point of options.slice(0, 2)) if (paths.length < 4000) walk([...path, point])
  }
  for (const [key, count] of starts)
    if (!count) {
      const start = key.split(',').map(Number)
      for (const point of next.get(key) ?? []) walk([start, point])
    }
  while (found.length < 5) {
    const best = paths.reduce((a, b) => (gain(b) > gain(a) ? b : a))
    if (gain(best) < 350) break
    for (const point of best) covered.add(point.join())
    found.push(best)
  }
  return found.map(path => {
    const near = path.map(point => isInside(...point, -80))
    return path.slice(near.indexOf(true), near.lastIndexOf(true) + 1).flat()
  })
}

/** Ways through the middle of the canals, on a map with cells of 2 metres. */
function findBoatWays(grid, fromPlan, isCanal, toShore) {
  const STEP = 4
  return BOAT_WAYS.map(([kind, from, to]) => {
    const least = kind === 'tour' ? 2.6 : 1.3
    const isOpen = i => isCanal[i] && toShore[i] >= least
    const snap = ([a, b]) => {
      const start = grid.indexAt(...fromPlan(a, b))
      const [i0, j0] = [start % grid.width, Math.floor(start / grid.width)].map(
        value => Math.round(value / STEP) * STEP
      )
      for (let r = 0; r < 20; r++)
        for (let di = -r; di <= r; di++)
          for (let dj = -r; dj <= r; dj++) {
            const i = (j0 + dj * STEP) * grid.width + i0 + di * STEP
            if (isOpen(i) && toShore[i] >= least + 0.8) return i
          }
      throw new Error(`No water at ${a}, ${b}`)
    }
    const [start, goal] = [snap(from), snap(to)]
    const cost = new Map([[start, 0]])
    const before = new Map()
    const waiting = [[start]]
    for (let at = 0; at < waiting.length && !before.has(goal); at++)
      for (const i of waiting[at] ?? [])
        for (const [di, dj] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
          [1, 1],
          [1, -1],
          [-1, 1],
          [-1, -1]
        ]) {
          const j = i + (di + dj * grid.width) * STEP
          if (!isOpen(j)) continue
          const sum = cost.get(i) + Math.hypot(di, dj) * (4 + 40 / toShore[j])
          if (sum >= (cost.get(j) ?? Infinity)) continue
          cost.set(j, sum)
          before.set(j, i)
          ;(waiting[Math.floor(sum)] ??= []).push(j)
        }
    if (!before.has(goal)) throw new Error(`No way for the ${kind} from ${from}`)
    let points = []
    for (let i = goal; i !== undefined; i = i === start ? undefined : before.get(i))
      points.push(grid.placeOf(i))
    // The mean of the points around it makes a soft way
    for (let turns = 0; turns < 12; turns++)
      points = points.map((point, i) =>
        i && i < points.length - 1
          ? point.map((value, k) => (points[i - 1][k] + 2 * value + points[i + 1][k]) / 4)
          : point
      )
    points = points.filter((_, i) => i % 3 === 0 || i === points.length - 1)
    return { kind, points: points.flat().map(value => round(value, 1)) }
  })
}
