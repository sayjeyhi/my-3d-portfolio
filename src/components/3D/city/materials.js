import { useMemo } from 'react'
import { useTexture } from '@react-three/drei/core/useTexture'
import {
  CanvasTexture,
  Color,
  DoubleSide,
  MeshStandardMaterial,
  RepeatWrapping,
  ShaderChunk,
  sRGBEncoding,
  Vector3
} from 'three'
import { STOPS } from '../ride/map'

/** Poly Haven textures: [file, size in metres, mean colour, share of its own hue, roughness, normal scale, stones]. */
const TEXTURED = {
  brick: ['red_brick', 1.4, [0.282, 0.138, 0.084], 0.3, 0.92, 0.8],
  street: ['herringbone_pavement', 1.7, [0.108, 0.079, 0.052], 0.4, 0.86, 0.9, [7, 22]],
  pavement: ['concrete_pavement', 1.5, [0.22, 0.179, 0.136], 0.4, 0.9, 0.7, [3, 3]],
  asphalt: ['asphalt_02', 3, [0.107, 0.105, 0.093], 0.5, 0.93, 0.8, [16, 16]],
  roof: ['clay_roof_tiles_02', 2.5, [0.315, 0.084, 0.023], 0.1, 0.8, 1],
  bark: ['bark_brown_02', 1, [0.127, 0.102, 0.06], 0.6, 0.95, 1]
}
const FILES = Object.values(TEXTURED).flatMap(([name]) =>
  ['color', 'normal'].map(kind => `/textures/${name}_${kind}.webp`)
)

/** Strength of the light from the sky. It keeps detail in the shade. */
const SKYLIGHT = 1.75

/**
 * Reads a ground texture without a visible repeat. Patches of the ground show the texture moved by
 * whole stones, so the joints still fit. `stones` is how often the pattern repeats inside of the texture.
 */
const variedTexture = ([across, down]) => `
  float patchHash(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5); }
  float patchNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(patchHash(i), patchHash(i + vec2(1, 0)), f.x),
      mix(patchHash(i + vec2(0, 1)), patchHash(i + vec2(1, 1)), f.x),
      f.y
    );
  }
  vec2 stoneOffset(float id) {
    const vec2 STONES = vec2(${across}.0, ${down}.0);
    return floor(vec2(patchHash(vec2(id, 1.7)), patchHash(vec2(id, 9.2))) * STONES) / STONES;
  }
  vec4 readVaried(sampler2D source, vec2 uv) {
    float index = patchNoise(uv * 0.7) * 9.0;
    vec2 dx = dFdx(uv), dy = dFdy(uv);
    return mix(
      textureGrad(source, uv + stoneOffset(floor(index)), dx, dy),
      textureGrad(source, uv + stoneOffset(floor(index) + 1.0), dx, dy),
      smoothstep(0.35, 0.65, fract(index))
    );
  }`

