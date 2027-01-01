import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { useTexture } from '@react-three/drei/core/useTexture'
import {
  BufferGeometry,
  CanvasTexture,
  Color,
  Float32BufferAttribute,
  Matrix4,
  MeshStandardMaterial,
  Object3D,
  sRGBEncoding
} from 'three'
import { obstacles } from '../ride/chase'
import { bike, isOutside, journey, shared } from '../ride/journey'
import { MAX_DENTS, settle } from '../ride/dents'
import { drive, MIX } from '../ride/drive'
import { traffic } from '../ride/parking'
import { hero } from '../ride/visit'
import { updateCars } from '../ride/sound'
import { heightAt } from '../ride/map'
import { Instances } from './Instances'
import { COLORS, setMovingLights } from './lights'
import { LOOKS, usePack } from './pack'
import { createCars, moveCars, partsOf } from './traffic'

/** The models of scripts/bake-street.mjs, and their one picture. */
const MODELS = '/models/street/cars.bin'
const PICTURE = '/models/street/cars.webp'

/** Vans of shops and builders. */
const VAN_PAINTS = ['#c4c3bd', '#7d8287', '#33506e', '#c9c8c3']
/** Colours of the paint, as many as on a real street: mostly grey, black and white. */
const PAINTS = [
  '#23262b',
  '#8d9196',
  '#c9c8c3',
  '#1f2f4a',
  '#4a4e53',
  '#6b1f1c',
  '#2f4238',
  '#a9a294',
  '#15171a',
  '#51677a'
]
/**
 * The cars, the most usual one first. `plates` has the height and the distance from the middle of the number plates,
 * `lamps` the same for the lights and how far they are to the side.
 */
const KINDS = {
  hatch: {
    text: 'JR-314-D',
    plates: { front: [0.36, 1.99], back: [0.62, 1.98] },
    lamps: [0.66, 0.68]
  },
  sedan: {
    text: 'K-902-TB',
    plates: { front: [0.38, 2.21], back: [0.66, 2.2] },
    lamps: [0.64, 0.62]
  },
  suv: {
    text: 'XV-471-L',
    plates: { front: [0.42, 2.11], back: [0.78, 2.1] },
    lamps: [0.82, 0.66]
  },
  smart: {
    text: '27-KBR-5',
    plates: { front: [0.36, 1.35], back: [0.6, 1.35] },
    lamps: [0.72, 0.58]
  },
  van: {
    text: 'V-846-FX',
    plates: { front: [0.42, 2.56], back: [0.52, 2.56] },
    lamps: [0.78, 0.68]
  }
}
/** Up to this distance in metres a car has all its details. */
const NEAR = 38

/** Yellow Dutch number plates at the front and at the back. */
function createPlates({ front, back }) {
  const geometry = new BufferGeometry()
  const [w, h] = [0.26, 0.055]
  const sides = [
    [1, ...front],
    [-1, ...back]
  ].map(([way, y, out]) =>
    [
      [-w, -h],
      [w, -h],
      [w, h],
      [-w, -h],
      [w, h],
      [-w, h]
    ].map(([x, up]) => ({
      position: [x * way, y + up, way * out],
      normal: [0, 0, way],
      uv: [x > 0 ? 1 : 0, up > 0 ? 1 : 0]
    }))
  )
  for (const [key, size] of [
    ['position', 3],
    ['normal', 3],
    ['uv', 2]
  ])
    geometry.setAttribute(
      key,
      new Float32BufferAttribute(
        sides.flat().flatMap(corner => corner[key]),
        size
      )
    )
  return geometry
}

function createPlatePicture(text) {
  const canvas = document.createElement('canvas')
  ;[canvas.width, canvas.height] = [256, 56]
  const context = canvas.getContext('2d')
  context.fillStyle = '#e9b21c'
  context.fillRect(0, 0, 256, 56)
  context.fillStyle = '#1f4fa8'
  context.fillRect(0, 0, 26, 56)
  context.fillStyle = '#ffffff'
  context.font = '700 15px Arial, sans-serif'
  context.fillText('NL', 3, 48)
  context.fillStyle = '#141414'
  context.font = '700 42px Arial, sans-serif'
  context.textAlign = 'center'
  context.fillText(text, 141, 43)
  const texture = new CanvasTexture(canvas)
  texture.encoding = sRGBEncoding
  return texture
}

