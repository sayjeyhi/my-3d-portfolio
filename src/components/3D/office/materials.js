import { useMemo } from 'react'
import { useTexture } from '@react-three/drei/core/useTexture'
import { DoubleSide, sRGBEncoding } from 'three'
import { addGlow, NOISE } from '../city/materials'
import { createMaterial } from '../material'
import { drawBooks } from './books'

/** Lines of the wood, 0 to 1. `p` is in metres, and x is along the board. */
export const GRAIN = `
  float grainOf(vec2 p) {
    float wave = dirtNoise(vec2(p.x * 1.7, p.y * 8.0)) * 5.0;
    float rings = dirtNoise(vec2(p.x * 2.4, p.y * 42.0 + wave));
    float fine = dirtNoise(vec2(p.x * 16.0, p.y * 430.0));
    return rings * 0.62 + fine * 0.38;
  }`

/** Adds code after the colour, and code after the light, to a material with texture coordinates in metres. */
function detail(material, name, { helpers = '', color, light = '' }) {
  material.defines = { ...material.defines, USE_UV: '' }
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${NOISE}${helpers}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${color}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${light}`)
  }
  material.customProgramCacheKey = () => `office-${name}`
  return material
}

const FILES = ['/models/office/furniture.webp', '/models/office/furniture_normal.webp']
let materials
/** Materials of the furniture. Those of the city are for the street, with its dirt and rain. */
export function useOfficeMaterials() {
  const [map, normalMap] = useTexture(FILES)
  return useMemo(() => {
    if (materials) return materials
    map.encoding = sRGBEncoding
    for (const texture of [map, normalMap])
      Object.assign(texture, { flipY: false, anisotropy: 8, needsUpdate: true })
    const plain = options =>
      createMaterial({ vertexColors: true, envMapIntensity: 1.2, ...options })
    const model = options =>
      createMaterial({ map, normalMap, envMapIntensity: 1.2, alphaTest: 0.5, ...options })
    materials = {
      plaster: detail(plain({ roughness: 0.95 }), 'plaster', {
        color: 'diffuseColor.rgb *= 0.97 + 0.05 * dirt(vUv * 2.3);'
      }),
      enamel: plain({ roughness: 0.42 }),
      wood: detail(plain({ roughness: 0.5 }), 'wood', {
        helpers: GRAIN,
        color: 'diffuseColor.rgb *= mix(vec3(0.6, 0.55, 0.5), vec3(1.2), grainOf(vUv));'
      }),
      // Threads that cross, in two tones, and small hairs that take the light at the edge
      fabric: addGlow(
        detail(plain({ roughness: 1, side: DoubleSide }), 'fabric', {
          color: `
          vec2 thread = vUv * 900.0;
          float near = smoothstep(2.6, 0.7, max(fwidth(thread.x), fwidth(thread.y)));
          float weave = sin(thread.x) * sin(thread.y);
          diffuseColor.rgb *= 1.0 + 0.2 * weave * near + 0.22 * (dirtNoise(vUv * vec2(260.0, 90.0)) - 0.5) + 0.12 * (dirt(vUv * 5.0) - 0.5);`,
          light: `
          float hairs = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);
          reflectedLight.directDiffuse *= 1.0 + 0.55 * hairs;
          reflectedLight.indirectDiffuse *= 1.0 + 0.55 * hairs;`
        })
      ),
      metal: plain({ roughness: 0.3, metalness: 0.75, envMapIntensity: 1.6 }),
      vinyl: detail(plain({ roughness: 0.28 }), 'vinyl', {
        color: `
        float groove = length(vUv);
        float inMusic = step(0.055, groove) * step(groove, 0.139);
        diffuseColor.rgb *= 1.0 + inMusic * (0.9 * dirtNoise(vec2(groove * 700.0, 3.0)) - 0.2);`
      }),
      books: createMaterial({ map: drawBooks(), vertexColors: true, roughness: 0.68 }),
      leather: model({ roughness: 0.42 }),
      panel: model({ roughness: 0.55 }),
      leaf: model({ roughness: 0.6, side: DoubleSide })
    }
    return materials
  }, [map, normalMap])
}
useTexture.preload(FILES)
