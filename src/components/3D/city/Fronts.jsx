import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Group, Mesh } from 'three'
import { isTouchDevice } from '@/loading'
import { bike, journey } from '../ride/journey'
import { buildNext, createSquares } from './frontModel'
import { setLights } from './lights'
import { useCityMaterials } from './materials'

/** Metres from the bike or from `journey.focus` to the squares with fronts. Squares farther than `far` go out of the memory. */
const REACH = isTouchDevice ? { near: 90, far: 130 } : { near: 140, far: 200 }
/** Metres around the first place of the bike in which the fronts are there before the city shows. */
const FIRST = 60
/** Milliseconds of each frame for the building of fronts. */
const BUDGET = 5

/** Houses and shops with details on the real walls. A few new ones come in each frame, the closest first. */
export function Fronts() {
  const materials = useCityMaterials()
  const group = useRef()
  const squares = useMemo(createSquares, [])

  const show = (square, parts) => {
    square.group = new Group()
    for (const [name, geometry] of parts) {
      const mesh = new Mesh(geometry, materials[name])
      mesh.castShadow = name !== 'glow'
      mesh.receiveShadow = true
      square.group.add(mesh)
    }
    group.current.add(square.group)
    square.switchOff = setLights(`front-${square.key}`, square.lamps)
  }
  // The house of the office keeps its fronts while the dive is at the station
  const distanceTo = ({ x, z }) =>
    Math.min(...[bike, journey.focus].map(place => Math.hypot(x - place.x, z - place.z)))
  /** Builds until the time is over. Returns false when there was nothing to do. */
  const build = (reach, budget) => {
    const start = performance.now()
    while (performance.now() - start < budget) {
      const [next] = squares
        .filter(square => !square.group && distanceTo(square) < reach)
        .sort((a, b) => distanceTo(a) - distanceTo(b))
      if (!next) return false
      let parts = null
      while (!parts && performance.now() - start < budget) parts = buildNext(next)
      if (parts) show(next, parts)
    }
    return true
  }

  useFrame(() => {
    for (const square of squares) {
      if (!square.group || distanceTo(square) < REACH.far) continue
      for (const { geometry } of square.group.children) geometry.dispose()
      group.current.remove(square.group)
      square.switchOff()
      square.group = null
    }
    build(REACH.near, BUDGET)
  })
  return (
    <group
      ref={found => {
        if (!found || group.current) return
        group.current = found
        build(FIRST, Infinity)
      }}
    />
  )
}