const dummy = new Object3D()
/** Metres from `journey.focus` up to which the moving cars are drawn. */
const SIGHT = 130
/** Red of the paint above this value says that the lights of a car are on, see `createBody`. */
const LIGHTS_ON = 4

/** The cars that drive. Returns lists for `Instances`, one for each model. */
function useMovingCars() {
  const [cars, lists, driven] = useMemo(() => {
    const cars = createCars()
    const lists = Object.keys(KINDS).map(() => [])
    cars.forEach((car, i) => {
      const kind = MIX[(i * 4) % MIX.length]
      const paints = kind === 4 ? VAN_PAINTS : PAINTS
      const tint = new Color(paints[(i * 5) % paints.length])
      tint.r += LIGHTS_ON
      Object.assign(car, {
        ...{ matrix: new Matrix4(), tint, kind: Object.values(KINDS)[kind] },
        kindIndex: kind,
        // The driver
        sex: i % 2 ? 'f' : 'm'
      })
      lists[kind].push(car)
    })
    // The car of the visitor: one copy for each model, drawn while `drive` uses that model
    const driven = Object.values(KINDS).map((kind, i) => {
      const tint = new Color(PAINTS[(i * 3 + 1) % PAINTS.length])
      tint.r += LIGHTS_ON
      const entry = { matrix: new Matrix4(), tint, isNear: false, kind, shown: null, index: i }
      lists[i].push(entry)
      return entry
    })
    traffic.cars = cars
    traffic.driven = driven
    return [cars, lists, driven]
  }, [])
  useFrame(({ camera }, delta) => {
    const step = shared.isStill ? 0 : Math.min(delta, 0.1)
    const { walkers, cyclists, talkers, trams } = obstacles
    // The copies of the cars are updated before this frame code runs, so they still show this place. The lamps use it too,
    // or they would be one frame ahead of the car.
    for (const car of cars) car.shown = { x: car.x, y: car.y, z: car.z, turn: car.turn }
    moveCars(
      cars,
      // A car stops for the visitor on foot, who wants to take it
      [
        bike,
        ...(journey.phase === 'street' ? [hero] : []),
        ...walkers,
        ...cyclists,
        ...(talkers ?? [])
      ],
      trams,
      journey.phase === 'ride',
      step
    )
    const near = []
    for (const car of cars) {
      const { x, z, turn, matrix } = car
      const away = Math.hypot(x - journey.focus.x, z - journey.focus.z)
      car.isNear = away < SIGHT
      car.isClose = away < NEAR
      if (!car.isNear) continue
      near.push(...partsOf(car).map(part => ({ ...part, car })))
      settle(car.jolt, step)
      const [dx, dz] = [Math.sin(turn) * 1.2, Math.cos(turn) * 1.2]
      const [front, back] = [heightAt(x + dx, z + dz), heightAt(x - dx, z - dz)]
      car.y = (front + back) / 2
      dummy.position.set(x, car.y, z)
      const { pitch, roll } = car.jolt
      dummy.rotation.set(pitch - Math.atan((front - back) / 2.4), turn, roll, 'YXZ')
      dummy.updateMatrix()
      matrix.copy(dummy.matrix)
    }
    obstacles.cars = near
    settle(drive.jolt, step)
    for (const entry of driven) {
      entry.isNear = drive.isOn && drive.kind === entry.index && journey.phase === 'ride'
      entry.shown = null
      if (!entry.isNear) continue
      entry.dents = drive.dents
      const [dx, dz] = [Math.sin(bike.heading) * 1.2, Math.cos(bike.heading) * 1.2]
      const [front, back] = [heightAt(bike.x + dx, bike.z + dz), heightAt(bike.x - dx, bike.z - dz)]
      dummy.position.set(bike.x, (front + back) / 2, bike.z)
      const { pitch, roll } = drive.jolt
      dummy.rotation.set(pitch - Math.atan((front - back) / 2.4), bike.heading, roll, 'YXZ')
      dummy.updateMatrix()
      entry.matrix.copy(dummy.matrix)
      entry.shown = { x: bike.x, y: (front + back) / 2, z: bike.z, turn: bike.heading }
    }
    // Cars that stand still for reduced motion are silent
    if (step) updateCars(cars, camera, isOutside())
  })
  useEffect(
    () =>
      setMovingLights('cars', add => {
        for (const { isNear, shown, kind } of [...cars, ...driven]) {
          if (!isNear || !shown) continue
          const { x, y, z, turn } = shown
          const [high, side] = kind.lamps
          const half = kind.plates.front[1]
          const [sin, cos] = [Math.sin(turn), Math.cos(turn)]
          const at = (across, along) => [
            x + cos * across + sin * along,
            z - sin * across + cos * along
          ]
          for (const way of [-1, 1]) {
            const [ax, az] = at(way * side, half - 0.1)
            const [bx, bz] = at(way * side, 0.08 - half)
            add([
              ax,
              y + high,
              az,
              COLORS.head,
              17,
              2.3,
              { halo: 0.55, turn, cone: 0.78, day: 0.02 }
            ])
            const back = { halo: 0.5, turn: turn + Math.PI, cone: 0.1, day: 0.02 }
            add([bx, y + high + 0.1, bz, COLORS.red, 4.2, 0.9, back])
          }
        }
      }),
    [cars, driven]
  )
  return lists
}

