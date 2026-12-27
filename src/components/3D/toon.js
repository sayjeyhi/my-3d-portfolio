import { useMemo } from 'react'
import { DataTexture, MeshToonMaterial, NearestFilter, RedFormat } from 'three'

// Three soft light steps. The darkest one is light enough to keep the daylight look in shadow.
const gradientMap = new DataTexture(new Uint8Array([120, 190, 255]), 3, 1, RedFormat)
gradientMap.minFilter = NearestFilter
gradientMap.magFilter = NearestFilter
gradientMap.needsUpdate = true

/** Cel-shaded material. `pastel` lifts the dark, strong colours of a texture to a soft spring palette. */
export function createToonMaterial({ pastel = false, ...parameters }) {
  const material = new MeshToonMaterial({ gradientMap, ...parameters })
  if (pastel) {
    material.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        diffuseColor.rgb = pow(diffuseColor.rgb, vec3(0.62));
        diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))), diffuseColor.rgb, 0.86);`
      )
    }
    material.customProgramCacheKey = () => 'toon-pastel'
  }
  return material
}

/** Cel-shaded copies of all materials of a GLB, under the same names. */
export function useToonMaterials(source, options) {
  return useMemo(
    () =>
      Object.fromEntries(
        Object.entries(source).map(([name, { color, map, normalMap, side }]) => [
          name,
          createToonMaterial({ name, color, map, normalMap, side, ...options })
        ])
      ),
    // The options are constant for each model
    [source]
  )
}
