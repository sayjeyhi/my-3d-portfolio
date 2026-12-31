import { useEffect, useMemo } from 'react'
import { MeshStandardMaterial } from 'three'
import { frame, getCity, heightAt, isWater, WATER_Y } from '../ride/map'
import { Instances } from './Instances'
import { COLORS, setLights } from './lights'
import { useCityMaterials } from './materials'
import { createMesher } from './mesher'
import { tramLines } from './painter'

const [WALL, KERB, SIDE, IRON] = ['#53443b', '#8b867d', '#6e4234', '#15181a']
/** The stones at the edge of a canal, in metres. */
const EDGE = { width: 0.36, height: 0.14 }
/** From this height a bridge is above the water, so boats go through and there is no wall. */
const OPEN = 0.3
const PART = 1.5

/** Calls `visit` for short parts of the sides of all shapes in the city. The normal looks to `isOut`, and `number` is the
 * place of the shape in the list. */
function eachPart(shapes, isOut, visit) {
  shapes.flat().forEach((ring, number) => {
    for (let i = 0; i + 3 < ring.length; i += 2) {
      const [ax, az, bx, bz] = ring.slice(i, i + 4)
      const length = Math.hypot(bx - ax, bz - az)
      if (length < 0.05) continue
      const count = Math.max(1, Math.round(length / PART))
      const [nx, nz] = [(bz - az) / length, (ax - bx) / length]
      for (let k = 0; k < count; k++) {
        const at = n => [ax + ((bx - ax) * n) / count, az + ((bz - az) * n) / count]
        const [mx, mz] = at(k + 0.5)
        if (!frame.isInside(mx, mz, 1 - frame.margin)) continue
        const [p, q] = [at(k), at(k + 1)]
        const [left, right] = [1, -1].map(side => isOut(mx + nx * side * 0.7, mz + nz * side * 0.7))
        if (left === right) continue
        // Seen from the outside, the part goes from the left to the right
        if (left) visit(q, p, [nx, nz], number)
        else visit(p, q, [-nx, -nz], number)
      }
    }
  })
}

/** Upright rectangle between two places, from `low` to `high` metres above the ground there. */
const upright = ({ quad }, material, [px, pz], [qx, qz], [p0, q0], [p1, q1], color) => {
  const width = Math.hypot(qx - px, qz - pz)
  const along = px + pz
  quad(
    material,
    [
      [px, p0, pz],
      [qx, q0, qz],
      [qx, q1, qz],
      [px, p1, pz]
    ],
    color,
    [
      [along, p0],
      [along + width, q0],
      [along + width, q1],
      [along, p1]
    ]
  )
}
const flat = ({ quad }, material, corners, color) =>
  quad(
    material,
    corners,
    color,
    corners.map(([x, , z]) => [x, -z])
  )

/** Builds the walls and the bridges. Returns the lights of the bulbs that hang along the bridges. */
function buildWalls(tools) {
  const { water, bridges } = getCity()
  const move = ([x, z], [nx, nz], way) => [x + nx * way, z + nz * way]
  const lift = ([x, z], y) => [x, y, z]
  eachPart(water, isWater, (p, q, normal) => {
    if (heightAt((p[0] + q[0]) / 2, (p[1] + q[1]) / 2) > OPEN) return
    const { width, height } = EDGE
    const [bottom, top] = [WATER_Y - 1.5, height]
    upright(tools, 'brick', p, q, [bottom, bottom], [-0.2, -0.2], WALL)
    const [p1, q1] = [p, q].map(place => move(place, normal, 0.05))
    const [p2, q2] = [p, q].map(place => move(place, normal, -width))
    upright(tools, 'stone', p1, q1, [-0.2, -0.2], [top, top], KERB)
    upright(tools, 'stone', q2, p2, [-0.02, -0.02], [top, top], KERB)
    flat(tools, 'stone', [lift(p1, top), lift(q1, top), lift(q2, top), lift(p2, top)], KERB)
  })
  const [done, bulbs] = [[], []]
  eachPart(bridges, isWater, (p, q, normal, number) => {
    // Two outlines of one bridge can lie next to each other. The first one has the railing.
    const middle = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, number]
    if (done.some(([x, z, n]) => n !== middle[2] && Math.hypot(x - middle[0], z - middle[1]) < 1))
      return
    done.push(middle)
    const [a, b] = [p, q].map(([x, z]) =>
      Math.max(heightAt(x, z), heightAt(x - normal[0] * 0.8, z - normal[1] * 0.8))
    )
    // Two sides of the wall, because you see the inner one from the other quay
    upright(tools, 'brick', p, q, [a - 0.75, b - 0.75], [a, b], SIDE)
    upright(tools, 'brick', q, p, [b - 0.75, a - 0.75], [b, a], SIDE)
    const [p1, q1] = [p, q].map(place => move(place, normal, 0.06))
    const [p2, q2] = [p, q].map(place => move(place, normal, -0.2))
    upright(tools, 'stone', p1, q1, [a - 0.2, b - 0.2], [a + 0.1, b + 0.1], KERB)
    upright(tools, 'stone', q2, p2, [b - 0.02, a - 0.02], [b + 0.1, a + 0.1], KERB)
    flat(
      tools,
      'stone',
      [lift(p1, a + 0.1), lift(q1, b + 0.1), lift(q2, b + 0.1), lift(p2, a + 0.1)],
      KERB
    )
    const [p3, q3] = [p, q].map(place => move(place, normal, -0.07))
    for (const [height, radius] of [
      [0.5, 0.014],
      [0.8, 0.014],
      [1.1, 0.032]
    ])
      tools.pipe('metal', [lift(p3, a + height), lift(q3, b + height)], radius, IRON, 4)
    tools.pipe('metal', [lift(p3, a + 0.08), lift(p3, a + 1.1)], 0.028, IRON, 4)
    // Bulbs in a line along the side, as on the canals of Amsterdam
    for (const share of [0.17, 0.5, 0.83]) {
      const [x, z] = move(
        p.map((value, i) => value + (q[i] - value) * share),
        normal,
        0.1
      )
      const y = a + (b - a) * share - 0.3
      tools.pipe(
        'glow',
        [
          [x, y - 0.045, z],
          [x, y, z],
          [x, y + 0.045, z]
        ],
        [0.012, 0.045, 0.012],
        '#ffd9a0',
        6
      )
      const isMiddle = share === 0.5
      bulbs.push([
        ...[x, y, z, COLORS.shop, isMiddle ? 3.4 : 0.6, isMiddle ? 0.8 : 0.1],
        { halo: 0.34, day: 0.04 }
      ])
    }
  })
  return bulbs
}

