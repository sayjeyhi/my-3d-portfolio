import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { MeshStandardMaterial } from 'three'
import { isHigh } from '../ride/journey'
import { Instances } from './Instances'
import { createMesher } from './mesher'
import { placeEdge } from './plan'

const WALLS = ['#7a3b2a', '#8a4632', '#5e3328', '#94563c', '#c9bfa9', '#a36a4a', '#6b4a3a']

function buildSimpleHouse() {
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
function createSimpleWall() {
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
        '#include <common>\nvarying vec3 vWall; varying vec3 vSide; varying vec3 vLook; varying float vHouse;\nfloat isPane = 0.0, lamp = 0.0;'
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
              lamp = isPane * step(mix(0.8, 0.5, uSkyLight.w), room) * uSkyLight.w * (0.35 + 0.65 * fract(room * 57.0));
              // Shadow of the wall on the frame
              diffuseColor.rgb *= 0.55 + 0.45 * smoothstep(0.0, 0.3, high * 0.5 - deep.y);
            } else if (isRow && inside > -0.09 && y < 0.6) diffuseColor.rgb = white * 0.8;
            // Shadow of the frame and the gutter
            else if (isRow && inside > -0.05) diffuseColor.rgb *= 0.6;
            // The door
            if (floorAt < 1.0 && p.y < 2.9 && abs(p.x - 2.35) < 0.62) {
              isPane = lamp = 0.0;
              diffuseColor.rgb = abs(p.x - 2.35) > 0.48 || p.y > 2.72 ? white : p.y > 2.2 ? vec3(0.03) : mix(vec3(0.02, 0.06, 0.045), vec3(0.09, 0.02, 0.02), step(0.5, vHouse));
            }
            if (p.y > 10.72 && p.y < 11.0) diffuseColor.rgb = white * (p.y < 10.8 ? 0.45 : 1.0);
            if (p.y < 0.4) diffuseColor.rgb = vec3(0.2, 0.19, 0.18);
          }
        }`
      )
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance += lamp * vec3(0.85, 0.5, 0.22);'
      )
      .replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.08, isPane);'
      )
  }
  material.customProgramCacheKey = () => 'simple-house'
  return material
}

/** The houses where the map ends. From the air they would be a line around it, and there the real city goes on. */
export function Skyline() {
  const edge = useRef()
  const [house, places, wall] = useMemo(
    () => [buildSimpleHouse(), placeEdge(), createSimpleWall()],
    []
  )
  useFrame(({ camera }) => {
    edge.current.visible = !isHigh(camera)
  })
  return (
    <group ref={edge}>
      <Instances
        places={places}
        geometry={house}
        material={wall}
        tints={WALLS}
        reach={Infinity}
        castShadow={false}
      />
    </group>
  )
}
