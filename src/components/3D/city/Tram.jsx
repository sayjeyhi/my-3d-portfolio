import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { angleAt, bend, HORIZON, RADIUS } from '../ride/map'
import { obstacles } from '../ride/chase'
import { bike, shared } from '../ride/journey'
import { cabins, FLOOR, KINDS, rowsOf, SEATS } from './cabins'
import { useCityMaterials } from './materials'
import { createMesher } from './mesher'
import { TRACKS } from './streets'

const CAR = 7.6
const SPEED = 7
/** Half of the width of the doors. */
const DOOR = 0.8
/** Middles of the circles that keep the camera out of a car. */
const PARTS = [-2.9, -1.45, 0, 1.45, 2.9]

function buildCar(kind) {
  const mesher = createMesher()
  const { box, quad, pipe } = mesher.world
  const half = CAR / 2 - 0.2
  const [white, blue] = ['#eceae4', '#2159a5']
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
      box('paint', [x0, y0, side > 0 ? inner : -outer], [x1, y1, side > 0 ? outer : -inner], color)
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
      wall(middle - 0.008, middle + 0.008, 0.48, 1.15, 1.17, 1.183, '#143a70')
    }
    for (const x of [-DOOR, 0, DOOR]) wall(x - 0.04, x + 0.04, FLOOR, 2.55, 1.13, 1.21, '#2a2e31')
    const glass = mesher.world.at(0, 0, 0, side > 0 ? 0 : Math.PI)
    const ends = side > 0 ? [-half, front] : [-front, half]
    glass.panel('pane', [ends[0] + 0.1, -DOOR, 1.3, 2.55], 1.16, '#ffffff')
    glass.panel('pane', [DOOR, ends[1] - 0.1, 1.3, 2.55], 1.16, '#ffffff')
    glass.panel('pane', [-DOOR, DOOR, FLOOR, 2.55], 1.16, '#ffffff')
  }
  for (const x of rowsOf(kind))
    for (const z of SEATS) {
      box('cloth', [x - 0.24, FLOOR + 0.38, z - 0.2], [x + 0.2, FLOOR + 0.47, z + 0.2], '#27437c')
      box('cloth', [x - 0.3, FLOOR + 0.4, z - 0.2], [x - 0.23, FLOOR + 1.0, z + 0.2], '#2f4f90')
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
    slope(half + 0.05, 0.35, half, 1.25, 0.95, 0.95, 'paint', blue)
    slope(half, 1.25, half - 0.45, 2.75, 0.95, 0.9, 'pane', '#ffffff')
    slope(half - 0.45, 2.75, half - 1, 3.15, 0.9, 1.12, 'paint', white)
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
      quad('paint', flip(cheek), blue)
      quad('paint', flip(cheek).reverse(), '#b9b6ac')
      quad('pane', flip(glass), '#ffffff')
      box(
        'sign',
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

/** Two trams, one on each track. A tram waits when the bike is in front of it. */
export function Trams() {
  const materials = useCityMaterials()
  const cars = useMemo(() => KINDS.map(buildCar), [])
  const groups = useRef([])
  const state = useRef([
    { u: -60, speed: SPEED, direction: 1, v: TRACKS[1] },
    { u: 95, speed: SPEED, direction: -1, v: TRACKS[0] }
  ])

  useEffect(() => {
    obstacles.trams = Array.from({ length: 6 * PARTS.length }, () => ({
      x: 1e6,
      z: 1e6,
      radius: 1.4
    }))
  }, [])

  useFrame((_, delta) => {
    const step = shared.isStill ? 0 : Math.min(delta, 0.1)
    state.current.forEach((tram, i) => {
      const ahead = (bike.u - tram.u) * tram.direction
      const isBlocked = Math.abs(bike.v - tram.v) < 2.2 && ahead > -14 && ahead < 26
      tram.speed +=
        ((isBlocked ? 0 : SPEED) - tram.speed) * (1 - Math.exp(-(isBlocked ? 3 : 0.8) * step))
      tram.u += tram.speed * tram.direction * step
      if (tram.u * tram.direction > HORIZON) tram.u = -HORIZON * tram.direction
      // The street is a wide arc, so a metre on the plan is more than a metre on the ground
      const metre = RADIUS / (RADIUS + tram.v)
      for (let k = 0; k < 3; k++) {
        const group = groups.current[i * 3 + k]
        // Car 0 leads, car 2 looks back
        const u = tram.u + (1 - k) * CAR * metre * tram.direction
        const [x, z] = bend(u, tram.v)
        const looksForward = k < 2 === tram.direction > 0
        group.position.set(x, 0, z)
        PARTS.forEach((offset, n) => {
          const [cx, cz] = bend(u + offset * metre, tram.v)
          Object.assign(obstacles.trams[(i * 3 + k) * PARTS.length + n] ?? {}, { x: cx, z: cz })
        })
        group.rotation.y = angleAt(u) + (looksForward ? 0 : Math.PI)
        Object.assign(cabins[i * 3 + k], { x, z, turn: group.rotation.y })
      }
    })
  })

  return [0, 1].flatMap(i =>
    cars.map((parts, k) => (
      <group key={`${i}${k}`} ref={group => (groups.current[i * 3 + k] = group)}>
        {Object.entries(parts).map(([name, geometry]) => (
          <mesh
            key={name}
            geometry={geometry}
            material={materials[name]}
            castShadow={name !== 'pane'}
            receiveShadow
          />
        ))}
      </group>
    ))
  )
}
