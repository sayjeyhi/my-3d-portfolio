import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { getCity, WATER_Y } from '../ride/map'
import { shared } from '../ride/journey'
import { cabins, TRAMS } from './cabins'
import { Instances } from './Instances'
import { createLine } from './lines'
import { useCityMaterials } from './materials'
import { createMesher } from './mesher'
import { createRandom } from './random'

/** Half of the width inside a hull, as a part of the half outside. The rim covers the rest. */
const INNER = 0.84
const WOOD = '#8a6238'

/** Open hull along x with a pointed bow at +x. `inside` is the height of the floor. */
function addHull({ quad, box }, length, width, height, color, inside) {
  const parts = 14
  const half = t =>
    (width / 2) * Math.min(1, 1.02 - Math.max(0, (t - 0.55) / 0.45) ** 2.2) * (t < 0.08 ? 0.86 : 1)
  const at = i => {
    const t = i / parts
    return {
      x: (t - 0.5) * length,
      w: Math.max(half(t), 0.01),
      rise: 0.35 * Math.max(0, t - 0.5) ** 2 * height * 4
    }
  }
  for (let i = 0; i < parts; i++) {
    const [a, b] = [at(i), at(i + 1)]
    for (const side of [1, -1]) {
      const wall = (y0, y1, in0, in1, paint) => {
        const p = [
          [a.x, y0, side * a.w * in0],
          [b.x, y0, side * b.w * in0],
          [b.x, y1 + b.rise, side * b.w * in1],
          [a.x, y1 + a.rise, side * a.w * in1]
        ]
        quad('paint', side > 0 ? p : [p[1], p[0], p[3], p[2]], paint)
      }
      wall(-0.3, height * 0.72, 0.8, 1, color)
      wall(height * 0.72, height * 0.86, 1, 1.02, '#d9d4c6')
      wall(height * 0.86, height, 1, 1, color)
      const rim = [
        [a.x, height + a.rise, side * a.w],
        [b.x, height + b.rise, side * b.w],
        [b.x, height + b.rise, side * b.w * INNER],
        [a.x, height + a.rise, side * a.w * INNER]
      ]
      quad('paint', side > 0 ? rim : [rim[1], rim[0], rim[3], rim[2]], WOOD)
      // The side that you see from above, or the water would show through the boat
      const lining = [
        [b.x, inside, side * b.w * INNER],
        [a.x, inside, side * a.w * INNER],
        [a.x, height + a.rise, side * a.w * INNER],
        [b.x, height + b.rise, side * b.w * INNER]
      ]
      quad('paint', side > 0 ? lining : [lining[1], lining[0], lining[3], lining[2]], WOOD)
    }
    quad(
      'paint',
      [
        [a.x, inside, a.w * INNER],
        [b.x, inside, b.w * INNER],
        [b.x, inside, -b.w * INNER],
        [a.x, inside, -a.w * INNER]
      ],
      '#7b5b3b'
    )
  }
  const stern = at(0)
  quad(
    'paint',
    [
      [stern.x, -0.3, -stern.w * 0.8],
      [stern.x, -0.3, stern.w * 0.8],
      [stern.x, height, stern.w],
      [stern.x, height, -stern.w]
    ],
    color
  )
  box(
    'paint',
    [stern.x, inside, -stern.w * INNER],
    [stern.x + 0.1, height, stern.w * INNER],
    WOOD,
    'lbnf'
  )
}

function addSloop(tools, random) {
  const color = random.pick(['#20384a', '#5e2320', '#e4dfd2', '#2f4a3c', '#6d4a2c'])
  addHull(tools, 6.2, 2, 0.75, color, 0.25)
  for (const x of [-1.9, -0.5, 0.9])
    tools.box('paint', [x - 0.2, 0.5, -0.8], [x + 0.2, 0.58, 0.8], '#9c7343')
  tools.box('metal', [-3.35, 0.2, -0.16], [-3.05, 1.1, 0.16], '#23272a')
  if (random.chance(0.5))
    tools.box(
      'cloth',
      [-2.7, 0.76, -0.86],
      [1.2, 0.98, 0.86],
      random.pick(['#2f4a5c', '#3f4742', '#6b6a62'])
    )
}

