import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { MeshStandardMaterial } from 'three'
import { angleAt, bend, HORIZON, RADIUS, VIEW_END } from '../ride/map'
import { shared } from '../ride/journey'
import { Instances } from './Instances'
import { useCityMaterials } from './materials'
import { createMesher } from './mesher'
import { placeBelt, toRide } from './plan'
import { createRandom } from './random'
import { ROWS as STREET_ROWS } from './streets'

/** Houses further away than this only show from the air. */
export const NEAR = 430
export const WALLS = ['#7a3b2a', '#8a4632', '#5e3328', '#94563c', '#c9bfa9', '#a36a4a', '#6b4a3a']
const MILL = [96, 86]

export function buildSimpleHouse() {
  const mesher = createMesher()
  const { box, quad, face } = mesher.world
  box('stone', [-3.2, -2, -9], [3.2, 11, 0], '#ffffff', 'tb')
  face(
    'stone',
    // A stepped front that is higher than the roof
    [
      [-3.2, 11],
      [3.2, 11],
      [3.2, 11.7],
      [2.3, 11.7],
      [2.3, 12.8],
      [1.45, 12.8],
      [1.45, 13.9],
      [0.65, 13.9],
      [0.65, 15],
      [-0.65, 15],
      [-0.65, 13.9],
      [-1.45, 13.9],
      [-1.45, 12.8],
      [-2.3, 12.8],
      [-2.3, 11.7],
      [-3.2, 11.7]
    ],
    0.12,
    '#ffffff'
  )
  face(
    'stone',
    [
      [-3.2, 11],
      [3.2, 11],
      [0, 14.4]
    ],
    -9,
    '#ffffff',
    true
  )
  // Gutter with a shadow under it, and white stones on the steps
  box('stone', [-3.2, 10.7, 0], [3.2, 11, 0.3], '#ffffff', 'b')
  for (const [from, to, y] of [
    [2.3, 3.2, 11.7],
    [1.45, 2.3, 12.8],
    [0.65, 1.45, 13.9]
  ])
    for (const [x0, x1] of [
      [from, to],
      [-to, -from]
    ])
      box('stone', [x0 - 0.05, y, -0.1], [x1 + 0.05, y + 0.14, 0.2], '#ffffff', 'b')
  quad(
    'stone',
    [
      [3.2, 11, 0.1],
      [3.2, 11, -9],
      [0, 14.5, -9],
      [0, 14.5, 0.1]
    ],
    '#b8a49a'
  )
  quad(
    'stone',
    [
      [-3.2, 11, -9],
      [-3.2, 11, 0.1],
      [0, 14.5, 0.1],
      [0, 14.5, -9]
    ],
    '#b8a49a'
  )
  return mesher.build().stone
}

