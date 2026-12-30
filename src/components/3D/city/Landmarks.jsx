import { useMemo } from 'react'
import { BufferAttribute, BufferGeometry } from 'three'
import { getCity } from '../ride/map'
import { signUvs, useCityMaterials } from './materials'
import { buildWallSigns } from './realShops'

/** Texture coordinates in metres: along a wall and up, or flat on a roof. */
function findUvs(positions, normals) {
  const uvs = new Float32Array((positions.length / 3) * 2)
  for (let i = 0; i < uvs.length / 2; i++) {
    const [x, y, z] = positions.subarray(i * 3, i * 3 + 3)
    const [nx, , nz] = normals.subarray(i * 3, i * 3 + 3)
    const level = Math.hypot(nx, nz)
    const isWall = level > 12
    uvs[i * 2] = (isWall ? (x * nz - z * nx) / level : x) / 100
    uvs[i * 2 + 1] = (isWall ? (y * 127) / level : z) / 100
  }
  return uvs
}

function toGeometry({ positions, normals, colors, indices }) {
  const { palette } = getCity()
  const tints = new Float32Array(colors.length * 3)
  colors.forEach((number, i) => tints.set(palette[number], i * 3))
  const geometry = new BufferGeometry()
  geometry.setAttribute(
    'position',
    new BufferAttribute(
      Float32Array.from(positions, n => n / 100),
      3
    )
  )
  geometry.setAttribute('normal', new BufferAttribute(normals, 3, true))
  geometry.setAttribute('uv', new BufferAttribute(findUvs(positions, normals), 2))
  geometry.setAttribute('color', new BufferAttribute(tints, 3))
  geometry.setIndex(new BufferAttribute(indices, 1))
  return geometry
}

/** The famous buildings with their real look. `scripts/city-landmarks.mjs` makes them. */
export function Landmarks() {
  const materials = useCityMaterials()
  const models = useMemo(
    () =>
      getCity().models.map(({ parts, ...model }) => ({
        ...model,
        parts: parts.map(part => ({ material: part.material, geometry: toGeometry(part) }))
      })),
    []
  )
  const sign = useMemo(() => {
    const uvs = signUvs('Amsterdam Centraal')
    return new Float32Array([3, 2, 0, 1].flatMap(i => uvs[i]))
  }, [])
  const signs = useMemo(() => Object.entries(buildWallSigns()), [])
  const [x, z, turn] = getCity().stationSign
  return (
    <>
      {models.map(({ name, origin, parts }) => (
        <group key={name} position={[origin[0], 0, origin[1]]}>
          {parts.map(({ material, geometry }) => (
            <mesh
              key={material}
              geometry={geometry}
              material={materials[material]}
              castShadow={material !== 'glass'}
              receiveShadow
            />
          ))}
        </group>
      ))}
      {signs.map(([material, geometry]) => (
        <mesh key={material} geometry={geometry} material={materials[material]} />
      ))}
      <mesh position={[x, 5.6, z]} rotation-y={turn} material={materials.sign}>
        <planeGeometry args={[9, 1.1]}>
          <bufferAttribute attach="attributes-uv" args={[sign, 2]} />
        </planeGeometry>
      </mesh>
    </>
  )
}
