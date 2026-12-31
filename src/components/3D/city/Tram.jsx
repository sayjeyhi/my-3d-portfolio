import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { heightAt } from '../ride/map'
import { obstacles } from '../ride/chase'
import { bike, isOutside, journey, shared } from '../ride/journey'
import { updateTrams } from '../ride/sound'
import { cabins, DRIVER, FLOOR, KINDS, rowsOf, SEATS, TRAMS } from './cabins'
import { COLORS, setMovingLights } from './lights'
import { useCityMaterials } from './materials'
import { createMesher } from './mesher'
import { CAR, createTrams, moveTrams } from './traffic'

/** Half of the width of the doors. */
const DOOR = 0.8
/** Middles of the circles that keep the camera out of a car. */
const PARTS = [-2.9, -1.45, 0, 1.45, 2.9]

/** The blue of the trains of NS, and its darker joints. */
const [NS_BLUE, JOINT] = ['#003082', '#001d52']

function buildCar(kind) {
  const mesher = createMesher()
  const { box, quad, pipe } = mesher.world
  const half = CAR / 2 - 0.2
  const [white, blue] = ['#eceae4', NS_BLUE]
  const front = kind === 'front' ? half - 1 : half
  const isFront = kind === 'front'
  // The lower walls and the windows on both sides of the doors
  const sides = [
    [-half, -DOOR],
    [DOOR, front]
  ]
  box('paint', [-half, 0.35, -1.12], [half - (isFront ? 0.9 : 0), FLOOR, 1.12], '#3b3e41')
  box('paint', [-half, 2.75, -1.12], [front, 3.15, 1.12], '#d5d3cc')
  for (const end of isFront ? [-1] : [-1, 1])
    box(
      'paint',
      [end > 0 ? half - 0.05 : -half, 0.35, -1.15],
      [end > 0 ? half : 0.05 - half, 2.75, 1.15],
      '#cfccc2'
    )
  for (const side of [1, -1]) {
    /** A part of the wall, from the inside to the outside. */
    const wall = (x0, x1, y0, y1, inner, outer, color) =>
      box('gloss', [x0, y0, side > 0 ? inner : -outer], [x1, y1, side > 0 ? outer : -inner], color)
    wall(-half, front, 2.55, 2.75, 1.1, 1.2, white)
    // The step under the doors
    wall(-DOOR, DOOR, 0.35, FLOOR, 1.12, 1.19, '#24282b')
    for (const [left, right] of sides) {
      // Dark edge over the wheels, a thin line, and the light inside of the wall
      wall(left, right, 0.3, 0.48, 1.12, 1.19, '#24282b')
      wall(left, right, 0.48, 1.15, 1.12, 1.18, blue)
      wall(left, right, 1.0, 1.06, 1.17, 1.186, '#d9d7d0')
      wall(left, right, 1.15, 1.3, 1.12, 1.2, white)
      wall(left, right, FLOOR, 1.3, 1.07, 1.12, '#b9b6ac')
      const middle = (left + right) / 2
      for (const x of [left + 0.05, middle, right - 0.05])
        wall(x - 0.05, x + 0.05, 1.3, 2.55, 1.1, 1.2, white)
      wall(middle - 0.008, middle + 0.008, 0.48, 1.15, 1.17, 1.183, JOINT)
    }
    for (const x of [-DOOR, 0, DOOR]) wall(x - 0.04, x + 0.04, FLOOR, 2.55, 1.13, 1.21, '#2a2e31')
    const glass = mesher.world.at(0, 0, 0, side > 0 ? 0 : Math.PI)
    const ends = side > 0 ? [-half, front] : [-front, half]
    glass.panel('pane', [ends[0] + 0.1, -DOOR, 1.3, 2.55], 1.16, '#ffffff')
    glass.panel('pane', [DOOR, ends[1] - 0.1, 1.3, 2.55], 1.16, '#ffffff')
    glass.panel('pane', [-DOOR, DOOR, FLOOR, 2.55], 1.16, '#ffffff')
  }
  // Two lines of light under the ceiling
  for (const z of [-0.5, 0.5])
    box('glow', [0.3 - half, 2.72, z - 0.05], [front - 0.3, 2.745, z + 0.05], '#ffe9c9', 'b')
  const seats = rowsOf(kind).flatMap(x => SEATS.map(z => [x, z]))
  if (isFront) seats.push([DRIVER + 0.06, 0])
  for (const [x, z] of seats) {
    box('cloth', [x - 0.24, FLOOR + 0.38, z - 0.2], [x + 0.2, FLOOR + 0.47, z + 0.2], '#0b2f73')
    box('cloth', [x - 0.3, FLOOR + 0.4, z - 0.2], [x - 0.23, FLOOR + 1.0, z + 0.2], '#123c8c')
    box('metal', [x - 0.1, FLOOR, z - 0.03], [x, FLOOR + 0.38, z + 0.03], '#55595c')
  }
  for (const x of [-0.95, 0.95])
    for (const z of [-0.3, 0.3])
      pipe(
        'metal',
        [
          [x, FLOOR, z],
          [x, 2.75, z]
        ],
        0.018,
        '#d9a520'
      )
  if (isFront) {
    // The desk of the driver, the wall behind the driver, and the ceiling of the cabin
    box('paint', [half - 0.55, FLOOR, -0.9], [half - 0.12, 1.24, 0.9], '#2a2e31')
    box('paint', [2.24, FLOOR, -1.07], [2.28, 1.5, 0.45], '#b9b6ac')
    box('paint', [front, 2.73, -0.88], [half - 0.48, 2.75, 0.88], '#cfccc2')
    const slope = (x0, y0, x1, y1, w0, w1, material, color) =>
      quad(
        material,
        [
          [x0, y0, w0],
          [x0, y0, -w0],
          [x1, y1, -w1],
          [x1, y1, w1]
        ],
        color
      )
    slope(half + 0.05, 0.35, half, 1.25, 0.95, 0.95, 'gloss', blue)
    slope(half, 1.25, half - 0.45, 2.75, 0.95, 0.9, 'pane', '#ffffff')
    slope(half - 0.45, 2.75, half - 1, 3.15, 0.9, 1.12, 'gloss', white)
    for (const side of [1, -1]) {
      const cheek = [
        [half - 1, 0.35, 1.18],
        [half + 0.05, 0.35, 0.95],
        [half, 1.25, 0.95],
        [half - 1, 1.25, 1.2]
      ]
      const glass = [
        [half - 1, 1.25, 1.2],
        [half, 1.25, 0.95],
        [half - 0.45, 2.75, 0.9],
        [half - 1, 2.75, 1.2]
      ]
      const flip = corners =>
        side > 0 ? corners : corners.map(([x, y, z]) => [x, y, -z]).reverse()
      quad('gloss', flip(cheek), blue)
      quad('paint', flip(cheek).reverse(), '#b9b6ac')
      quad('pane', flip(glass), '#ffffff')
      box(
        'lamp',
        [half + 0.02, 0.6, side * 0.7 - 0.12],
        [half + 0.07, 0.78, side * 0.7 + 0.12],
        '#ffffff'
      )
    }
  }
  if (kind === 'middle') {
    // Folded bellows to both other cars. They are narrower than the cars and end inside of them,
    // so no two faces share a plane.
    for (const end of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const [x, wide] = [half - 0.04 + i * 0.1, i % 2 ? 1 : 1.07]
        box(
          'cloth',
          [end > 0 ? x : -x - 0.1, 1.95 - 1.3 - wide * 0.2, -wide],
          [end > 0 ? x + 0.1 : -x, 1.95 + 0.75 + (wide - 1), wide],
          i % 2 ? '#1d1f21' : '#2c2f32'
        )
      }
    }
    pipe(
      'metal',
      [
        [-0.9, 3.15, 0],
        [0.5, 3.9, 0],
        [-0.3, 4.75, 0]
      ],
      0.04,
      '#2a2d30'
    )
    pipe(
      'metal',
      [
        [-0.3, 4.75, -0.7],
        [-0.3, 4.75, 0.7]
      ],
      0.04,
      '#2a2d30'
    )
  }
  for (const x of [-half + 1.2, front - 1.2]) {
    for (const z of [-0.72, 0.72])
      pipe(
        'metal',
        [
          [x, 0.32, z - 0.08],
          [x, 0.32, z + 0.08]
        ],
        0.32,
        '#3a3d40',
        14
      )
  }
  return mesher.build()
}

