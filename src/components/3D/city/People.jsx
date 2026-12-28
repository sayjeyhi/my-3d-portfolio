import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useLoader } from '@react-three/fiber'
import { useTexture } from '@react-three/drei/core/useTexture'
import { useSetAtom } from 'jotai'
import {
  FileLoader,
  InstancedBufferAttribute,
  InstancedMesh,
  MathUtils,
  MeshStandardMaterial,
  Object3D,
  sRGBEncoding
} from 'three'
import { captionAtom } from '@/atoms/ride'
import { angleAt, bend, FENCE, heightAt, unbend, VIEW_END } from '../ride/map'
import { obstacles } from '../ride/chase'
import { bike as rider, journey, shared } from '../ride/journey'
import { addNearMiss } from '../ride/nearMiss'
import { buildStreetBike } from '../Bicycle'
import {
  createFigure,
  FIGURE_FILES,
  FIGURE_PICTURES,
  FIGURES,
  LEVELS,
  rowsAt,
  unpack
} from './figures'
import { walkWay } from './places'
import { createRandom } from './random'
import { ANGRY, CALLS, TALKS } from './talks'

/** Colours that change the clothes, so the same person does not come back in the same coat. */
const CLOTHES = [
  '#ffffff',
  '#ffffff',
  '#c9d4e6',
  '#e6cdb4',
  '#b9c4b0',
  '#d9b8ae',
  '#a9a9b3',
  '#f0e2c0'
]