/** Dents of a copy: [side, front, depth, height] in each column of `aDents`. The body goes in there, with folds. */
const DENT_HEAD = `#include <common>
  attribute mat4 aDents;
  varying float vDent;
  varying vec3 vSpot;`
const DENT_BODY = `#include <begin_vertex>
  vDent = 0.0;
  vSpot = position;
  for (int i = 0; i < ${MAX_DENTS}; i++) {
    vec4 dent = aDents[i];
    if (dent.z <= 0.0) continue;
    vec3 away = transformed - vec3(dent.x, dent.w, dent.y);
    // A hard hit makes a wide dent
    float reach = 0.45 + 1.7 * dent.z;
    float amount = 1.0 - smoothstep(0.15 * reach, reach, length(away * vec3(1.0, 0.8, 1.0)));
    if (amount <= 0.0) continue;
    float folds = 0.72 + 0.28 * sin(position.x * 17.0 + position.y * 23.0) * sin(position.z * 19.0 - position.y * 13.0);
    vec2 inside = -normalize(dent.xy);
    transformed.xz += inside * dent.z * amount * folds;
    transformed.y += 0.22 * dent.z * amount * sin(position.x * 9.0 + position.z * 11.0);
    vDent = max(vDent, amount * smoothstep(0.02, 0.2, dent.z));
  }`
/** The folds of a dent have flat sides, so they catch the light. */
const DENT_NORMAL = `#include <normal_fragment_begin>
  if (vDent > 0.01) {
    vec3 fold = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
    normal = normalize(mix(normal, fold, 0.75 * min(1.0, vDent * 1.6)));
  }`
function addDents(shader) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', DENT_HEAD)
    .replace('#include <begin_vertex>', DENT_BODY)
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying float vDent; varying vec3 vSpot;')
    .replace('#include <normal_fragment_begin>', DENT_NORMAL)
}

/** Code of the paint, the lights and all other parts of a car, see `LOOKS`. The paint takes the colour of the copy. */
const LOOK = `
  vec3 tone = vLook.rgb * vLook.rgb;
  float code = floor(vLook.a * 255.0 + 0.5);
  float isPaint = step(abs(code - ${LOOKS.paint}.0), 0.1), isMetal = step(abs(code - ${
    LOOKS.metal
  }.0), 0.1);
  float isLamp = step(abs(code - ${LOOKS.lamp}.0), 0.1), isRed = step(abs(code - ${
    LOOKS.red
  }.0), 0.1);
  float isPane = step(abs(code - ${LOOKS.glass}.0), 0.1);
  diffuseColor.rgb *= tone;
  // White rims and white plastic would be the brightest things in the street
  diffuseColor.rgb = mix(diffuseColor.rgb / (1.0 + 1.9 * diffuseColor.rgb), diffuseColor.rgb, isPaint);
  #ifdef USE_INSTANCING_COLOR
    float isOn = step(${(LIGHTS_ON / 2).toFixed(1)}, vColor.r);
    vec3 paint = vColor - vec3(isOn * ${LIGHTS_ON.toFixed(1)}, 0.0, 0.0);
  #else
    float isOn = 0.0;
    vec3 paint = vec3(0.3);
  #endif
  float shade = min(1.0, dot(diffuseColor.rgb, vec3(0.34)) / 0.6);
  diffuseColor.rgb = mix(diffuseColor.rgb, paint * shade, isPaint);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.008, 0.01, 0.012), isPane);
  // The paint is off on the folds, and a lamp in a dent is broken
  float streak = sin(vSpot.x * 31.0 + 4.0 * sin(vSpot.y * 17.0)) * sin(vSpot.y * 43.0 + 3.0 * sin(vSpot.z * 13.0 + vSpot.x * 7.0));
  float scratch = smoothstep(0.35, 0.75, vDent) * smoothstep(0.1, 0.45, streak);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.09, 0.09, 0.095), isPaint * 0.55 * scratch);
  isOn *= 1.0 - step(0.45, vDent);
  vec3 carLight = isOn * mix(0.35, 1.0, uSkyLight.w) *
    (isLamp * vec3(4.6, 4.9, 5.2) * (0.3 + 0.7 * shade) + isRed * vec3(2.6, 0.06, 0.03));`