/** Farther than this from `journey.focus` the haze hides a tram. */
const SIGHT = 170

/** The light inside of the cars falls through their windows, and there are lamps at both ends. */
const addTramLights = (add, trams) => {
  for (const { cars } of trams)
    cars.forEach(({ x, z, turn }, k) => {
      if (Math.hypot(x - journey.focus.x, z - journey.focus.z) > SIGHT) return
      const y = heightAt(x, z)
      const [sin, cos] = [Math.sin(turn), Math.cos(turn)]
      for (const along of [-2.2, 0, 2.2])
        add([x + sin * along, y + 2.3, z + cos * along, COLORS.tram, 4.4, 0.8, { day: 0.12 }])
      if (k === 1) return
      const way = k ? -1 : 1
      for (const side of [-0.7, 0.7]) {
        const [lx, lz] = [x + sin * 3.68 * way + cos * side, z + cos * 3.68 * way - sin * side]
        const light = k ? [COLORS.red, 3.5, 0.7] : [COLORS.head, 15, 1.6]
        const facing = k ? turn + Math.PI : turn
        add([
          lx,
          y + 0.7,
          lz,
          ...light,
          { halo: k ? 0.35 : 0.5, turn: facing, cone: 0.6, day: 0.04 }
        ])
      }
    })
}

