import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  DataTexture,
  IcosahedronGeometry,
  LinearFilter,
  InstancedMesh,
  MeshStandardMaterial,
  Object3D,
  RingGeometry
} from 'three'
import { journey } from '../ride/journey'
import { frame } from '../ride/map'
import { Instances } from './Instances'
import { createMesher } from './mesher'
import { bakeTown, PLAN_SHADER, placeBelt, placeDistricts, TOWN_MAP } from './plan'
import { createRandom } from './random'
import { buildSimpleHouse, WALLS } from './Skyline'

/** The city and its fields, seen from the air. It gives the dive one world from space to the front door. */
export const FIELDS = 2500
const PLANET = { radius: 8000, top: -12 }

const [HALF_A, HALF_B] = frame.half.map(value => value + frame.margin)

/** Height of the land. Under the real map it is flat, the land around it follows the globe. */
export function landAt(x, z) {
  const globe = PLANET.top + 7 - (PLANET.radius - Math.sqrt(PLANET.radius ** 2 - x * x - z * z))
  const [a, b] = frame.toFrame(x, z)
  const away = Math.hypot(Math.max(0, Math.abs(a) - HALF_A), Math.max(0, Math.abs(b) - HALF_B))
  const t = Math.min(1, away / 900)
  return -1.8 + (globe + 1.8) * t * t * (3 - 2 * t)
}

