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
import { angleAt, bend, FENCE, groundAt, heightAt, unbend, VIEW_END } from '../ride/map'
import { obstacles } from '../ride/chase'
import { bike as rider, journey, shared } from '../ride/journey'
import { addNearMiss } from '../ride/nearMiss'
import { escapeFrom, isInDanger } from '../ride/danger'
import { hushVoices, loadVoice, playVoice, updateVoices } from '../ride/sound'
import { buildStreetBike, FOOT_LEAN } from '../Bicycle'
import {
  createFigure,
  FIGURE_FILES,
  FIGURE_PICTURES,
  FIGURES,
  LEVELS,
  rowsAt,
  unpack
} from './figures'
import { cabins, FLOOR, placePassengers } from './cabins'
import { moveWalkers, PAVEMENTS, placeWalker } from './crowd'
import { walkWay } from './places'
import { createRandom } from './random'
import { ANGRY, CALLS, FRIGHT, RIDERS, TALKS, TO_VISITOR } from './talks'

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

// [v, direction along u] of the lanes. Traffic keeps to the right, and leaves space for people who walk.
const CYCLISTS = [
  [4.9, 1],
  [3.45, -1],
  [25.6, 1],
  [24.2, -1],
  [60.4, 1],
  [53.6, -1],
  [60.4, 1],
  [53.6, -1]
]
/** Cyclists turn around before the fences and ride back in the other lane of their street. */
const CYCLE_END = FENCE - 7
const otherLane = lane => CYCLISTS[CYCLISTS.findIndex(([v]) => v === lane) ^ 1][0]
/** People who walk along the houses. */
function createWalkers(count) {
  const random = createRandom(91)
  return Array.from({ length: count }, (_, i) => ({
    ...createPerson(random, i),
    ...placeWalker(random, i, count, VIEW_END),
    clip: random.pick(['walk', 'walk', 'stroll', 'calls']),
    /** The clip after the run from the bike. */
    usual: null,
    radius: 0.4
  }))
}

function createCyclists(count) {
  const random = createRandom(53)
  return Array.from({ length: count }, (_, i) => {
    const [v, direction] = CYCLISTS[i % CYCLISTS.length]
    return {
      ...createPerson(random, i),
      u: random.between(-CYCLE_END, CYCLE_END),
      v: v + random.between(-0.15, 0.15),
      home: v,
      /** Share of the turn at the end of the street that is done, or null. */
      turn: null,
      from: 0,
      direction,
      pace: random.between(3.6, 5.2),
      /** The bike leans to the foot on the street, in radians. */
      lean: 0,
      /** Seconds that a cyclist still brakes for the bike of the visitor. */
      scared: 0,
      speed: 1,
      aside: 0,
      clip: 'ride',
      radius: 0.6
    }
  })
}

/** The headscarf is easy to recognize, so this model comes back less often than the others. */
const RARE = FIGURES.findIndex(([name]) => name === 'female-06')
/** The rare model stays in one of four rounds. In the other rounds another woman takes its place. */
function pickFigure(figure, i) {
  const round = Math.floor(i / FIGURES.length)
  return figure === RARE && round % 4 !== 1 ? 1 + 2 * (round % 5) : figure
}

const createPerson = (random, i) => ({
  // Another order in each round, so two people do not walk together all the time
  figure: pickFigure((i * 5 + Math.floor(i / FIGURES.length) * 7) % FIGURES.length, i),
  tint: hexToLinear(random.pick(CLOTHES)),
  size: random.between(0.95, 1.05),
  part: random.between(0, 1),
  /** Turn of the head to the visitor, and how long the person looks. */
  look: 0,
  mouth: [0, 0],
  /** Direction of the body, it turns to the heading. */
  facing: null,
  /** Time until which the person does not complain again. */
  calmAt: 0,
  /** Time until which a close pass does not count again. */
  missed: 0,
  interest: 0,
  /** Height of the ground under the feet. */
  ground: null,
  /** The pose before the last change of the clip, and how much of it is left. */
  before: [0, 0, 0],
  rest: 0,
  // Place in the world, for the camera
  x: 1e6,
  z: 1e6
})
const hexToLinear = hex =>
  [1, 3, 5].map(at => MathUtils.clamp((parseInt(hex.slice(at, at + 2), 16) / 255) ** 2.2, 0, 1))

/** Men and women take turns in `FIGURES`, so the neighbour has the other sex. */
const figureOf = (figure, sex) => {
  if (!sex || FIGURES[figure][1] === sex) return figure
  return (figure ^ 1) === RARE ? 1 : figure ^ 1
}

