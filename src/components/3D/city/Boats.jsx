import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { angleAt, bend, CROSSINGS, END, WATER_Y } from '../ride/map'
import { shared } from '../ride/journey'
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

function addHouseboat(tools, random) {
  const color = random.pick(['#2f4a3c', '#3b3f45', '#6b4a33', '#28405a', '#7a3b32'])
  const { box, panel, pipe } = tools
  box('stone', [-7.5, -0.4, -2], [7.5, 0.6, 2], '#4a4745', 'b')
  box('paint', [-6.6, 0.6, -1.75], [6.2, 2.9, 1.75], color, 'b')
  box('paint', [-6.9, 2.9, -2], [6.5, 3.05, 2], '#d9d4c6')
  for (const side of [0, Math.PI]) {
    const wall = tools.at(0, 0, 0, side)
    for (let x = -5.3; x < 5.5; x += 2.1) {
      wall.box('paint', [x - 0.68, 1.22, 1.75], [x + 0.68, 2.53, 1.79], '#eeeae0', 'f')
      wall.panel('glass', [x - 0.6, x + 0.6, 1.3, 2.45], 1.8, '#1e272c')
      wall.box('paint', [x - 0.6, 1.02, 1.76], [x + 0.6, 1.2, 1.98], '#7b5b3b')
      for (let k = 0; k < 6; k++)
        wall.box(
          'grass',
          [x - 0.55 + k * 0.19, 1.18, 1.8],
          [x - 0.42 + k * 0.19, 1.3 + random.between(0, 0.13), 1.95],
          random.pick(['#4d7a3a', '#c94f5f', '#e6b03c', '#5e8f45', '#d983a5'])
        )
    }
  }
  panel('glass', [-1, 1, 1, 2.4], 1.76, '#1e272c')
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
    for (let k = 0; k < 9; k++)
      box(
        'grass',
        [x - 0.35 + random.between(0, 0.5), 3.4, z - 0.35 + random.between(0, 0.5)],
        [x - 0.1 + random.between(0, 0.4), random.between(3.7, 4.2), z + random.between(0, 0.35)],
        '#4d7a3a'
      )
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

export function Boats() {
  const materials = useCityMaterials()
  const tour = useRef([])
  const [parked, moving] = useMemo(() => {
    const random = createRandom(77)
    const mesher = createMesher()
    for (const [v, turn] of [
      [9.1, 0],
      [19.4, Math.PI]
    ]) {
      let u = -END - 20
      while (u < END + 20) {
        const isHouse = random.chance(0.3)
        const length = isHouse ? 16.5 : 7.4
        const middle = u + length / 2
        if (CROSSINGS.every(crossing => Math.abs(crossing - middle) > length / 2 + 5)) {
          const inward = v < 14 ? 0.7 : -0.7
          const tools = mesher.standing(middle, isHouse ? v + inward : v, turn, WATER_Y)
          isHouse ? addHouseboat(tools, random) : random.chance(0.8) && addSloop(tools, random)
        }
        u += length + random.between(0.4, 4)
      }
    }
    const boat = createMesher()
    addTourBoat(boat.world)
    return [mesher.build(), boat.build()]
  }, [])

  useFrame(() => {
    const time = shared.uTime.value
    tour.current.forEach((group, i) => {
      if (!group) return
      const length = 2 * (END + 40)
      const forward = i === 0
      const way = ((time * 1.9 + i * 130) % length) - length / 2
      const u = forward ? way : -way
      const v = 14.5
      const [x, z] = bend(u, v)
      group.position.set(x, WATER_Y + 0.03 * Math.sin(time * 1.1), z)
      group.rotation.y = angleAt(u) + (forward ? 0 : Math.PI)
    })
  })

  const draw = parts =>
    Object.entries(parts).map(([name, geometry]) => (
      <mesh key={name} geometry={geometry} material={materials[name]} castShadow receiveShadow />
    ))
  return (
    <>
      {draw(parked)}
      <group ref={group => (tour.current[0] = group)}>{draw(moving)}</group>
    </>
  )
}
