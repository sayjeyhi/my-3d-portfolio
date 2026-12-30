import { useMemo } from 'react'
import { getCity, heightAt } from '../ride/map'
import { Instances } from './Instances'
import { createLine } from './lines'
import { useCityMaterials } from './materials'
import { createMesher } from './mesher'
import { CAR } from './traffic'

/** Height of the wire over the rails. The bow on the roof of a tram touches it from below. */
const WIRE = 4.81
/** The cables hang this far over the wire, and end at this height at a wall and at a mast. */
const HANGER = 0.3
const [WALL_END, MAST_END] = [7, 6.2]
const MAST = 6.5
/** Metres between two points of a wire, so it follows the bridges. */
const STEP = 2.5
/** The wheels of a tram are this far from the middle of a car. On a bridge, its bow is as high as both allow. */
const WHEELS = CAR * 0.31
const [DARK, GREY] = ['#1d2022', '#3c4347']

/** The wires over all tracks, and the cables that hold them. */
function buildWires() {
  const { lines, supports } = getCity()
  const mesher = createMesher()
  const { pipe } = mesher.world
  const hung = []
  for (const points of lines) {
    const line = createLine(points)
    const count = Math.ceil(line.length / STEP)
    const wire = Array.from({ length: count + 1 }, (_, i) => {
      const at = (i / count) * line.length
      const [x, z] = line.pointAt(at)
      const [front, back] = [WHEELS, -WHEELS].map(out => heightAt(...line.pointAt(at + out)))
      return [x, (front + back) / 2 + WIRE, z]
    })
    hung.push(...wire)
    pipe('metal', wire, 0.016, DARK, 4)
  }
  for (const [x, z, ...ends] of supports) {
    const far = ([a, , b]) => Math.hypot(a - x, b - z)
    const [, low] = hung.reduce((best, point) => (far(point) < far(best) ? point : best))
    const middle = [x, low + HANGER, z]
    pipe('metal', [[x, low, z], middle], 0.012, DARK, 4)
    for (let i = 0; i < ends.length; i += 3) {
      const [endX, endZ, isMast] = ends.slice(i, i + 3)
      const end = [endX, heightAt(endX, endZ) + (isMast ? MAST_END : WALL_END), endZ]
      // A single mast has a stiff arm
      pipe('metal', [middle, end], ends.length > 3 ? 0.01 : 0.03, ends.length > 3 ? DARK : GREY, 4)
    }
  }
  return mesher.build().metal
}

function buildMast() {
  const mesher = createMesher()
  const { pipe } = mesher.world
  const post = (from, to, radius) =>
    pipe(
      'metal',
      [
        [0, from, 0],
        [0, to, 0]
      ],
      radius,
      GREY,
      10
    )
  post(0, 0.9, 0.13)
  post(0.9, MAST, [0.095, 0.07])
  post(MAST, MAST + 0.1, [0.1, 0.02])
  return mesher.build().metal
}

/** Wires over the rails that give the trams their power. */
export function Wires() {
  const { metal } = useCityMaterials()
  const [wires, mast] = useMemo(() => [buildWires(), buildMast()], [])
  return (
    <>
      <mesh geometry={wires} material={metal} />
      <Instances places={getCity().places.masts} geometry={mast} material={metal} />
    </>
  )
}