const LEAVES = ['#3f5f2b', '#4d7a3a', '#5e8a3f', '#6f8f3a', '#34502a']
const FLOWERS = [...LEAVES, '#4d7a3a', '#c94f5f', '#e6b03c', '#d983a5']

/** Plant of small leaves that lie on an egg shape. */
function addBush({ quad }, random, middle, sizes, count, colors) {
  for (let i = 0; i < count; i++) {
    const y = random.between(-0.6, 1)
    const angle = random.between(0, Math.PI * 2)
    const flat = Math.sqrt(1 - y * y)
    const out = [Math.cos(angle) * flat, y, Math.sin(angle) * flat]
    const depth = random.between(0.72, 1.08)
    const center = middle.map((value, axis) => value + out[axis] * sizes[axis] * depth)
    const size = random.between(0.035, 0.075)
    // Two directions along the shell, a little turned, so each leaf takes the light in its own way
    const right = [-Math.sin(angle), random.between(-0.6, 0.6), Math.cos(angle)]
    const up = [
      -Math.cos(angle) * y + random.between(-0.4, 0.4),
      flat,
      -Math.sin(angle) * y + random.between(-0.4, 0.4)
    ]
    const corner = (a, b) =>
      center.map((value, axis) => value + (a * right[axis] + b * up[axis]) * size)
    quad(
      'grass',
      [corner(0, -1.3), corner(-0.8, 0), corner(0, 1.3), corner(0.8, 0)],
      random.pick(colors)
    )
  }
}

