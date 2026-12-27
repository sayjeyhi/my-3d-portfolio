import { useMemo } from 'react'
import { MeshStandardMaterial } from 'three'

/** Matte material for the room, the avatar and the planet. */
export const createMaterial = options =>
  new MeshStandardMaterial({ roughness: 0.72, metalness: 0, envMapIntensity: 0.6, ...options })

/** Materials of a GLB in the same style, under the same names. */
export function useModelMaterials(source) {
  return useMemo(
    () =>
      Object.fromEntries(
        Object.entries(source).map(([name, { color, map, normalMap, side }]) => [
          name,
          createMaterial({ name, color, map, normalMap, side })
        ])
      ),
    [source]
  )
}