function createLand(townMap) {
  const geometry = new RingGeometry(0.1, FIELDS, 256, 96).rotateX(-Math.PI / 2)
  const { position } = geometry.attributes
  for (let i = 0; i < position.count; i++)
    position.setY(i, landAt(position.getX(i), position.getZ(i)))
  geometry.computeVertexNormals()
  const material = new MeshStandardMaterial({ roughness: 0.95, transparent: true })
  material.onBeforeCompile = shader => {
    shader.uniforms.uTown = { value: townMap }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vPlace;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlace = position.xz;')
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec2 vPlace;
        uniform sampler2D uTown;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
        }
        ${PLAN_SHADER}`
      )
      .replace(
        '#include <color_fragment>',
        `// The real map lies here
        vec2 fromMiddle = vPlace - vec2(${frame.center.map(value => value.toFixed(2))});
        vec2 inFrame = abs(vec2(
          dot(fromMiddle, vec2(${Math.cos(frame.turn).toFixed(5)}, ${Math.sin(frame.turn).toFixed(
            5
          )})),
          dot(fromMiddle, vec2(${(-Math.sin(frame.turn)).toFixed(5)}, ${Math.cos(
            frame.turn
          ).toFixed(5)}))
        ));
        if (inFrame.x < ${(HALF_A - 1).toFixed(1)} && inFrame.y < ${(HALF_B - 1).toFixed(
          1
        )}) discard;
        float far = length(vPlace);
        vec2 dam = toDam(vPlace);
        const vec3 WATER = vec3(0.045, 0.115, 0.145);
        const vec3 GREEN = vec3(0.105, 0.17, 0.05);
        // Streets of brick with gardens behind the houses
        vec3 town = mix(vec3(0.17, 0.125, 0.1), vec3(0.24, 0.2, 0.165), noise(vPlace * 0.09));
        town = mix(town, GREEN * 0.9, 0.6 * smoothstep(0.55, 0.75, noise(vPlace * 0.05 + 7.0)));
        // Fields with ditches between them
        vec2 field = vec2(dot(vPlace, vec2(0.92, 0.39)) / 150.0, dot(vPlace, vec2(-0.39, 0.92)) / 46.0);
        vec3 land = mix(GREEN, vec3(0.2, 0.235, 0.075), hash(floor(field)));
        land = mix(land, vec3(0.27, 0.22, 0.1), step(0.86, hash(floor(field) + 4.0)));
        vec2 edge = min(fract(field), 1.0 - fract(field)) * vec2(150.0, 46.0);
        land = mix(WATER * 1.6, land, smoothstep(1.2, 2.6, min(edge.x, edge.y)));
        // Hedges along the ditches, and a farm lane on some of the long field edges
        land = mix(land, GREEN * 0.55, 0.8 * (1.0 - smoothstep(2.4, 4.2, min(edge.x, edge.y))) * smoothstep(1.2, 2.6, min(edge.x, edge.y)));
        float lane = step(0.55, hash(vec2(floor(field.x + 0.5), 5.0))) * (1.0 - smoothstep(1.6, 2.4, abs(field.x - floor(field.x + 0.5)) * 150.0));
        land = mix(land, vec3(0.2, 0.18, 0.14), lane);
        // The map of the town says where the houses and the roads are. Noise breaks up its soft edge.
        vec4 plan = texture2D(uTown, (vPlace + ${TOWN_MAP.extent}.0) / ${2 * TOWN_MAP.extent}.0);
        float built = smoothstep(0.42, 0.58, plan.r + 0.22 * (noise(vPlace * 0.045) - 0.5));
        vec3 color = mix(land, town, built);
        // A strip of grass where the gardens meet the fields
        color = mix(color, GREEN * 1.1, 0.7 * (1.0 - smoothstep(0.0, 0.2, abs(plan.r - 0.4))) * (1.0 - built));
        color = mix(color, vec3(0.11, 0.11, 0.12), smoothstep(0.35, 0.7, plan.g));
        color = mix(GREEN * (0.9 + 0.35 * noise(vPlace * 0.06)), color, smoothstep(0.0, 5.0, parkGap(dam)));
        color = mix(WATER, color, smoothstep(-0.8, 0.8, waterGap(dam)));
        // The fields end in patches, so the edge is not a circle
        float patches = far + 260.0 * (hash(floor(field) + 9.0) - 0.5) + 500.0 * (noise(vPlace * 0.004) - 0.5);
        diffuseColor = vec4(color, (1.0 - smoothstep(2080.0, 2120.0, patches)) * (1.0 - smoothstep(${
          FIELDS * 0.9
        }.0, ${FIELDS}.0, far)));`
      )
  }
  return [geometry, material]
}

const BRICKS = ['#9a5a44', '#7d4536', '#b0745a', '#c9b79c', '#6d4a40', '#a4654b', '#d8cbb2']
const ROOFS = ['#7a4a3c', '#5f4a46', '#8f5641', '#4f4b4d']

/** Block of 39 x 20 metres: two rows of canal houses, back to back. The fronts look to -z and +z. */
function buildTerrace(seed) {
  const random = createRandom(seed)
  const mesher = createMesher()
  for (const row of [mesher.world, mesher.world.at(0, 0, 0, Math.PI)]) {
    for (let i = 0; i < 6; i++) {
      const [left, right] = [-19.5 + i * 6.5, -13 + i * 6.5]
      const middle = (left + right) / 2
      const height = random.between(9.5, 13.5)
      const top = height + random.between(2.6, 3.8)
      const [brick, roof] = [random.pick(BRICKS), random.pick(ROOFS)]
      const depth = random.between(8.6, 10)
      row.box('stone', [left, -2, 0.4], [right, height, depth], brick, 'tb')
      row.face(
        'stone',
        [
          [left, height],
          [right, height],
          [middle + 0.9, top],
          [middle - 0.9, top]
        ],
        depth,
        '#ddd3c0'
      )
      row.quad(
        'stone',
        [
          [right, height, depth],
          [right, height, 0],
          [middle, top, 0],
          [middle, top, depth]
        ],
        roof
      )
      row.quad(
        'stone',
        [
          [left, height, 0],
          [left, height, depth],
          [middle, top, depth],
          [middle, top, 0]
        ],
        roof
      )
      for (const y of [1.2, 4.6, 7.4])
        row.panel('stone', [left + 1, right - 1, y, y + 1.7], depth + 0.05, '#3f454c')
    }
  }
  return mesher.build().stone
}

const VARIANTS = 3
const dummy = new Object3D()

export function FarCity() {
  const city = useRef()
  const [land, meshes, belt] = useMemo(() => {
    const { blocks, trees } = placeDistricts()
    const houses = placeBelt()
    const townMap = new DataTexture(bakeTown(blocks, houses), TOWN_MAP.size, TOWN_MAP.size)
    townMap.magFilter = LinearFilter
    townMap.minFilter = LinearFilter
    townMap.needsUpdate = true
    const wall = new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })
    const leaves = new MeshStandardMaterial({ color: '#5d7f3a', roughness: 1, flatShading: true })
    const place = (geometry, material, places, set) => {
      const mesh = new InstancedMesh(geometry, material, places.length)
      places.forEach((item, i) => {
        set(item, i)
        dummy.updateMatrix()
        mesh.setMatrixAt(i, dummy.matrix)
      })
      mesh.frustumCulled = false
      return mesh
    }
    return [
      createLand(townMap),
      [
        ...Array.from({ length: VARIANTS }, (_, n) =>
          place(
            buildTerrace(n + 3),
            wall,
            blocks.filter((_, i) => i % VARIANTS === n),
            ([x, z, angle, height, length]) => {
              dummy.position.set(x, landAt(x, z) + 1.8, z)
              dummy.rotation.set(0, angle, 0)
              dummy.scale.set(length, height, 1)
            }
          )
        ),
        place(new IcosahedronGeometry(4.2, 0), leaves, trees, ([x, z], i) => {
          dummy.position.set(x, landAt(x, z) + 6, z)
          dummy.rotation.set(i, i * 2, 0)
          dummy.scale.setScalar(0.8 + (i % 7) * 0.07)
        })
      ],
      {
        geometry: buildSimpleHouse(),
        // Not the same material as the blocks: three.js would mix up copies with and without a tint
        material: wall.clone(),
        tints: WALLS,
        places: houses.map(house => [...house, landAt(house[0], house[1]) + 1.8]),
        reach: Infinity
      }
    ]
  }, [])

  useFrame(({ camera }) => {
    city.current.visible = journey.phase === 'dive' && camera.position.y > 88
  })

  return (
    <group ref={city}>
      <mesh geometry={land[0]} material={land[1]} receiveShadow />
      <Instances {...belt} castShadow={false} />
      {meshes.map(mesh => (
        <primitive key={mesh.uuid} object={mesh} />
      ))}
    </group>
  )
}