/** Groups that stand and talk. One tells, the others listen, and then somebody else goes on. */
function createGroups(talks) {
  const random = createRandom(29)
  let next = 0
  let talkCount = 0
  let callCount = 0
  return talks.map(([u, v, size]) => {
    const turn = random.between(-0.5, 0.5)
    const radius = size > 2 ? 0.62 : 0.47
    const [all, first] =
      size > 1 ? [TALKS, talkCount++ % TALKS.length] : [CALLS, callCount++ % CALLS.length]
    const { cast } = all[first]
    const people = Array.from({ length: size }, (_, k) => {
      const angle = turn + (k / size) * Math.PI * 2 + Math.PI / 2
      const [du, dv] = size > 1 ? [Math.sin(angle) * radius, Math.cos(angle) * radius] : [0, 0]
      const person = createPerson(random, next++)
      return {
        ...person,
        figure: figureOf(person.figure, cast[k]),
        u: u + du,
        v: v + dv,
        // To the middle of the group, or to the street
        heading: size > 1 ? angle + Math.PI : v % 29 > 14 ? Math.PI : 0,
        home: [u + du, v + dv],
        /** null, or 'run' from the bike to `goal`, 'wait' there, and 'back' to the group. */
        escape: null,
        goal: null,
        waitUntil: 0,
        clip: size > 1 ? (k ? 'listen' : 'talk') : 'phone',
        radius: 0.35
      }
    })
    return {
      u,
      v,
      people,
      /** All talks for these people, the first one first. `talk` is the one of now, and `line` the line in it. */
      talks: [...all.slice(first), ...all.slice(0, first)].filter(talk => talk.cast === cast),
      talk: 0,
      line: 0,
      /** From this time on, somebody can say something to the visitor. */
      greetAt: 0,
      greetings: 0,
      speaker: 0,
      turns: 0,
      time: 0,
      quietUntil: 0,
      heardUntil: 0
    }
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
/** From this distance on, the voices of a group load. */
const LOAD = 45
/** Length of a line without a voice, and the time between two lines. */
const LINE_SECONDS = 3.5
const LINE_GAP = 0.35
/** After a talk, the group is quiet for this time. */
const QUIET_SECONDS = 25
/** Closer than this, somebody of a quiet group speaks to the visitor. Seconds before the first words and after them. */
const GREET = 4.5
const GREET_AFTER = 1
const GREET_PAUSE = 3.2
/** Closer than this, people only move like speakers when the visitor hears them. */
const SILENT = 20
const RUN_SPEED = 3.7
const RETURN_SPEED = 1.2
const SHOUTS = [...ANGRY, ...FRIGHT, ...RIDERS]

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
          ['aLook', 1],
          ['aMouth', 2]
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
  const { aPose, aBefore, aTint, aLook, aMouth } = mesh.geometry.attributes
  const i = mesh.count++
  mesh.setMatrixAt(i, dummy.matrix)
  rowsAt(clips[person.clip], person.part, rows, 0)
  aPose.setXYZW(i, ...rows, person.rest * person.rest * (3 - 2 * person.rest))
  aBefore.setXYZ(i, ...person.before)
  aTint.setXYZ(i, ...person.tint)
  aLook.setX(i, person.look)
  aMouth.setXY(i, ...person.mouth)
}

/** Another clip, that starts from the pose of now. */
function changeClip(figures, person, clip, part = 0) {
  rowsAt(figures[person.figure].clips[person.clip], person.part, person.before, 0)
  Object.assign(person, { clip, part, rest: 1 })
}

/** Lets one person of a group speak, and the others listen. */
function giveWord(figures, group, speaker) {
  const { people } = group
  group.time = 0
  if (people.length < 2) return
  if (speaker !== group.speaker) changeClip(figures, people[group.speaker], 'listen')
  group.speaker = speaker
  changeClip(figures, people[speaker], ++group.turns % 2 ? 'tell' : 'talk')
}

function createPassengers() {
  const random = createRandom(71)
  return placePassengers().map(({ car, x, z, clip, turn }, i) => ({
    ...createPerson(random, i),
    ...{ car, clip, turn },
    place: [x, z],
    /** Some of them look at the visitor. */
    isCurious: random.chance(0.4)
  }))
}

/** Turns the body to a heading. Nobody turns around at once. */
function face(person, heading, step) {
  person.facing ??= heading
  const turn = MathUtils.euclideanModulo(heading - person.facing + Math.PI, Math.PI * 2) - Math.PI
  return (person.facing += turn * Math.min(1, 9 * step))
}

/** Somebody of a group runs away, waits until the bike is gone, and walks back. */
function runAway(figures, person, size, now, step) {
  const { clips } = figures[person.figure]
  const clip = clips[person.clip]
  if (person.escape === 'wait') {
    person.part = (person.part + step / clip.seconds) % 1
    const gap = Math.hypot(rider.u - person.home[0], rider.v - person.home[1])
    const isGone = gap > 2.5 || Math.abs(rider.speed) < 1
    if (now < person.waitUntil || !isGone) return
    Object.assign(person, { escape: 'back', goal: person.home })
    changeClip(figures, person, 'walk')
    return
  }
  const [du, dv] = [person.goal[0] - person.u, person.goal[1] - person.v]
  const left = Math.hypot(du, dv)
  const move = Math.min(left, (person.escape === 'run' ? RUN_SPEED : RETURN_SPEED) * step)
  person.part = (person.part + move / (clip.stride * person.size)) % 1
  if (left > 0.03) {
    person.u += (du / left) * move
    person.v += (dv / left) * move
    return
  }
  if (person.escape === 'run')
    Object.assign(person, { escape: 'wait', waitUntil: now + 2.5, interest: 4 })
  else person.escape = null
  changeClip(figures, person, person.escape || size > 1 ? 'listen' : 'phone')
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
  const walkers = useMemo(() => createWalkers(60), [])
  const cyclists = useMemo(() => createCyclists(16), [])
  const groups = useMemo(() => createGroups(talks), [talks])
  const passengers = useMemo(createPassengers, [])
  const figures = useFigures(
    Math.ceil((walkers.length + cyclists.length + passengers.length + groups.length * 3) / 4)
  )
  const ways = useMemo(() => PAVEMENTS.map(([front]) => walkWay(taken, front)), [taken])
  const bikeModel = useMemo(() => {
    const geometry = buildStreetBike()
    const phase = new InstancedBufferAttribute(new Float32Array(cyclists.length), 1)
    return geometry.setAttribute('aPhase', phase)
  }, [])
  const bikeMaterial = useMemo(createBikeMaterial, [])
  const bikes = useRef()
  const speech = useRef({
    text: null,
    until: 0,
    bell: 0,
    group: null,
    /** The person who speaks to the visitor. */
    greeter: null,
    greetings: 0,
    mute: null,
    isShout: false,
    shouts: 0
  })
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
    const finish = () => {
      if (speech.current.mute) speech.current.mute.mouth = [0, 0]
      Object.assign(speech.current, {
        text: null,
        group: null,
        greeter: null,
        mute: null,
        isShout: false
      })
    }
    const say = (id, text, person, group = null) => {
      finish()
      const seconds = playVoice(id, person)
      Object.assign(speech.current, {
        text,
        group,
        mute: seconds ? null : person,
        until: now + (seconds ?? LINE_SECONDS) + LINE_GAP
      })
      if (group) group.heardUntil = speech.current.until + 0.2
      setCaption(text)
    }
    /** One person complains about the bike. The others wait, so they do not all shout together. */
    const shout = (lines, person) => {
      person.interest = 3
      if (now < person.calmAt || speech.current.isShout) return
      person.calmAt = now + 6
      hushVoices()
      const own = lines.filter(([, sex]) => sex === FIGURES[person.figure][1])
      const [id, , text] = own[speech.current.shouts++ % own.length]
      say(id, text, person)
      speech.current.isShout = true
    }
    updateVoices(camera)
    if (speech.current.mute)
      // Without the voice, the mouth moves in the rhythm of a sentence
      speech.current.mute.mouth = [Math.abs(Math.sin(now * 9.1) * Math.sin(now * 5.3 + 1)), 0]
    if (isRiding) for (const [id] of SHOUTS) loadVoice(id)
    if (speech.current.text && now > speech.current.until) {
      finish()
      setCaption(null)
    }
    for (const { meshes } of figures) for (const mesh of meshes) mesh.count = 0
    let bikeCount = 0
    // The haze hides people who are far away. They walk on, but nobody draws them.
    const show = (person, u, v, heading, isOnFoot = true) => {
      const [x, z] = bend(u, v)
      Object.assign(person, { x, z })
      const turn = angleAt(u) + heading
      lookAround(person, turn, step)
      person.rest = Math.max(0, person.rest - step / BLEND_SECONDS)
      const distance = Math.hypot(x - camera.position.x, z - camera.position.z)
      if (Math.abs(u - eyeU) > SIGHT || Math.abs(v - eyeV) > SIGHT) return false
      // A step up to the pavement or down from it takes a moment
      const ground = isOnFoot ? groundAt(u, v) : heightAt(u, v)
      person.ground = MathUtils.damp(person.ground ?? ground, ground, 16, step)
      dummy.position.set(x, person.ground, z)
      dummy.rotation.set(0, turn, -(person.lean ?? 0))
      dummy.scale.setScalar(person.size)
      dummy.updateMatrix()
      draw(figures, person, distance)
      return true
    }

    for (const person of walkers)
      if (isRiding && step > 0 && isInDanger(rider, person)) {
        if (!(person.flight > 0)) {
          person.usual = person.clip
          changeClip(figures, person, 'run')
        }
        person.flight = 1.4
        // In front of the bike if it rides along the street, or away from it
        const way = Math.sin(rider.heading - angleAt(rider.u))
        person.direction = Math.sign(Math.abs(way) > 0.4 ? way : person.u - rider.u) || 1
        shout(FRIGHT, person)
      }
    moveWalkers(walkers, ways, rider, VIEW_END, RUN_SPEED, step)
    for (const person of walkers) {
      const { clips } = figures[person.figure]
      const { u, direction, drift } = person
      if (person.flight > 0) {
        person.flight -= step
        if (person.flight <= 0) changeClip(figures, person, person.usual)
      }
      const move = person.move * step
      person.part = (person.part + move / (clips[person.clip].stride * person.size)) % 1
      const [front, side] = PAVEMENTS[person.pavement]
      person.v = front + side * person.line
      const heading = Math.atan2(direction, side * MathUtils.clamp(drift, -1, 1))
      show(person, u, person.v, face(person, heading, step))
      const gap = Math.hypot(person.x - rider.x, person.z - rider.z)
      if (isRiding && isRinging && gap < 14) person.interest = 2.5
      if (isRiding && gap < 1.05 && Math.abs(rider.speed) > 3 && now > person.missed) {
        addNearMiss(gap - 0.55, now)
        person.missed = now + 3
        shout(ANGRY, person)
      }
    }

    for (const person of cyclists) {
      const { u, lane, heading } = placeOf(person)
      const pace = person.pace * person.speed
      if (isRiding && isInDanger(rider, person, pace, heading + angleAt(u))) {
        // Brakes, goes to the side, and shouts
        person.scared = 1.5
        shout(RIDERS, person)
      }
      person.scared = Math.max(0, person.scared - step)
      cycle(cyclists, person, step)
      // A cyclist who stops puts a foot on the street. The pedals stay where they are.
      const isWaiting = person.pace * person.speed < (person.clip === 'wait' ? 0.6 : 0.3)
      const clip = isWaiting ? 'wait' : 'ride'
      if (person.clip !== clip) changeClip(figures, person, clip, person.part)
      person.lean += ((isWaiting ? FOOT_LEAN : 0) - person.lean) * Math.min(1, 6 * step)
      if (!show(person, u, lane, heading, false)) continue
      bikes.current.setMatrixAt(bikeCount, dummy.matrix)
      // The pedals turn with the legs
      bikeModel.attributes.aPhase.array[bikeCount++] = person.part * Math.PI * 2
    }

    for (const person of passengers) {
      // The trams moved before the people, so nobody slides through the seats
      const { x, z, turn } = cabins[person.car]
      const [sin, cos] = [Math.sin(turn), Math.cos(turn)]
      person.x = x + person.place[0] * cos + person.place[1] * sin
      person.z = z - person.place[0] * sin + person.place[1] * cos
      const distance = Math.hypot(person.x - camera.position.x, person.z - camera.position.z)
      if (distance > 1.4 * SIGHT) continue
      const heading = turn + Math.PI / 2 + person.turn
      if (person.isCurious && distance < 12) person.interest = 0.6
      lookAround(person, heading, step)
      person.part = (person.part + step / figures[person.figure].clips[person.clip].seconds) % 1
      dummy.position.set(person.x, FLOOR, person.z)
      dummy.rotation.set(0, heading, 0)
      dummy.scale.setScalar(person.size)
      dummy.updateMatrix()
      draw(figures, person, distance)
    }

    let closest = null
    for (const group of groups) {
      const { people } = group
      const distance = Math.hypot(people[0].x - rider.x, people[0].z - rider.z)
      if (isRiding && step > 0 && people.some(person => isInDanger(rider, person))) {
        if (speech.current.group === group) {
          hushVoices()
          finish()
          setCaption(null)
        }
        const taken = []
        for (const person of people) {
          if (person.escape === 'run') continue
          person.goal = escapeFrom(rider, person.u, person.v, taken)
          taken.push(person.goal)
          person.escape = 'run'
          changeClip(figures, person, 'run')
        }
        shout(
          FRIGHT,
          people.find(person => isInDanger(rider, person))
        )
        Object.assign(group, { line: 0, quietUntil: Infinity, greetAt: now + 9 })
      }
      const isAway = people.some(person => person.escape)
      if (isAway) {
        for (const person of people)
          if (person.escape) runAway(figures, person, people.length, now, step)
        if (people.every(person => !person.escape)) group.quietUntil = now + 3
      }
      const teller = people[group.speaker]
      const clip = figures[teller.figure].clips[teller.clip]
      group.time += step
      // While the visitor hears the group, the lines decide who speaks
      if (people.length > 1 && !isAway && now > group.heardUntil) {
        if (distance < SILENT) {
          if (teller.clip !== 'listen') changeClip(figures, teller, 'listen')
        } else if (group.time > clip.seconds * 0.9)
          giveWord(figures, group, (group.speaker + 1) % people.length)
      }
      if (isRiding && distance < LOAD) {
        for (const [id] of group.talks[group.talk].lines) loadVoice(id)
        for (const [id] of TO_VISITOR) loadVoice(id)
      }
      for (const person of people) {
        const { seconds } = figures[person.figure].clips[person.clip]
        if (!person.escape) person.part = (person.part + step / seconds) % 1
        if (isRiding && (distance < 4 || (isRinging && distance < 14)))
          person.interest = Math.max(person.interest, 0.6)
        const heading =
          person.escape === 'wait' || person === speech.current.greeter
            ? Math.atan2(rider.x - person.x, rider.z - person.z) - angleAt(person.u)
            : person.escape
            ? Math.atan2(person.goal[0] - person.u, person.goal[1] - person.v)
            : person.heading
        show(person, person.u, person.v, face(person, heading, step))
      }
      const isTalking = distance < EAR && now > group.quietUntil
      const isGreeting = !isTalking && !isAway && distance < GREET && now > group.greetAt
      if ((isTalking || isGreeting) && (!closest || distance < closest.distance))
        closest = { group, distance, isGreeting }
    }
    if (isRiding && closest && !speech.current.text) {
      const { group, isGreeting } = closest
      const { people } = group
      if (isGreeting) {
        // They take turns, and nobody says the same words twice in a row
        const speaker = group.greetings++ % people.length
        const person = people[speaker]
        const own = TO_VISITOR.filter(([, sex]) => sex === FIGURES[person.figure][1])
        const [id, , text] = own[speech.current.greetings++ % own.length]
        giveWord(figures, group, speaker)
        say(id, text, person, group)
        speech.current.greeter = person
        group.greetAt = speech.current.until + GREET_PAUSE
      } else {
        const { lines } = group.talks[group.talk]
        const [id, speaker, text] = lines[group.line]
        giveWord(figures, group, speaker)
        say(id, text, people[speaker], group)
        group.line = (group.line + 1) % lines.length
        if (!group.line) {
          group.talk = (group.talk + 1) % group.talks.length
          group.quietUntil = speech.current.until + QUIET_SECONDS
          group.greetAt = speech.current.until + GREET_AFTER
        }
      }
    }

    for (const { meshes } of figures)
      for (const mesh of meshes) {
        mesh.visible = mesh.count > 0
        if (!mesh.visible) continue
        const { aPose, aBefore, aTint, aLook, aMouth } = mesh.geometry.attributes
        for (const attribute of [aPose, aBefore, aTint, aLook, aMouth, mesh.instanceMatrix]) {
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

/** Cyclists go around the visitor or wait behind the bike. `limit` is the share of the own speed that is possible. */
function stepAside(person, limit, step) {
  const ahead = (rider.u - person.u) * person.direction
  const beside = rider.v - person.v
  // After the bell people make place earlier
  const isClose = Math.abs(ahead) < (person.interest > 0 ? 8 : 4) && Math.abs(beside) < 1.3
  const isBehind = ahead > 0 && ahead < 6 && Math.abs(beside) < 1.1
  const share = isBehind ? rider.speed / person.pace : person.scared > 0 ? limit * 0.4 : limit
  person.speed += (Math.min(1, Math.max(0, share)) - person.speed) * Math.min(1, 3 * step)
  const outside = Math.sign(-beside || 1) * (person.scared > 0 ? 1.1 : 0.8)
  person.aside += ((isClose ? outside : 0) - person.aside) * Math.min(1, 4 * step)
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
  stepAside(person, isWaiting ? 0 : gapSpeed(people, person), step)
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