/** Steel rails with a dark groove, a little above the street. */
function buildRails(tools) {
  for (const { points } of tramLines())
    for (let i = 0; i + 3 < points.length; i += 2) {
      const [ax, az, bx, bz] = points.slice(i, i + 4)
      const length = Math.hypot(bx - ax, bz - az)
      if (length < 0.05) continue
      const [nx, nz] = [(bz - az) / length, (ax - bx) / length]
      const count = Math.ceil(length / 3)
      for (let k = 0; k < count; k++) {
        const at = (n, side, y) => {
          const [x, z] = [ax + ((bx - ax) * n) / count, az + ((bz - az) * n) / count]
          return [x + nx * side, heightAt(x, z) + y, z + nz * side]
        }
        for (const rail of [-0.72, 0.72]) {
          const strip = (from, to, y, material, color) =>
            flat(
              tools,
              material,
              [at(k, from, y), at(k + 1, from, y), at(k + 1, to, y), at(k, to, y)],
              color
            )
          strip(rail - 0.035, rail + 0.035, 0.012, 'rail', '#bcbfc1')
          strip(rail + 0.035, rail + 0.085, 0.01, 'stone', '#17181a')
        }
      }
    }
}

/** Iron posts of Amsterdam, and red and white boards between them where the map ends. */
function buildPosts() {
  const [post, board] = [createMesher(), createMesher()]
  post.world.pipe(
    'post',
    [
      [0, 0, 0],
      [0, 0.78, 0],
      [0, 0.86, 0],
      [0, 0.95, 0],
      [0, 0.96, 0]
    ],
    [0.085, 0.07, 0.085, 0.04, 0],
    '#5a2320',
    8
  )
  for (let i = 0; i < 6; i++)
    board.world.box(
      'post',
      [(i - 3) * 0.2, 0.5, -0.025],
      [(i - 2) * 0.2, 0.72, 0.025],
      i % 2 ? '#f1ede4' : '#c8402f'
    )
  return [post.build().post, board.build().post]
}

/** The walls of the canals, the sides of the bridges, the rails and the fences. */
export function Quays() {
  const materials = useCityMaterials()
  const [solid, shapes, paint, places, bulbs] = useMemo(() => {
    const mesher = createMesher()
    const bulbs = buildWalls(mesher.world)
    buildRails(mesher.world)
    const { posts } = getCity()
    const pick = isBoard =>
      posts.filter(post => Boolean(post[3]) === isBoard).map(([x, z, turn]) => [x, z, turn, 1])
    return [
      Object.entries(mesher.build()),
      buildPosts(),
      new MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }),
      [pick(false), pick(true)],
      bulbs
    ]
  }, [])
  useEffect(() => setLights('bridges', bulbs), [bulbs])
  return (
    <>
      {solid.map(([name, geometry]) => (
        <mesh
          key={name}
          geometry={geometry}
          material={materials[name]}
          castShadow={name !== 'rail'}
          receiveShadow
        />
      ))}
      {shapes.map((geometry, i) => (
        <Instances key={i} places={places[i]} geometry={geometry} material={paint} />
      ))}
    </>
  )
}