function createBody(map) {
  const material = new MeshStandardMaterial({ map, envMapIntensity: 1.5 })
  material.onBeforeCompile = shader => {
    addDents(shader)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 look; varying vec4 vLook;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLook = look;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vLook;')
      .replace('#include <color_fragment>', LOOK)
      .replace(
        '#include <roughnessmap_fragment>',
        `float roughnessFactor = mix(0.62, 0.24, isPaint);
        roughnessFactor = mix(roughnessFactor, 0.32, isMetal);
        roughnessFactor = mix(roughnessFactor, 0.07, max(isPane, max(isLamp, isRed)));`
      )
      .replace(
        '#include <metalnessmap_fragment>',
        'float metalnessFactor = 0.3 * isPaint + 0.75 * isMetal;'
      )
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance += carLight;'
      )
  }
  material.customProgramCacheKey = () => 'car'
  return material
}

/** Dark glass. The seats behind it are still there. */
function createPanes() {
  const material = new MeshStandardMaterial({
    ...{ color: '#0a0e10', roughness: 0.05, metalness: 0.2, envMapIntensity: 1.9 },
    ...{ transparent: true, opacity: 0.6, depthWrite: false }
  })
  // The colour of a copy is only for its paint
  material.onBeforeCompile = shader => {
    addDents(shader)
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', '')
  }
  material.customProgramCacheKey = () => 'car-panes'
  return material
}

function createPlate(text) {
  const material = new MeshStandardMaterial({ map: createPlatePicture(text), roughness: 0.5 })
  material.onBeforeCompile = addDents
  material.customProgramCacheKey = () => 'car-plate'
  return material
}

const dentsOf = place => place[6]

/** Parked cars and cars that drive. `places` are [x, z, turn, size, raised, model, dents]. */
export function Cars({ places }) {
  const moving = useMovingCars()
  const { geometries } = usePack(MODELS)
  const picture = useTexture(PICTURE)
  const [near, far, plates] = useMemo(() => {
    Object.assign(picture, {
      encoding: sRGBEncoding,
      flipY: false,
      anisotropy: 8,
      needsUpdate: true
    })
    const body = createBody(picture)
    const plates = Object.values(KINDS).map(({ text, plates }) => [
      createPlates(plates),
      createPlate(text)
    ])
    return [[body, createPanes()], body, plates]
  }, [picture])
  const groups = useMemo(
    () =>
      Object.keys(KINDS).map((_, i) =>
        places.filter((place, k) => (place[5] ?? MIX[k % MIX.length]) === i)
      ),
    [places]
  )
  return Object.keys(KINDS).map((name, i) => {
    const paints = name === 'van' ? VAN_PAINTS : PAINTS
    const tints = paints.map((_, k) => paints[(k * 3 + i * 4) % paints.length])
    const shared = { places: groups[i], moving: moving[i], dentsOf }
    const [plate, text] = plates[i]
    return (
      <group key={name}>
        <Instances
          {...{ ...shared, tints }}
          geometry={geometries[`${name}Near`]}
          material={near}
          reach={NEAR}
        />
        <Instances
          {...{ ...shared, tints }}
          geometry={geometries[`${name}Far`]}
          material={far}
          from={NEAR}
        />
        <Instances {...shared} geometry={plate} material={text} reach={NEAR} castShadow={false} />
      </group>
    )
  })
}
useTexture.preload(PICTURE)