function addHouseboat(tools, random) {
  const color = random.pick(['#2f4a3c', '#3b3f45', '#6b4a33', '#28405a', '#7a3b32'])
  const { box, panel, pipe, quad } = tools
  box('stone', [-7.5, -0.4, -2], [7.5, 0.6, 2], '#4a4745', 'b')
  box('paint', [-6.6, 0.6, -1.75], [6.2, 2.9, 1.75], color, 'b')
  box('paint', [-6.9, 2.9, -2], [6.5, 3.05, 2], '#d9d4c6')
  for (const side of [0, Math.PI]) {
    const wall = tools.at(0, 0, 0, side)
    for (let x = -5.3; x < 5.5; x += 2.1) {
      wall.box('paint', [x - 0.68, 1.22, 1.75], [x + 0.68, 2.53, 1.79], '#eeeae0', 'f')
      wall.panel('glass', [x - 0.6, x + 0.6, 1.3, 2.45], 1.8, '#1e272c')
      wall.box('paint', [x - 0.6, 1.02, 1.76], [x + 0.6, 1.2, 1.98], '#7b5b3b')
      addBush(wall, random, [x, 1.24, 1.88], [0.56, 0.13, 0.12], 46, FLOWERS)
    }
  }
  panel('glass', [-1, 1, 1, 2.4], 1.76, '#1e272c')
  // Wet green edge at the water, a white line under the roof, and tyres that keep the boat off the wall
  for (const side of [0, Math.PI]) {
    const wall = tools.at(0, 0, 0, side)
    wall.panel('stone', [-7.5, 7.5, -0.4, 0.12], 2.006, '#26301c')
    wall.panel('stone', [-7.5, 7.5, 0.12, 0.2], 2.006, '#3b412c')
    wall.box('paint', [-6.6, 0.6, 1.75], [6.2, 0.72, 1.78], '#1c2023')
    wall.box('paint', [-6.6, 2.72, 1.75], [6.2, 2.78, 1.775], '#d9d4c6')
    for (const x of [-6.2, -2.1, 2.3, 6.4]) {
      const ring = Array.from({ length: 13 }, (_, i) => {
        const angle = (i / 12) * Math.PI * 2
        return [x + 0.23 * Math.cos(angle), 0.32 + 0.23 * Math.sin(angle), 2.08]
      })
      wall.pipe('cloth', ring, 0.075, '#17181a', 7)
      wall.pipe(
        'cloth',
        [
          [x, 0.54, 2.06],
          [x, 0.66, 1.9]
        ],
        0.012,
        '#8d8468',
        4
      )
    }
  }
  // Both ends: a door with a window, and a bench on the deck
  for (const [x, turn] of [
    [6.2, Math.PI / 2],
    [-6.6, -Math.PI / 2]
  ]) {
    const end = tools.at(x, 0, 0, turn)
    end.box('paint', [-0.95, 0.62, 0], [-0.05, 2.6, 0.04], '#d9d4c6')
    end.box('paint', [-0.87, 0.64, 0.04], [-0.13, 2.52, 0.06], '#5b3a24')
    end.panel('glass', [-0.75, -0.25, 1.55, 2.35], 0.065, '#1e272c')
    end.box('paint', [0.35, 1.2, 0], [1.35, 2.4, 0.04], '#eeeae0')
    end.panel('glass', [0.42, 1.28, 1.27, 2.33], 0.045, '#1e272c')
    end.box('paint', [0.3, 0.98, 0.12], [1.4, 1.04, 0.5], '#8a6238')
    for (const leg of [0.4, 1.3])
      end.box('paint', [leg - 0.03, 0.6, 0.15], [leg + 0.03, 0.98, 0.47], '#6b4a2c')
  }
  // Solar panels and a hatch on the roof
  for (const x of [-1.6, 0.2])
    quad(
      'metal',
      [
        [x, 3.1, 0.9],
        [x + 1.6, 3.1, 0.9],
        [x + 1.6, 3.5, -0.1],
        [x, 3.5, -0.1]
      ],
      '#16243a'
    )
  pipe(
    'metal',
    [
      [-4, 3, 0],
      [-4, 3.8, 0]
    ],
    0.12,
    '#2a2d30',
    8
  )
  for (const [x, z] of [
    [5, 1],
    [4.4, -1.2],
    [-6, 1.2]
  ]) {
    box('paint', [x - 0.3, 3.05, z - 0.3], [x + 0.3, 3.5, z + 0.3], '#8a5a3c')
    addBush(tools, random, [x, 3.72, z], [0.42, 0.42, 0.42], 150, LEAVES)
  }
}

/** Low boat with a glass roof that shows the city to tourists. */
function addTourBoat(tools) {
  addHull(tools, 17, 3.6, 0.85, '#f1ede2', 0.3)
  const { box, quad } = tools
  box('paint', [-6.8, 0.85, -1.55], [4.6, 1.0, 1.55], '#24507a')
  for (const side of [0, Math.PI]) {
    const wall = tools.at(-1.1, 0, 0, side)
    for (let i = 0; i < 8; i++) {
      const x = -5.6 + i * 1.4
      wall.quad(
        'glass',
        [
          [x + 0.05, 1, 1.5],
          [x + 1.35, 1, 1.5],
          [x + 1.35, 1.75, 1.2],
          [x + 0.05, 1.75, 1.2]
        ],
        '#33454f'
      )
      wall.quad(
        'paint',
        [
          [x - 0.05, 1, 1.51],
          [x + 0.05, 1, 1.51],
          [x + 0.05, 1.75, 1.21],
          [x - 0.05, 1.75, 1.21]
        ],
        '#f1ede2'
      )
    }
  }
  box('paint', [-6.8, 1.75, -1.22], [4.6, 1.84, 1.22], '#f1ede2')
  quad(
    'glass',
    [
      [4.6, 1, 1.5],
      [4.6, 1, -1.5],
      [4.6, 1.75, -1.2],
      [4.6, 1.75, 1.2]
    ],
    '#33454f'
  )
  quad(
    'glass',
    [
      [-6.8, 1, -1.5],
      [-6.8, 1, 1.5],
      [-6.8, 1.75, 1.2],
      [-6.8, 1.75, -1.2]
    ],
    '#33454f'
  )
}

