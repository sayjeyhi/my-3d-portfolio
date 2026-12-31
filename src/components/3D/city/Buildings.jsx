import { useMemo } from 'react'
import { BufferAttribute, BufferGeometry, Color, DoubleSide, MeshStandardMaterial } from 'three'
import { getCity } from '../ride/map'
import { BRICKS, PLASTER } from './looks'
import { GLASS_SHINE } from './materials'

const COLORS = [...BRICKS, ...PLASTER].map(hex => new Color(hex).convertSRGBToLinear())
const PALETTE = `const vec3 HOUSE_COLORS[${COLORS.length}] = vec3[](${COLORS.map(
  ({ r, g, b }) => `vec3(${[r, g, b].map(value => value.toFixed(4))})`
)});`
/**
 * Bricks and windows that the shader paints on the walls. `vWindow` counts the windows along a wall, and is less
 * than -1 on a roof, and 0 on a wall without windows. Number 251 is for the parts behind Central Station, and 253 to 255
 * are the Beurs, the Oude Kerk and the Nieuwe Kerk. `Landmarks` has the station, the palace and the buildings at the Dam.
 */
const COLOR = `
  float isGlass = 0.0;
  vec3 windowLight = vec3(0.0);
  float pick = fract(vSeed * 0.61803 + 0.13);
  float landmark = vSeed > 250.5 ? vSeed - 250.0 : 0.0;
  if (vWindow < -1.0) {
    float upright = abs(normalize(cross(dFdx(vPlace), dFdy(vPlace))).y);
    vec3 tiles = mix(vec3(0.2, 0.08, 0.05), vec3(0.085, 0.087, 0.095), step(0.5, pick));
    if (landmark > 0.5) tiles = vec3(0.045, 0.047, 0.052);
    float rows = smoothstep(0.3, 0.5, abs(fract(vPlace.y / 0.3) - 0.5)) * (1.0 - smoothstep(0.2, 0.6, fwidth(vPlace.y) / 0.3));
    // The middle of a block is only visible from the air: low roofs with gardens between them
    vec2 part = vPlace.xz / vec2(11.0, 7.0);
    float use = fract(sin(dot(floor(part), vec2(12.99, 78.23))) * 43758.5);
    vec3 middle = use < 0.3 ? vec3(0.085, 0.11, 0.05) : use < 0.65 ? vec3(0.17, 0.095, 0.07) : vec3(0.15, 0.125, 0.105);
    middle = mix(middle, vec3(0.16, 0.112, 0.078), smoothstep(0.35, 1.0, max(fwidth(part.x), fwidth(part.y))));
    vec3 flatRoof = landmark > 0.5 ? vec3(0.12, 0.12, 0.123) : middle;
    diffuseColor.rgb = upright > 0.97 ? flatRoof * (0.85 + 0.3 * pick) : tiles * (1.0 - 0.3 * rows);
  } else {
    vec3 brick = HOUSE_COLORS[int(mod(floor(vSeed + 0.5), float(${COLORS.length})))];
    vec3 stone = vec3(0.55, 0.52, 0.45);
    float story = vPlace.y < 3.6 ? 3.6 : 3.0;
    vec2 glassHalf = vec2(0.27, 0.31);
    if (landmark > 3.5) {
      // A church has high windows of glass in lead
      brick = landmark < 4.5 ? vec3(0.24, 0.17, 0.12) : vec3(0.2, 0.14, 0.1);
      story = 9.0;
      glassHalf = vec2(0.3, 0.36);
    } else if (landmark > 2.5) brick = vec3(0.3, 0.11, 0.055);
    else if (landmark > 0.5) brick = vec3(0.27, 0.085, 0.045);
    vec2 at = vec2(vWindow, story < 3.1 ? (vPlace.y - 3.6) / story : vPlace.y / story);
    vec2 blur = max(vec2(fwidth(vWindow), fwidth(vPlace.y) / story), vec2(0.004));
    vec2 local = abs(fract(at) - vec2(0.5, 0.52));
    vec2 rim = smoothstep(glassHalf + 0.045 + blur, glassHalf + 0.045 - blur, local);
    vec2 glass = smoothstep(glassHalf + blur, glassHalf - blur, local);
    // White bars in the glass
    vec2 bars = smoothstep(vec2(0.012, 0.01) + blur, vec2(0.012, 0.01), abs(fract(at) - vec2(0.5, 0.56)));
    float detail = 1.0 - smoothstep(0.25, 0.7, max(blur.x, blur.y));
    float rows = smoothstep(0.35, 0.5, abs(fract(vPlace.y / 0.075) - 0.5)) * (1.0 - smoothstep(0.2, 0.6, fwidth(vPlace.y) / 0.075));
    brick *= 1.0 - rows * 0.3;
    vec3 wall = mix(brick, stone, rim.x * rim.y);
    float luck = fract(sin(dot(floor(at) + vSeed, vec2(12.99, 78.23))) * 43758.5);
    vec3 pane = mix(vec3(0.03, 0.04, 0.05), vec3(0.5, 0.33, 0.15), step(0.84, luck));
    float night = uSkyLight.w, isLit = step(mix(0.84, 0.5, night), luck);
    wall = mix(wall, mix(pane, stone, max(bars.x, bars.y)), glass.x * glass.y);
    isGlass = detail * glass.x * glass.y * (1.0 - max(bars.x, bars.y));
    // Lamps behind the windows. From far away only their mean light is left.
    vec3 lampColor = mix(vec3(1.0, 0.5, 0.18), vec3(1.0, 0.76, 0.46), fract(luck * 37.0));
    windowLight = lampColor * night * (landmark > 0.5 ? 0.45 : 1.0) * (0.35 + 0.65 * fract(luck * 91.0)) *
      mix(0.07, isLit * isGlass * 0.85, detail);
    diffuseColor.rgb = mix(mix(brick, vec3(0.12, 0.11, 0.1), 0.35), wall, detail);
    // Dirt above the street
    diffuseColor.rgb *= 0.72 + 0.28 * smoothstep(0.0, 1.4, vPlace.y);
  }`