/** The colour of the vertices sets the colour, the texture only changes it around its mean. */
function tintByVertex(material, mean, hue, stones) {
  material.onBeforeCompile = shader => {
    shader.uniforms.uMean = { value: new Vector3(...mean) }
    shader.uniforms.uHue = { value: hue }
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uMean;
        uniform float uHue;
        ${stones ? variedTexture(stones) : ''}`
      )
      .replace(
        '#include <map_fragment>',
        `vec3 texel = ${stones ? 'readVaried' : 'texture2D'}(map, vUv).rgb;
        const vec3 light = vec3(0.3, 0.59, 0.11);
        diffuseColor.rgb *= mix(vec3(dot(texel, light) / dot(uMean, light)), texel / uMean, uHue);
        ${
          // Worn and dirty areas of some metres
          stones
            ? 'diffuseColor.rgb *= 0.84 + 0.2 * patchNoise(vUv * 0.23) + 0.12 * patchNoise(vUv * 0.9 + 5.0);'
            : ''
        }`
      )
    if (stones)
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        ShaderChunk.normal_fragment_maps.replaceAll(
          'texture2D( normalMap, vUv )',
          'readVaried( normalMap, vUv )'
        )
      )
  }
  material.customProgramCacheKey = () => `tint-by-vertex-${stones}`
}

/** The first signs belong to the stops, in the same order. */
export const SIGNS = [
  ...Object.values(STOPS).map(({ label }) => label.toUpperCase()),
  'Bakkerij Jansen',
  'De Kaaskamer',
  'Fietsenmaker',
  'Bloemen',
  'Café De Brug',
  'Boekhandel',
  'Koffie & Taart',
  'Antiek',
  'Stroopwafels',
  'Galerie Noord',
  'De Wijnkelder',
  'Kapper',
  'Haring & Zo'
]

function createSigns() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 2048
  const context = canvas.getContext('2d')
  const colors = ['#1d4b3c', '#7a1f1f', '#1f2f4d', '#2b2b2b', '#5b3a1e', '#24483a']
  SIGNS.forEach((name, i) => {
    const stop = Object.values(STOPS)[i]
    context.fillStyle = stop ? stop.color : colors[i % colors.length]
    context.fillRect(0, i * 128, 1024, 128)
    context.strokeStyle = stop ? '#ffffff' : '#d8b56a'
    context.lineWidth = 4
    context.strokeRect(14, i * 128 + 14, 996, 100)
    context.fillStyle = stop ? '#ffffff' : '#f4e3b5'
    context.font = stop ? '800 88px Inter, Arial, sans-serif' : '600 70px Georgia, serif'
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.fillText(name, 512, i * 128 + 67)
  })
  const texture = new CanvasTexture(canvas)
  texture.encoding = sRGBEncoding
  texture.anisotropy = 8
  return texture
}

/** Corners of a sign in the texture of all signs. */
export function signUvs(name) {
  const row = SIGNS.indexOf(name)
  const [low, high] = [1 - (row + 1) / SIGNS.length, 1 - row / SIGNS.length]
  return [
    [0, low],
    [1, low],
    [1, high],
    [0, high]
  ]
}

let materials
/** Materials of the city. All parts share them. */
export function useCityMaterials() {
  const textures = useTexture(FILES)
  return useMemo(() => {
    if (materials) return materials
    materials = {}
    Object.entries(TEXTURED).forEach(([name, [, size, mean, hue, roughness, bump, stones]], i) => {
      const [map, normalMap] = [textures[i * 2], textures[i * 2 + 1]]
      map.encoding = sRGBEncoding
      for (const texture of [map, normalMap]) {
        texture.wrapS = texture.wrapT = RepeatWrapping
        texture.repeat.set(1 / size, 1 / size)
        texture.anisotropy = 8
        texture.needsUpdate = true
      }
      const material = new MeshStandardMaterial({
        vertexColors: true,
        map,
        normalMap,
        roughness,
        envMapIntensity: SKYLIGHT
      })
      material.normalScale.set(bump, bump)
      tintByVertex(material, mean, hue, stones)
      materials[name] = material
    })
    const plain = options =>
      new MeshStandardMaterial({ vertexColors: true, envMapIntensity: SKYLIGHT, ...options })
    const signs = createSigns()
    Object.assign(materials, {
      paint: plain({ roughness: 0.55 }),
      stone: plain({ roughness: 0.85 }),
      metal: plain({ roughness: 0.4, metalness: 0.6 }),
      glass: plain({ roughness: 0.06, metalness: 0.1, envMapIntensity: 1.9 }),
      grass: plain({ roughness: 1 }),
      cloth: plain({ roughness: 0.95, side: DoubleSide }),
      sign: new MeshStandardMaterial({
        map: signs,
        emissiveMap: signs,
        roughness: 0.6,
        emissive: new Color('#ffffff'),
        emissiveIntensity: 0.4
      })
    })
    return materials
  }, [textures])
}
useTexture.preload(FILES)