/** Bricks, windows with white frames, a door and a gutter, painted by the shader on the simple houses. */
export function createSimpleWall() {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vWall; varying vec3 vSide; varying vec3 vLook; varying float vHouse;'
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vWall = position; vSide = normal;
        mat4 place = modelMatrix * instanceMatrix;
        vLook = ((place * vec4(position, 1.0)).xyz - cameraPosition) * mat3(place);
        vHouse = fract(sin(dot(instanceMatrix[3].xz, vec2(12.99, 78.23))) * 43758.5);`
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vWall; varying vec3 vSide; varying vec3 vLook; varying float vHouse;\nfloat isPane = 0.0;'
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        if (vWall.z > 0.13) diffuseColor.rgb = vec3(0.6, 0.57, 0.5);
        else if (abs(vSide.y) < 0.3) {
          float away = length(vViewPosition);
          float fine = smoothstep(70.0, 25.0, away);
          vec2 p = abs(vSide.z) > 0.5 ? vWall.xy : vWall.zy;
          // Rows of bricks and dirt from the rain
          float row = floor(p.y / 0.075);
          vec2 brick = vec2(p.x / 0.22 + 0.5 * mod(row, 2.0), p.y / 0.075);
          float joint = max(step(0.88, fract(brick.x)), step(0.82, fract(brick.y)));
          float tone = fract(sin(dot(floor(brick), vec2(41.3, 289.1))) * 43758.5);
          diffuseColor.rgb *= mix(0.93, (0.8 + 0.35 * tone) * (1.0 + 0.35 * joint), fine);
          diffuseColor.rgb *= 0.82 + 0.18 * smoothstep(0.0, 3.0, p.y);
          if (abs(vSide.z) > 0.5) {
            float count = vHouse > 0.45 ? 3.0 : 2.0;
            float wide = 6.0 / count;
            float x = (fract((p.x + 3.0) / wide) - 0.5) * wide;
            float floorAt = floor((p.y - 0.4) / 3.3), y = p.y - 0.4 - floorAt * 3.3;
            float high = 2.2 - 0.22 * floorAt;
            vec2 edge = vec2(0.56, high * 0.5) - abs(vec2(x, y - 0.55 - high * 0.5));
            float inside = min(edge.x, edge.y);
            bool isRow = p.y > 0.4 && p.y < 10.6 && abs(p.x) < 3.0;
            vec3 white = vec3(0.6, 0.57, 0.5);
            if (isRow && inside > 0.0) {
              // The window lies 22 cm inside the wall, so from the side you see the bricks around it
              vec2 slide = vLook.xy / max(abs(vLook.z), 0.05) * 0.22;
              slide.x *= sign(vSide.z) * -sign(vLook.z) ;
              vec2 deep = vec2(x, y - 0.55 - high * 0.5) + clamp(slide, vec2(-1.2), vec2(1.2));
              vec2 rest = vec2(0.56, high * 0.5) - abs(deep);
              float hidden = min(rest.x, rest.y);
              x = deep.x; y = deep.y + 0.55 + high * 0.5; inside = hidden;
              float bar = min(abs(x), abs(y - 0.55 - high * 0.55));
              isPane = step(0.0, inside) * step(0.08, inside) * step(0.035, bar);
              float room = fract(sin(dot(vec3(floor(p.x / wide), floorAt, vHouse), vec3(12.9, 78.2, 37.7))) * 43758.5);
              // Curtains, a lamp, or a dark room
              vec3 pane = room > 0.8 ? vec3(0.3, 0.29, 0.25) : room > 0.68 ? vec3(0.35, 0.2, 0.08) : vec3(0.02, 0.025, 0.03);
              diffuseColor.rgb = hidden < 0.0 ? diffuseColor.rgb * (rest.y < rest.x && deep.y > 0.0 ? 0.35 : 0.7) : mix(white * (inside < 0.08 ? 1.0 : 0.9), pane, isPane);
              // Shadow of the wall on the frame
              diffuseColor.rgb *= 0.55 + 0.45 * smoothstep(0.0, 0.3, high * 0.5 - deep.y);
            } else if (isRow && inside > -0.09 && y < 0.6) diffuseColor.rgb = white * 0.8;
            // Shadow of the frame and the gutter
            else if (isRow && inside > -0.05) diffuseColor.rgb *= 0.6;
            // The door
            if (floorAt < 1.0 && p.y < 2.9 && abs(p.x - 2.35) < 0.62) {
              isPane = 0.0;
              diffuseColor.rgb = abs(p.x - 2.35) > 0.48 || p.y > 2.72 ? white : p.y > 2.2 ? vec3(0.03) : mix(vec3(0.02, 0.06, 0.045), vec3(0.09, 0.02, 0.02), step(0.5, vHouse));
            }
            if (p.y > 10.72 && p.y < 11.0) diffuseColor.rgb = white * (p.y < 10.8 ? 0.45 : 1.0);
            if (p.y < 0.4) diffuseColor.rgb = vec3(0.2, 0.19, 0.18);
          }
        }`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.08, isPane);'
      )
  }
  material.customProgramCacheKey = () => 'simple-house'
  return material
}

/** Church tower with a blue crown, after the Westertoren. */
function addTower(tools) {
  const { box, pipe } = tools
  const [brick, white] = ['#7d4a38', '#e4dfd2']
  box('brick', [-5, 0, -5], [5, 34, 5], brick, 'b')
  for (const y of [12, 23, 34]) box('stone', [-5.4, y, -5.4], [5.4, y + 0.9, 5.4], white)
  for (let i = 0; i < 4; i++) {
    const wall = tools.at(0, 0, 0, (i * Math.PI) / 2)
    for (const y of [4, 15, 26]) wall.box('stone', [-1.3, y, 5], [1.3, y + 6, 5.12], '#33383d', 'f')
    wall.pipe(
      'metal',
      [
        [0, 31, 5.05],
        [0, 31, 5.35]
      ],
      1.7,
      '#17304f',
      24
    )
    wall.quad(
      'metal',
      [
        [-1.4, 29.6, 5.37],
        [1.4, 29.6, 5.37],
        [1.4, 32.4, 5.37],
        [-1.4, 32.4, 5.37]
      ],
      '#17304f'
    )
    wall.box('metal', [-0.08, 31, 5.38], [0.08, 32.2, 5.42], '#d8b04a')
    wall.box('metal', [0, 30.92, 5.38], [0.85, 31.08, 5.42], '#d8b04a')
  }
  box('stone', [-3.7, 34.9, -3.7], [3.7, 44, 3.7], white)
  box('stone', [-4, 44, -4], [4, 44.7, 4], white)
  box('stone', [-2.7, 44.7, -2.7], [2.7, 51, 2.7], '#5f7f86')
  box('stone', [-3, 51, -3], [3, 51.6, 3], white)
  pipe(
    'stone',
    [
      [0, 51.6, 0],
      [0, 56, 0],
      [0, 60, 0]
    ],
    [2, 1.7, 1.1],
    '#5f7f86',
    8
  )
  pipe(
    'metal',
    [
      [0, 60, 0],
      [0, 61.2, 0],
      [0, 62.4, 0],
      [0, 63.4, 0]
    ],
    [1.2, 1.9, 1.7, 0.3],
    '#2f64b5',
    14
  )
  pipe(
    'metal',
    [
      [0, 63.4, 0],
      [0, 68, 0]
    ],
    0.09,
    '#d8b04a'
  )
}