function createMaterial() {
  // Some walls look to the inside
  const material = new MeshStandardMaterial({ flatShading: true, roughness: 0.9, side: DoubleSide })
  material.onBeforeCompile = shader => {
    const varyings = 'varying vec3 vPlace, vLook; varying float vSeed; varying float vWindow;'
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\nattribute float seed; attribute float windowAt; ${varyings}`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vPlace = (modelMatrix * vec4(position, 1.0)).xyz;
        vLook = vPlace - cameraPosition;
        vSeed = seed;
        vWindow = windowAt / 128.0;`
      )
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${varyings}\n${PALETTE}${GLASS_SHINE}`)
      .replace('#include <color_fragment>', COLOR)
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance += windowLight;'
      )
      .replace(
        '#include <output_fragment>',
        `if (isGlass > 0.01) {
          // From the camera the numbers are small, so the direction of the wall has no noise
          vec3 outward = normalize(cross(dFdx(vLook), dFdy(vLook)));
          vec4 shine = shineOf(normalize(vLook), outward, vec2(vPlace.x + vPlace.z, vPlace.y), 0.2);
          outgoingLight = mix(outgoingLight, shine.rgb, shine.a * isGlass);
        }
        #include <output_fragment>`
      )
  }
  return material
}

/** The famous buildings, and simple houses for the distance. Close to the bike, `Fronts` builds the real houses around them. */
export function Buildings() {
  const [geometries, material] = useMemo(
    () => [
      getCity().tiles.map(({ positions, seeds, windows, indices }) => {
        const geometry = new BufferGeometry()
        geometry.setAttribute('position', new BufferAttribute(positions, 3))
        geometry.setAttribute('seed', new BufferAttribute(seeds, 1))
        geometry.setAttribute('windowAt', new BufferAttribute(windows, 1))
        geometry.setIndex(new BufferAttribute(indices, 1))
        return geometry
      }),
      createMaterial()
    ],
    []
  )
  return geometries.map((geometry, i) => (
    <mesh
      key={i}
      geometry={geometry}
      material={material}
      scale={getCity().step}
      castShadow
      receiveShadow
    />
  ))
}