/** Trams on the real lines. A tram waits when the bike or somebody is in front of it. */
export function Trams() {
  const materials = useCityMaterials()
  const cars = useMemo(() => KINDS.map(buildCar), [])
  const groups = useRef([])
  const trams = useMemo(createTrams, [])

  useEffect(() => {
    obstacles.trams = Array.from({ length: TRAMS * KINDS.length * PARTS.length }, () => ({
      x: 1e6,
      z: 1e6,
      radius: 1.4
    }))
  }, [])

  useEffect(() => setMovingLights('trams', add => addTramLights(add, trams)), [trams])

  useFrame(({ camera }, delta) => {
    const step = shared.isStill ? 0 : Math.min(delta, 0.1)
    const people = [bike, ...obstacles.walkers, ...obstacles.cyclists, ...(obstacles.talkers ?? [])]
    moveTrams(trams, people, obstacles.cars, step)
    trams.forEach((tram, i) =>
      tram.cars.forEach(({ x, z, turn }, k) => {
        const number = i * KINDS.length + k
        const group = groups.current[number]
        const [dx, dz] = [Math.sin(turn), Math.cos(turn)]
        const half = CAR * 0.31
        const [front, back] = [1, -1].map(end => heightAt(x + dx * half * end, z + dz * half * end))
        // Car 2 looks back
        const looksBack = k === 2
        const slope = Math.atan((front - back) / (2 * half)) * (looksBack ? -1 : 1)
        const y = (front + back) / 2
        group.position.set(x, y, z)
        // The model looks to +x
        group.rotation.set(0, turn - Math.PI / 2 + (looksBack ? Math.PI : 0), slope)
        group.visible = Math.hypot(x - journey.focus.x, z - journey.focus.z) < SIGHT
        PARTS.forEach((offset, n) =>
          Object.assign(obstacles.trams[number * PARTS.length + n] ?? {}, {
            x: x + dx * offset,
            z: z + dz * offset,
            turn,
            move: tram.speed
          })
        )
        Object.assign(cabins[number], {
          x,
          y: y + FLOOR,
          z,
          turn: group.rotation.y,
          slope: Math.sin(slope)
        })
      })
    )
    // Trams that stand still for reduced motion are silent
    if (step) updateTrams(trams, camera, isOutside())
  })

  return trams.flatMap((_, i) =>
    cars.map((parts, k) => (
      <group key={`${i}${k}`} ref={group => (groups.current[i * KINDS.length + k] = group)}>
        {Object.entries(parts).map(([name, geometry]) => (
          <mesh
            key={name}
            geometry={geometry}
            material={materials[name === 'lamp' ? (k ? 'redGlow' : 'glow') : name]}
            castShadow={!['pane', 'glow', 'lamp'].includes(name)}
            receiveShadow
          />
        ))}
      </group>
    ))
  )
}
