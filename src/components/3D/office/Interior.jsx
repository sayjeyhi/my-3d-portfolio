import { useMemo } from 'react'
import { usePack } from '../city/pack'
import { createMesher } from '../city/mesher'
import { ROOM } from '../room'
import { addFurniture, SIDEBOARD } from './furniture'
import { useOfficeMaterials } from './materials'

const FLOOR = 0.12
const { left, back } = ROOM

/**
 * Models of `models/office/furniture.bin`: [name, material, place, turn, size]. The sideboard is lower and shorter than
 * in its file, so it fits between the armchair and the desk.
 */
const MODELS = [
  ['chair', 'leather', [-1.86, FLOOR, -0.98], 2.3, 0.8],
  ['cabinet', 'panel', [left + 0.24, FLOOR, -2], Math.PI / 2, [0.7, SIDEBOARD / 0.68, 0.84]],
  ['plant', 'leaf', [0.05, FLOOR, -4.0], 2.6, 1.15],
  ['plant', 'leaf', [left + 0.24, FLOOR + SIDEBOARD, -2.62], 0.7, 0.42],
  ['aloe', 'leaf', [-1.62, 0.85, -0.4], 0.4, 0.8],
  ['plant', 'leaf', [-0.1, 0.85, -0.42], 4.4, 0.3],
  ['aloe', 'leaf', [-1.31, 1.592, back + 0.08], 2, 0.6]
]

/** The walls, the furniture and the plants of the office. `addWalls` draws the walls with the same tools. */
export function Interior({ addWalls, opening }) {
  const materials = useOfficeMaterials()
  const { geometries } = usePack('/models/office/furniture.bin')
  const parts = useMemo(() => {
    const mesher = createMesher()
    addWalls(mesher.world)
    addFurniture(mesher.world, FLOOR, opening)
    return mesher.build()
  }, [addWalls, opening])
  return (
    <>
      {Object.entries(parts).map(([name, geometry]) => (
        <mesh key={name} geometry={geometry} material={materials[name]} castShadow receiveShadow />
      ))}
      {MODELS.map(([name, material, place, turn, size]) => (
        <mesh
          key={place.join()}
          geometry={geometries[name]}
          material={materials[material]}
          position={place}
          rotation-y={turn}
          scale={size}
          castShadow
          receiveShadow
        />
      ))}
    </>
  )
}
