import { useMemo } from 'react'
import { useTexture } from '@react-three/drei'
import {
  CanvasTexture,
  Color,
  DoubleSide,
  MeshStandardMaterial,
  RepeatWrapping,
  sRGBEncoding,
  Vector3
} from 'three'
import { STOPS } from '../ride/map'

/** Poly Haven textures: [file, size in metres, mean colour, share of its own hue, roughness, normal scale]. */
const TEXTURED = {
  brick: ['red_brick', 1.4, [0.282, 0.138, 0.084], 0.3, 0.92, 0.8],
  street: ['herringbone_pavement', 1.7, [0.108, 0.079, 0.052], 0.4, 0.86, 0.9],
  pavement: ['concrete_pavement', 1.5, [0.22, 0.179, 0.136], 0.4, 0.9, 0.7],
  asphalt: ['asphalt_02', 3, [0.107, 0.105, 0.093], 0.5, 0.93, 0.8],
  roof: ['clay_roof_tiles_02', 2.5, [0.315, 0.084, 0.023], 0.1, 0.8, 1],
  bark: ['bark_brown_02', 1, [0.127, 0.102, 0.06], 0.6, 0.95, 1]
}
const FILES = Object.values(TEXTURED).flatMap(([name]) =>
  ['color', 'normal'].map(kind => `/textures/${name}_${kind}.jpg`)
)

/** Strength of the light from the sky. It keeps detail in the shade. */
const SKYLIGHT = 1.75

/** The colour of the vertices sets the colour, the texture only changes it around its mean. */
function tintByVertex(material, mean, hue) {
  material.onBeforeCompile = shader => {
    shader.uniforms.uMean = { value: new Vector3(...mean) }
    shader.uniforms.uHue = { value: hue }
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uMean;\nuniform float uHue;')
      .replace(
        '#include <map_fragment>',
        `vec3 texel = texture2D(map, vUv).rgb;
        const vec3 light = vec3(0.3, 0.59, 0.11);
        diffuseColor.rgb *= mix(vec3(dot(texel, light) / dot(uMean, light)), texel / uMean, uHue);`
      )
  }
  material.customProgramCacheKey = () => 'tint-by-vertex'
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
    Object.entries(TEXTURED).forEach(([name, [, size, mean, hue, roughness, bump]], i) => {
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
      tintByVertex(material, mean, hue)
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