/** Material of the bikes on the street. The pedals and the wheels turn with the phase of the legs. */
function createBikeMaterial() {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.3 })
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec3 aSpin;
        attribute float aPhase;
        vec2 spin(vec2 p) {
          float s = sin(aPhase * aSpin.z), c = cos(aPhase * aSpin.z);
          return vec2(p.x * c - p.y * s, p.x * s + p.y * c);
        }`
      )
      .replace(
        '#include <beginnormal_vertex>',
        '#include <beginnormal_vertex>\nobjectNormal.yz = spin(objectNormal.yz);'
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\ntransformed.yz = aSpin.xy + spin(transformed.yz - aSpin.xy);'
      )
  }
  return material
}

// [v, direction along u] of the lanes. Traffic keeps to the right.
const WALKERS = [
  [2.05, 1],
  [2.05, -1],
  [27, 1],
  [27, -1],
  [52.05, 1],
  [52.05, -1],
  [61.95, 1],
  [61.95, -1]
]
const CYCLISTS = [
  [4.9, 1],
  [2.75, -1],
  [26, 1],
  [24.2, -1],
  [60.4, 1],
  [53.6, -1],
  [60.4, 1],
  [53.6, -1]
]
/** Cyclists turn around before the fences and ride back in the other lane of their street. */
const CYCLE_END = FENCE - 7
const otherLane = lane => CYCLISTS[CYCLISTS.findIndex(([v]) => v === lane) ^ 1][0]
/** The pavements: [front of the houses, side of the street, distance from the wall to the street]. */
const PAVEMENTS = [
  [0, 1, 1.7],
  [29, -1, 1.7],
  [51, 1, 1.6],
  [63, -1, 1.6]
]

function createCrowd(count, lanes, speeds, seed, radius, end) {
  const random = createRandom(seed)
  return Array.from({ length: count }, (_, i) => {
    const [v, direction] = lanes[i % lanes.length]
    return {
      ...createPerson(random, i),
      u: random.between(-end, end),
      v: v + random.between(-0.15, 0.15),
      home: v,
      /** Share of the turn at the end of the street that is done, or null. */
      turn: null,
      from: 0,
      direction,
      pace: random.between(...speeds),
      speed: 1,
      aside: 0,
      clip: random.pick(['walk', 'walk', 'stroll', 'calls']),
      radius
    }
  })
}

const createPerson = (random, i) => ({
  // Another order in each round, so two people do not walk together all the time
  figure: (i * 5 + Math.floor(i / FIGURES.length) * 7) % FIGURES.length,
  tint: hexToLinear(random.pick(CLOTHES)),
  size: random.between(0.95, 1.05),
  part: random.between(0, 1),
  /** Turn of the head to the visitor, and how long the person looks. */
  look: 0,
  interest: 0,
  /** The pose before the last change of the clip, and how much of it is left. */
  before: [0, 0, 0],
  rest: 0,
  // Place in the world, for the camera
  x: 1e6,
  z: 1e6
})
const hexToLinear = hex =>
  [1, 3, 5].map(at => MathUtils.clamp((parseInt(hex.slice(at, at + 2), 16) / 255) ** 2.2, 0, 1))

const pavementOf = v =>
  PAVEMENTS.findIndex(([front, side]) => (v - front) * side > 0 && Math.abs(v - front) < 3)

/** Groups that stand and talk. One tells, the others listen, and then somebody else goes on. */
function createGroups(talks) {
  const random = createRandom(29)
  let next = 0
  return talks.map(([u, v, size, raised], i) => {
    const turn = random.between(-0.5, 0.5)
    const radius = size > 2 ? 0.62 : 0.47
    const lines = size > 1 ? TALKS[i % TALKS.length] : CALLS[i % CALLS.length]
    const people = Array.from({ length: size }, (_, k) => {
      const angle = turn + (k / size) * Math.PI * 2 + Math.PI / 2
      const [du, dv] = size > 1 ? [Math.sin(angle) * radius, Math.cos(angle) * radius] : [0, 0]
      return {
        ...createPerson(random, next++),
        u: u + du,
        v: v + dv,
        raised,
        // To the middle of the group, or to the street
        heading: size > 1 ? angle + Math.PI : v % 29 > 14 ? Math.PI : 0,
        clip: size > 1 ? (k ? 'listen' : 'talk') : 'phone',
        radius: 0.35
      }
    })
    return { u, v, people, lines, line: i % 2, speaker: 0, time: 0 }
  })
}

const dummy = new Object3D()
/** Distance in metres where people disappear in the haze. */
const SIGHT = 75
/** From these distances on, people have a simpler model. */
const FAR = [11, 26]
const BLEND_SECONDS = 0.5
/** Distance in metres at which the visitor can hear people. */
const EAR = 9

/** Cyclists of one lane keep a distance. Returns the share of the own speed that is possible. */
function gapSpeed(people, person) {
  let gap = Infinity
  for (const other of people) {
    if (other === person || other.home !== person.home) continue
    const ahead = (other.u - person.u) * person.direction
    if (ahead >= 0) gap = Math.min(gap, ahead)
  }
  return (gap - 2.4) / 2
}

/** True when nobody else turns at this end of the street and no tram comes. */
function canTurn(people, { home, u }) {
  const lanes = [home, otherLane(home)]
  if (people.some(other => other.turn !== null && lanes.includes(other.home) && other.u * u > 0))
    return false
  const middle = (lanes[0] + lanes[1]) / 2
  if (middle < 50) return true
  const [x, z] = bend(u, middle)
  return obstacles.trams.every(tram => Math.hypot(tram.x - x, tram.z - z) > 25)
}

/** All people in one place: a mesh for each figure and each level of detail. */
function useFigures(count) {
  const files = useLoader(FileLoader, FIGURE_FILES, loader => loader.setResponseType('arraybuffer'))
  const pictures = useTexture(FIGURE_PICTURES)
  return useMemo(() => {
    const clips = { m: unpack(files[FIGURES.length]), f: unpack(files[FIGURES.length + 1]) }
    const figures = FIGURES.map(([, sex], i) => {
      const map = pictures[i]
      Object.assign(map, { encoding: sRGBEncoding, flipY: false, anisotropy: 4, needsUpdate: true })
      const folds = pictures[FIGURES.length + i]
      Object.assign(folds, { flipY: false, anisotropy: 4, needsUpdate: true })
      const figure = createFigure(files[i], clips[sex], map, folds)
      const meshes = figure.levels.map(geometry => {
        for (const [name, size] of [
          ['aPose', 4],
          ['aBefore', 3],
          ['aTint', 3],
          ['aLook', 1]
        ])
          geometry.setAttribute(
            name,
            new InstancedBufferAttribute(new Float32Array(count * size), size)
          )
        const mesh = new InstancedMesh(geometry, figure.material, count)
        mesh.customDepthMaterial = figure.depth
        Object.assign(mesh, {
          frustumCulled: false,
          castShadow: true,
          receiveShadow: true,
          count: 0
        })
        return mesh
      })
      return { ...figure, meshes }
    })
    return figures
  }, [files, pictures])
}

const rows = [0, 0, 0]
/** Adds a person to the picture. */
function draw(figures, person, distance) {
  const { meshes, clips } = figures[person.figure]
  const mesh = meshes[distance < FAR[0] ? 0 : distance < FAR[1] ? 1 : LEVELS - 1]
  const { aPose, aBefore, aTint, aLook } = mesh.geometry.attributes
  const i = mesh.count++
  mesh.setMatrixAt(i, dummy.matrix)
  rowsAt(clips[person.clip], person.part, rows, 0)
  aPose.setXYZW(i, ...rows, person.rest * person.rest * (3 - 2 * person.rest))
  aBefore.setXYZ(i, ...person.before)
  aTint.setXYZ(i, ...person.tint)
  aLook.setX(i, person.look)
}

/** Another clip, that starts from the pose of now. */
function changeClip(figures, person, clip) {
  rowsAt(figures[person.figure].clips[person.clip], person.part, person.before, 0)
  Object.assign(person, { clip, part: 0, rest: 1 })
}

/** Turns the head to the visitor while the person is interested. */
function lookAround(person, heading, step) {
  person.interest = Math.max(0, person.interest - step)
  const wanted = Math.atan2(rider.x - person.x, rider.z - person.z) - heading
  const angle = MathUtils.euclideanModulo(wanted + Math.PI, Math.PI * 2) - Math.PI
  const goal = person.interest > 0 && Math.abs(angle) < 1.9 ? MathUtils.clamp(angle, -1.1, 1.1) : 0
  person.look += (goal - person.look) * Math.min(1, 5 * step)
}

/** `taken` are the parts of the walls with stairs and objects, `talks` the places of the groups. From `placeObjects`. */
export function People({ taken, talks }) {
  const walkers = useMemo(() => createCrowd(60, WALKERS, [0.95, 1.45], 91, 0.4, VIEW_END), [])
  const cyclists = useMemo(() => createCrowd(16, CYCLISTS, [3.6, 5.2], 53, 0.6, CYCLE_END), [])
  const groups = useMemo(() => createGroups(talks), [talks])
  const figures = useFigures(Math.ceil((walkers.length + cyclists.length + groups.length * 3) / 4))
  const ways = useMemo(() => PAVEMENTS.map(([front]) => walkWay(taken, front)), [taken])
  const bikeModel = useMemo(() => {
    const geometry = buildStreetBike()
    const phase = new InstancedBufferAttribute(new Float32Array(cyclists.length), 1)
    return geometry.setAttribute('aPhase', phase)
  }, [])
  const bikeMaterial = useMemo(createBikeMaterial, [])
  const bikes = useRef()
  const speech = useRef({ text: null, until: 0, bell: 0 })
  const setCaption = useSetAtom(captionAtom)

  useLayoutEffect(() => {
    const talkers = groups.flatMap(({ people }) => people)
    for (const person of talkers) [person.x, person.z] = bend(person.u, person.v)
    Object.assign(obstacles, { walkers, cyclists, talkers })
  }, [groups])

  useFrame(({ camera, clock }, delta) => {
    const step = shared.isStill ? 0 : Math.min(delta, 0.1)
    const now = clock.elapsedTime
    const [eyeU, eyeV] = unbend(camera.position.x, camera.position.z)
    const isRiding = journey.phase === 'ride'
    const isRinging = journey.bell !== speech.current.bell
    speech.current.bell = journey.bell
    const say = (text, seconds = 3.2) => {
      Object.assign(speech.current, { text, until: now + seconds })
      setCaption(text)
    }
    if (speech.current.text && now > speech.current.until) {
      speech.current.text = null
      setCaption(null)
    }
    for (const { meshes } of figures) for (const mesh of meshes) mesh.count = 0
    let bikeCount = 0
    // The haze hides people who are far away. They walk on, but nobody draws them.
    const show = (person, u, v, raised, heading) => {
      const [x, z] = bend(u, v)
      Object.assign(person, { x, z })
      const turn = angleAt(u) + heading
      lookAround(person, turn, step)
      person.rest = Math.max(0, person.rest - step / BLEND_SECONDS)
      const distance = Math.hypot(x - camera.position.x, z - camera.position.z)
      if (Math.abs(u - eyeU) > SIGHT || Math.abs(v - eyeV) > SIGHT) return false
      dummy.position.set(x, heightAt(u, v) + raised, z)
      dummy.rotation.set(0, turn, 0)
      dummy.scale.setScalar(person.size)
      dummy.updateMatrix()
      draw(figures, person, distance)
      return true
    }

    for (const person of walkers) {
      const { clips } = figures[person.figure]
      stepAside(person, 1, false, step)
      const move = person.pace * person.speed * step
      person.u += move * person.direction
      if (person.u * person.direction > VIEW_END) person.u = -VIEW_END * person.direction
      person.part = (person.part + move / (clips[person.clip].stride * person.size)) % 1
      // Around the stairs, the lamps and the objects at the wall
      const { u, v, direction } = person
      const index = pavementOf(v)
      const [front, side, kerb] = PAVEMENTS[index]
      const way = at => Math.max(side * (v + person.aside - front), ways[index](at))
      const heading = Math.atan2(
        direction * 0.6,
        side * (way(u + direction * 0.3) - way(u - direction * 0.3))
      )
      const raised = 0.08 * MathUtils.clamp((kerb - way(u)) / 0.2 + 0.5, 0, 1)
      show(person, u, front + side * way(u), raised, heading)
      const gap = Math.hypot(person.x - rider.x, person.z - rider.z)
      if (isRiding && isRinging && gap < 14) person.interest = 2.5
      if (isRiding && gap < 1.05 && Math.abs(rider.speed) > 3 && !(person.interest > 0)) {
        person.interest = 3
        addNearMiss(gap - 0.55, now)
        say(ANGRY[Math.floor(now * 7) % ANGRY.length])
      }
    }

    for (const person of cyclists) {
      cycle(cyclists, person, step)
      const { u, lane, heading } = placeOf(person)
      if (!show(person, u, lane, 0, heading)) continue
      bikes.current.setMatrixAt(bikeCount, dummy.matrix)
      // The pedals turn with the legs
      bikeModel.attributes.aPhase.array[bikeCount++] = person.part * Math.PI * 2
    }

    let closest = null
    for (const group of groups) {
      const { people } = group
      const distance = Math.hypot(people[0].x - rider.x, people[0].z - rider.z)
      const teller = people[group.speaker]
      const clip = figures[teller.figure].clips[teller.clip]
      group.time += step
      if (people.length > 1 && group.time > clip.seconds * 0.9) {
        // The next one speaks
        changeClip(figures, teller, 'listen')
        group.speaker = (group.speaker + 1) % people.length
        group.line++
        group.time = 0
        changeClip(figures, people[group.speaker], group.line % 2 ? 'tell' : 'talk')
      }
      for (const person of people) {
        const { seconds } = figures[person.figure].clips[person.clip]
        person.part = (person.part + step / seconds) % 1
        if (isRiding && (distance < 4 || (isRinging && distance < 14)))
          person.interest = Math.max(person.interest, 0.6)
        show(person, person.u, person.v, person.raised, person.heading)
      }
      if (distance < EAR && (!closest || distance < closest.distance)) closest = { group, distance }
    }
    if (isRiding && closest && !speech.current.text) {
      const { group } = closest
      const text = group.lines[group.line % group.lines.length]
      if (group.said !== text) {
        group.said = text
        say(text, 4)
        if (group.people.length === 1) group.line++
      }
    }

    for (const { meshes } of figures)
      for (const mesh of meshes) {
        mesh.visible = mesh.count > 0
        if (!mesh.visible) continue
        const { aPose, aBefore, aTint, aLook } = mesh.geometry.attributes
        for (const attribute of [aPose, aBefore, aTint, aLook, mesh.instanceMatrix]) {
          attribute.updateRange.count = mesh.count * attribute.itemSize
          attribute.needsUpdate = true
        }
      }
    bikes.current.count = bikeCount
    bikes.current.instanceMatrix.needsUpdate = true
    bikeModel.attributes.aPhase.needsUpdate = true
  })

  return (
    <>
      {figures.flatMap(({ meshes }, i) =>
        meshes.map((mesh, level) => <primitive key={`${i}-${level}`} object={mesh} />)
      )}
      <instancedMesh
        ref={bikes}
        args={[bikeModel, bikeMaterial, cyclists.length]}
        frustumCulled={false}
        castShadow
        receiveShadow
      />
    </>
  )
}

/** People step aside for the visitor, cyclists wait behind him. `limit` is the share of the own speed that is possible. */
function stepAside(person, limit, isRiding, step) {
  const ahead = (rider.u - person.u) * person.direction
  const beside = rider.v - person.v
  // After the bell people make place earlier
  const isClose = Math.abs(ahead) < (person.interest > 0 ? 8 : 4) && Math.abs(beside) < 1.3
  const isBehind = isRiding && ahead > 0 && ahead < 6 && Math.abs(beside) < 1.1
  const share = isBehind ? rider.speed / person.pace : limit
  person.speed += (Math.min(1, Math.max(0, share)) - person.speed) * Math.min(1, 3 * step)
  const outside = isRiding ? Math.sign(-beside || 1) : -PAVEMENTS[pavementOf(person.v)][1]
  person.aside +=
    ((isClose ? outside * (isRiding ? 0.8 : 1) : 0) - person.aside) * Math.min(1, 4 * step)
}

function cycle(people, person, step) {
  const isAtEnd = person.turn === null && person.u * person.direction > CYCLE_END
  const isWaiting = isAtEnd && !canTurn(people, person)
  if (isAtEnd && !isWaiting) {
    const lane = otherLane(person.home)
    Object.assign(person, {
      turn: 0,
      from: person.v,
      v: person.v - person.home + lane,
      home: lane,
      direction: -person.direction
    })
  }
  person.clip = 'ride'
  stepAside(person, isWaiting ? 0 : gapSpeed(people, person), true, step)
  const move = person.pace * person.speed * step
  if (person.turn === null) person.u += move * person.direction
  else {
    person.turn += move / ((Math.PI / 2) * Math.abs(person.v - person.from))
    if (person.turn >= 1) person.turn = null
  }
  person.part = (person.part + (move * 1.25) / (Math.PI * 2)) % 1
}

/** Place of a cyclist, also in the turn at the end of the street. */
function placeOf({ u, v, aside, direction, turn, from }) {
  if (turn === null) return { u, lane: v + aside, heading: (direction * Math.PI) / 2 }
  // Half a circle from the old lane to the new one
  const angle = turn * Math.PI
  const radius = (v - from) / 2
  return {
    u: u - direction * Math.abs(radius) * Math.sin(angle),
    lane: from + radius * (1 - Math.cos(angle)) + aside,
    heading: Math.atan2(-direction * Math.cos(angle), Math.sign(radius) * Math.sin(angle))
  }
}

useLoader.preload(FileLoader, FIGURE_FILES, loader => loader.setResponseType('arraybuffer'))
useTexture.preload(FIGURE_PICTURES)