function addMill(tools) {
  const { pipe, box } = tools
  pipe(
    'brick',
    [
      [0, 0, 0],
      [0, 9, 0]
    ],
    [6, 5.4],
    '#7d4a38',
    8
  )
  pipe(
    'paint',
    [
      [0, 9, 0],
      [0, 9.2, 0],
      [0, 9.4, 0]
    ],
    [8, 8.1, 5.2],
    '#e4dfd2',
    8
  )
  pipe(
    'cloth',
    [
      [0, 9.3, 0],
      [0, 22, 0]
    ],
    [5, 2.9],
    '#5b4a38',
    8
  )
  pipe(
    'cloth',
    [
      [0, 22, 0],
      [0, 24, 0],
      [0, 25.4, 0]
    ],
    [3.2, 2.8, 0.4],
    '#3f3429',
    8
  )
  box('paint', [-0.4, 22.8, 0], [0.4, 23.6, 4.4], '#2a221b')
}

function buildSails() {
  const mesher = createMesher()
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2 + 0.4
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
    const at = (x, y, z) => [x * cos - y * sin, x * sin + y * cos, z]
    mesher.world.pipe('paint', [at(0, 0, 0), at(0, 12, 0)], 0.16, '#5c2320', 5)
    mesher.world.quad(
      'cloth',
      [at(0.1, 2, 0), at(2, 2, 0.2), at(2, 11.8, 0.1), at(0.1, 11.8, 0)],
      '#d9cfb8'
    )
  }
  return mesher.build()
}

/** Everything behind the streets: simple houses, a church, a mill and flat land. */
export function Skyline() {
  const materials = useCityMaterials()
  const sails = useRef()
  const { house, places, solid, mill, wall } = useMemo(() => {
    const [millX, millZ] = bend(...MILL)
    const found = placeBelt()
      .filter(([x, z]) => Math.hypot(x, z) < NEAR && Math.hypot(x - millX, z - millZ) > 15)
      .map(house => toRide(house))
    // The rows of the streets go on in the haze
    const random = createRandom(61)
    for (const [v, turn] of STREET_ROWS) {
      const width = (6.4 * RADIUS) / (RADIUS + v)
      for (let u = VIEW_END + width / 2; u < HORIZON; u += width)
        found.push([u, v, turn, random.between(1, 1.12)], [-u, v, turn, random.between(1, 1.12)])
    }
    const mesher = createMesher()
    addTower(mesher.standing(-34, -49))
    addMill(mesher.standing(...MILL, Math.PI + 0.6))
    return {
      house: buildSimpleHouse(),
      places: found,
      solid: mesher.build(),
      mill: buildSails(),
      wall: createSimpleWall()
    }
  }, [])
  useFrame(() => {
    sails.current.rotation.z = shared.uTime.value * 0.35
  })
  const [x, z] = bend(...MILL)
  return (
    <>
      <Instances
        places={places}
        geometry={house}
        material={wall}
        tints={WALLS}
        castShadow={false}
      />
      {Object.entries(solid).map(([name, geometry]) => (
        <mesh key={name} geometry={geometry} material={materials[name]} />
      ))}
      <group position={[x, 0, z]} rotation-y={angleAt(MILL[0]) + Math.PI + 0.6}>
        <group ref={sails} position={[0, 23.2, 4.6]}>
          {Object.entries(mill).map(([name, geometry]) => (
            <mesh key={name} geometry={geometry} material={materials[name]} />
          ))}
        </group>
      </group>
    </>
  )
}