/** Shapes of the boats at the walls: kind, how many different ones, and what builds one. */
const PARKED = [
  ['sloop', 6, addSloop],
  ['house', 3, addHouseboat],
  ['tour', 1, addTourBoat]
]
const [SPEED, TURN_SECONDS] = [1.9, 14]
/** The water in a sloop is lower than its benches: height of the feet of the people in it. */
const SLOOP_FLOOR = 0.11
/** Seconds that a tour has sailed when the visit starts, so one comes along the house soon. */
const HEAD_START = 25

/** Place on a way there and back after some seconds: metres along the way, and the turn of the boat. */
function sail(time, length) {
  const cross = length / SPEED
  const part = time % (2 * (cross + TURN_SECONDS))
  const isBack = part > cross + TURN_SECONDS
  const own = isBack ? part - cross - TURN_SECONDS : part
  const at = Math.min(own * SPEED, length)
  const t = Math.max(0, own - cross) / TURN_SECONDS
  return {
    at: isBack ? length - at : at,
    turn: (isBack ? Math.PI : 0) + Math.PI * t * t * (3 - 2 * t)
  }
}

/** Boats at the walls of the canals, and some that sail. */
export function Boats() {
  const materials = useCityMaterials()
  const sailing = useRef([])
  const [parked, shapes, ways] = useMemo(() => {
    const random = createRandom(77)
    const { boats, boatWays } = getCity()
    const build = add => {
      const mesher = createMesher()
      add(mesher.world, random)
      return Object.entries(mesher.build())
    }
    const parked = PARKED.flatMap(([kind, count, add]) => {
      const places = boats
        .filter(([name]) => name === kind)
        .map(([, x, z, turn]) => [x, z, turn, 1, WATER_Y])
      return Array.from({ length: count }, (_, n) => ({
        key: `${kind}${n}`,
        places: places.filter((_, i) => i % count === n),
        parts: build(add)
      }))
    })
    const kinds = boatWays.map(({ kind }) => kind)
    return [
      parked,
      { sloop: build(addSloop), tour: build(addTourBoat) },
      boatWays.map(({ kind, points }, i) => ({
        kind,
        line: createLine(points),
        /** Number of this boat between the sloops, for the people in it. */
        sloop: kinds.slice(0, i).filter(other => other === 'sloop').length
      }))
    ]
  }, [])

  useFrame(() => {
    const time = shared.uTime.value
    ways.forEach(({ kind, line, sloop }, i) => {
      const { at, turn } = sail(time + HEAD_START + i * 31, line.length)
      const place = line.placeAt(at, 6)
      const y = WATER_Y + 0.03 * Math.sin(time * 1.1 + i)
      const heading = place.turn - Math.PI / 2 + turn
      sailing.current[i].position.set(place.x, y, place.z)
      sailing.current[i].rotation.y = heading
      if (kind === 'sloop')
        Object.assign(cabins[TRAMS * 3 + sloop] ?? {}, {
          x: place.x,
          y: y + SLOOP_FLOOR,
          z: place.z,
          turn: heading
        })
    })
  })

  return (
    <>
      {parked.flatMap(({ key, places, parts }) =>
        parts.map(([name, geometry]) => (
          <Instances
            key={key + name}
            places={places}
            geometry={geometry}
            material={materials[name]}
            reach={130}
          />
        ))
      )}
      {ways.map(({ kind }, i) => (
        <group key={i} ref={group => (sailing.current[i] = group)}>
          {shapes[kind].map(([name, geometry]) => (
            <mesh
              key={name}
              geometry={geometry}
              material={materials[name]}
              castShadow
              receiveShadow
            />
          ))}
        </group>
      ))}
    </>
  )
}
