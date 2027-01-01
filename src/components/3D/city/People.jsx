import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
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
  sRGBEncoding,
  Vector3
} from 'three'
import { captionAtom, repliesAtom } from '@/atoms/ride'
import { isTouchDevice } from '@/loading'
import { hasBodyRoom, heightAt, isWalkable } from '../ride/map'
import { obstacles } from '../ride/chase'
import { bike as rider, isOutside, journey, shared, weather } from '../ride/journey'
import { addNearMiss } from '../ride/nearMiss'
import { settings } from '../ride/settings'
import { escapeFrom, isInDanger } from '../ride/danger'
import { closeTo, pushAside, stepTo } from '../ride/solids'
import { hushVoices, loadVoice, playVoice, updatePhones, updateVoices } from '../ride/sound'
import { addBikeLights, buildStreetBike, FOOT_LEAN } from '../Bicycle'
import {
  createFigure,
  FIGURE_FILES,
  FIGURE_PICTURES,
  FIGURES,
  LEVELS,
  rowsAt,
  unpack
} from './figures'
import { cabins, placePassengers } from './cabins'
import { DRIVER_SCALE, DRIVER_SEATS } from './seats'
import { createWay, moveCrowd, REACH, RUN_SPEED } from './crowd'
import { setMovingLights } from './lights'
import { addGlow } from './materials'
import { createRandom } from './random'
import { CALLERS, captionOf, GROUPS, PEOPLE, replyOf, RIDERS, talkId, WALKERS } from './talks'
import { REPLIES, TALK_REPLIES } from './replies'
import { languageOf } from './language'
import { chat } from '../ride/chat'
import { traffic } from '../ride/parking'
import * as parking from '../ride/parking'
import { hero, visit } from '../ride/visit'
import { hitSomebody } from '../ride/crash'
import { drive } from '../ride/drive'
import { moveKnock, poseOf } from '../ride/knock'
import { chooseLine, createMemory, FRIGHT } from './speech'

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
  return addGlow(material)
}

/** Somebody who walks or rides through the streets around the visitor. */
function createWalkers(count, extra) {
  const random = createRandom(91)
  return Array.from({ length: count + extra }, (_, i) => ({
    ...createSpeaker(WALKERS, random, i),
    ...createWay('walkers', random, random.between(1.02, 1.42), i >= count),
    clip: random.pick(['walk', 'walk', 'stroll', 'calls']),
    /** The clip after the run from the bike, and seconds that are left of the run to the place `escape`. */
    usual: null,
    flight: 0,
    escape: null,
    radius: 0.4
  }))
}

function createCyclists(count) {
  const random = createRandom(53)
  return Array.from({ length: count }, (_, i) => ({
    ...createSpeaker(RIDERS, random, i),
    ...createWay('cyclists', random, random.between(3.6, 5.2)),
    /** Share of the own speed that is possible now. */
    limit: 1,
    /** The bike leans to the foot on the street, in radians. */
    lean: 0,
    /** Seconds that a cyclist still brakes for the bike of the visitor. */
    scared: 0,
    clip: 'ride',
    space: 1.1,
    radius: 0.6
  }))
}

/** The headscarf is easy to recognize, so this model comes back less often than the others. */
const RARE = FIGURES.findIndex(([name]) => name === 'female-06')
/** The rare model stays in one of four rounds. In the other rounds another woman takes its place. */
function pickFigure(figure, i) {
  const round = Math.floor(i / FIGURES.length)
  return figure === RARE && round % 4 !== 1 ? 1 + 2 * (round % 5) : figure
}

/** Somebody with the voice and the lines of one of the `people` of the same sex. */
function createSpeaker(people, random, i) {
  const person = createPerson(random, i)
  const names = Object.keys(people).filter(name => people[name].sex === FIGURES[person.figure][1])
  return { ...person, name: names[Math.floor(i / 2) % names.length], language: languageOf(i) }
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
  /** The name in `talks.js`, for the voice and the lines. */
  name: null,
  shouts: 0,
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

/** The groups with a fixed place: two people in front of the house, and the two who speak Persian close to it. */
const FIXED_GROUPS = { 0: 1, 5: 13 }
/** Groups that stand and talk. One tells, the others listen, and then somebody else goes on. */
function createGroups(talks) {
  const random = createRandom(29)
  let next = 0
  const placed = []
  const places = talks.map((place, i) => ({ place, fixed: FIXED_GROUPS[i] }))
  GROUPS.forEach(
    ({ place }, fixed) => place && places.push({ place: [place.x, place.z, 0], fixed })
  )
  return places.map(({ place: [x, z, facing], fixed }, i) => {
    // Each fifth place has somebody with a phone
    const isCall = fixed === undefined && i % 5 === 4
    const [all, place] = isCall ? [CALLERS, GROUPS.length] : [GROUPS, 0]
    // The visitor must not meet the same people in the next street, so the farthest ones come here
    const farness = all.map((_, k) =>
      Math.min(
        ...placed
          .filter(({ id }) => id === place + k)
          .map(other => Math.hypot(other.x - x, other.z - z))
      )
    )
    const first = fixed ?? farness.indexOf(Math.max(...farness))
    placed.push({ id: place + first, x, z })
    const { cast, talks: own, language = null } = all[first]
    const size = cast.length
    const turn = facing + random.between(-0.5, 0.5)
    const radius = size > 2 ? 0.62 : 0.47
    const people = Array.from({ length: size }, (_, k) => {
      const angle = turn + (k / size) * Math.PI * 2 + Math.PI / 2
      const [dx, dz] = size > 1 ? [Math.sin(angle) * radius, Math.cos(angle) * radius] : [0, 0]
      const person = createPerson(random, next++)
      return {
        ...person,
        name: cast[k],
        memory: createMemory(REPLIES[cast[k]].line),
        figure: figureOf(person.figure, PEOPLE[cast[k]].sex),
        x: x + dx,
        z: z + dz,
        // To the middle of the group, or to the street
        heading: size > 1 ? angle + Math.PI : facing,
        home: [x + dx, z + dz],
        /** null, or 'run' from the bike to `goal`, 'wait' there, and 'back' to the group. */
        escape: null,
        goal: null,
        knock: null,
        /** Direction of the last step, and seconds of the way to `goal`. */
        way: 0,
        tried: 0,
        waitUntil: 0,
        clip: size > 1 ? (k ? 'listen' : 'talk') : 'phone',
        radius: 0.35
      }
    })
    return {
      people,
      /** Their talks. `talk` is the one of now, and `line` the line in it. The files have the number `id`. */
      talks: own,
      /** Some groups always talk to each other in this language. */
      ownLanguage: language,
      id: place + first,
      talk: 0,
      line: 0,
      /** From this time on, somebody can say something to the visitor. */
      greetAt: 0,
      greetings: 0,
      /** Lines that the group said to the visitor in this visit. `OPENING` when the opening is ready. */
      opening: 0,
      /** How often the visitor came here, and whether they are still here. */
      visit: 0,
      /** The language of this visit, 'nl', 'en' or 'fa'. Nobody changes it in the middle of a call. Null while the visitor is far. */
      language: null,
      hasVisitor: false,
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
const LOAD = 28
/** From this distance on, the lines for the visitor load. */
const LOAD_OWN = 20
/** Farther than this, the visitor is gone. */
const LEFT = 22
/** Farther than this, the visitor cannot answer. Seconds in which the visitor can pick an answer. */
const CHAT = 8
const CHAT_SECONDS = 10
/** Where the visitor is now, on the bike or on foot: the people look there, and speak to it. */
const me = { x: 0, z: 0, speed: 0, heading: 0 }

/** The visitor, as somebody who speaks. */
const visitor = { x: 0, z: 0, mouth: [0, 0] }
/** Length of a line without a voice, and the time between two lines. */
const LINE_SECONDS = 3.5
const LINE_GAP = 0.35
/** After a talk, the group is quiet for this time. */
const QUIET_SECONDS = 25
/** Closer than this, somebody speaks to the visitor. */
const GREET = 9
/** A group first says up to this many lines to a visitor who comes, and only then goes on with its own talk. */
const OPENING = 3
/** Seconds between the lines of the opening, before the first words after a talk, and after all other words. */
const OPENING_PAUSE = 0.4
const GREET_AFTER = 1
const GREET_PAUSE = 3.2
/** Closer than this, people only move like speakers when the visitor hears them. */
const SILENT = 20
const SPEAKERS = { ...PEOPLE, ...WALKERS, ...RIDERS }
/** Places of the first and the last line in `WALKERS` for a bike on the pavement, and for a bike in danger. */
const ON_PAVEMENT = [0, 1]
const SCARED = [2, 3]
const RETURN_SPEED = 1.2
/** Places between the door of the house and the bike where nobody walks before the ride. */
const DOOR_WAY = [
  [1.4, 1],
  [1.6, 2.2],
  [2.4, 3.6]
].map(([x, z]) => ({ x, z, space: 2, room: 2.2 }))
/** People on the streets around the visitor. The `extra` ones only walk where it is busy, see `crowd.js`. */
const COUNTS = isTouchDevice
  ? { walkers: 30, extra: 14, cyclists: 10 }
  : { walkers: 44, extra: 32, cyclists: 14 }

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
const seat = new Object3D()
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

/** Somebody who holds a phone at the ear, on foot, in a tram, or in one place. */
const isOnPhone = ({ clip }) => clip === 'phone' || clip === 'calls'

/** Turns the body to a heading. Nobody turns around at once. */
function face(person, heading, step) {
  person.facing ??= heading
  const turn = MathUtils.euclideanModulo(heading - person.facing + Math.PI, Math.PI * 2) - Math.PI
  return (person.facing += turn * Math.min(1, 9 * step))
}

/** Seconds after which somebody who cannot come back to the group stays where they are. */
const RETURN_SECONDS = 12

/** What the body does in each phase of `knock.js`. The arms and legs move in the air. */
const KNOCK_CLIPS = { fall: 'run', lie: 'listen' }
/** Loops of the clip in one second of a fall. */
const FLAIL = 1.7
/** One frame of somebody who fell. They stay down, so it returns false. */
function moveFallen(figures, person, step) {
  if (moveKnock(person, step)) return true
  const { phase } = person.knock
  const clip = KNOCK_CLIPS[phase]
  if (person.clip !== clip) changeClip(figures, person, clip)
  if (phase === 'fall') person.part = (person.part + FLAIL * step) % 1
  return false
}

/** Somebody of a group runs away, waits until the bike is gone, and walks back. `near` are the people who can be in the way. */
function runAway(figures, person, size, near, now, step) {
  const { clips } = figures[person.figure]
  const clip = clips[person.clip]
  if (person.escape === 'wait') {
    person.part = (person.part + step / clip.seconds) % 1
    const gap = Math.hypot(me.x - person.home[0], me.z - person.home[1])
    const isGone = gap > 2.5 || Math.abs(me.speed) < 1
    if (now < person.waitUntil || !isGone) return
    Object.assign(person, { escape: 'back', goal: person.home, tried: 0 })
    changeClip(figures, person, 'walk')
    return
  }
  const { x, z } = person
  const isRunning = person.escape === 'run'
  const traffic = closeTo(person, [...obstacles.trams, ...obstacles.cars], 12)
  const solids = [...traffic, ...closeTo(person, obstacles.fixed, 3)]
  const length = (isRunning ? RUN_SPEED : RETURN_SPEED) * step
  const move = stepTo(person, person.goal, length, { isOpen: hasBodyRoom, solids, people: near })
  person.part = (person.part + move / (clip.stride * person.size)) % 1
  if (move) person.way = Math.atan2(person.x - x, person.z - z)
  const isThere = Math.hypot(person.goal[0] - person.x, person.goal[1] - person.z) < 0.04
  person.tried += step
  // Somebody who is on the way back waits until the way is free again
  if (!isThere && (move || !isRunning) && person.tried < RETURN_SECONDS) return
  if (isRunning) Object.assign(person, { escape: 'wait', waitUntil: now + 2.5, interest: 4 })
  else person.escape = null
  changeClip(figures, person, person.escape || size > 1 ? 'listen' : 'phone')
}

const place = new Vector3()
/** True when the head or the hips of a person are in the picture. */
const isInView = ({ x, z, ground = 0 }, camera) =>
  [1.6, 1].some(height => {
    place.set(x, ground + height, z).project(camera)
    return Math.abs(place.x) < 1 && Math.abs(place.y) < 1 && place.z < 1
  })

/** Turns the head to the visitor while the person is interested. */
function lookAround(person, heading, step) {
  person.interest = Math.max(0, person.interest - step)
  const wanted = Math.atan2(me.x - person.x, me.z - person.z) - heading
  const angle = MathUtils.euclideanModulo(wanted + Math.PI, Math.PI * 2) - Math.PI
  const goal = person.interest > 0 && Math.abs(angle) < 1.9 ? MathUtils.clamp(angle, -1.1, 1.1) : 0
  person.look += (goal - person.look) * Math.min(1, 5 * step)
}

/** `talks` are the places of the groups: [x, z, turn]. */
export function People({ talks }) {
  const walkers = useMemo(() => createWalkers(COUNTS.walkers, COUNTS.extra), [])
  const cyclists = useMemo(() => createCyclists(COUNTS.cyclists), [])
  const random = useMemo(() => createRandom(7), [])
  const groups = useMemo(() => createGroups(talks), [talks])
  const passengers = useMemo(createPassengers, [])
  const drivers = useMemo(() => ({ byCar: new Map(), random: createRandom(53), own: null }), [])
  const everybody = useMemo(
    () => [...walkers, ...passengers, ...groups.flatMap(({ people }) => people)],
    [groups]
  )
  const figures = useFigures(
    // Nobody sees all passengers and groups of the map at once
    Math.ceil((walkers.length + cyclists.length + 160) / 4)
  )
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
    mute: null,
    isShout: false,
    shouts: 0,
    /** What the visitor can answer: who asked, the words, and the button that the visitor picked. */
    offer: null,
    /** How many visits to a group have a language. */
    visits: 0
  })
  const setCaption = useSetAtom(captionAtom)
  const setReplies = useSetAtom(repliesAtom)

  useLayoutEffect(() => {
    const talkers = groups.flatMap(({ people }) => people)
    Object.assign(obstacles, { walkers, cyclists, talkers })
    for (const person of cyclists) person.sex = FIGURES[person.figure][1]
    traffic.cyclists = cyclists
  }, [groups])

  useEffect(
    () =>
      setMovingLights('cyclists', add => {
        for (const { x, z, turn, ground = 0, knock } of cyclists)
          if (!knock) addBikeLights(add, x, ground, z, turn)
      }),
    [cyclists]
  )

  /** The visitor: on foot, or on the bike when it rides. The view from the eyes has no body. */
  function drawVisitor(step, camera, isRiding) {
    if (journey.phase === 'walk' || (isRiding && (journey.isFirstPerson || drive.isOn))) return
    const wanted = isRiding
      ? rider.foot > 0.5 && Math.abs(rider.speed) < 0.4
        ? 'wait'
        : 'ride'
      : hero.want
    if (hero.clip !== wanted) changeClip(figures, hero, wanted, hero.part)
    const clip = figures[hero.figure].clips[wanted]
    if (isRiding) hero.part = MathUtils.euclideanModulo(rider.crank / (Math.PI * 2), 1)
    else if (clip.stride) hero.part = (hero.part + hero.moved / (clip.stride * hero.size)) % 1
    else if (clip.seconds) hero.part = (hero.part + step / clip.seconds) % 1
    hero.rest = Math.max(0, hero.rest - step / BLEND_SECONDS)
    if (isRiding && visit.rider) {
      dummy.position.copy(visit.rider.position)
      dummy.rotation.copy(visit.rider.rotation)
    } else {
      dummy.position.set(hero.x, hero.y, hero.z)
      dummy.rotation.set(0, hero.heading, 0)
    }
    dummy.scale.setScalar(hero.size)
    dummy.updateMatrix()
    draw(
      figures,
      hero,
      Math.hypot(dummy.position.x - camera.position.x, dummy.position.z - camera.position.z)
    )
  }

  useFrame(({ camera, clock }, delta) => {
    const step = shared.isStill ? 0 : Math.min(delta, 0.1)
    const now = clock.elapsedTime
    const isRiding = journey.phase === 'ride'
    // The visitor on foot in the street speaks with the people, as on the bike
    const isOut = isRiding || (journey.phase === 'street' && !hero.inside)
    const who = isRiding ? rider : hero
    Object.assign(me, { x: who.x, z: who.z, speed: who.speed, heading: who.heading })
    const canTalk = settings.isTalkAllowed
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
    const sayOwn = (person, line, group) => {
      const { language } = group ?? person
      const words = captionOf(SPEAKERS[person.name].lines[line], language)
      say(`${language}/${person.name}-${line}`, words, person, group)
    }
    const loadOwn = (person, language) => {
      const { length } = SPEAKERS[person.name].lines
      for (let i = 0; i < length; i++) loadVoice(`${language}/${person.name}-${i}`)
    }
    const loadReplies = (id, options) =>
      options.forEach(([mine, then], i) => {
        loadVoice(replyOf(mine, `${id}-me-${i}`).id)
        loadVoice(replyOf(then, `${id}-then-${i}`).id)
      })
    /** Shows buttons with answers to the line that somebody says now. */
    const askVisitor = (group, person, id, options) => {
      Object.assign(chat, { choice: null, isOpen: true })
      const until = speech.current.until + CHAT_SECONDS
      speech.current.offer = { group, person, id, options, until, choice: null, isAsked: false }
      setReplies(
        options.map(([mine]) => captionOf(mine, replyOf(mine).language).replace(/[“”]/g, ''))
      )
    }
    const endChat = () => {
      speech.current.offer.group.greetAt = Math.max(now, speech.current.until) + GREET_PAUSE
      speech.current.offer = null
      setReplies(null)
    }
    /**
     * One person complains about the bike, with one of the lines from `first` to `last`. The others wait, so they
     * do not all shout together.
     */
    const shout = (person, first, last) => {
      person.interest = 3
      if (!canTalk || now < person.calmAt || speech.current.isShout) return
      if (!isInView(person, camera)) return
      person.calmAt = now + 6
      hushVoices()
      // A group has one language, somebody who passes has their own
      const group = groups.find(({ people }) => people.includes(person))
      if (group) person.language = group.language ?? 'en'
      sayOwn(person, first + (person.shouts++ % (last - first + 1)))
      speech.current.isShout = true
    }
    updateVoices(camera)
    if (!canTalk && speech.current.text) {
      hushVoices()
      finish()
      setCaption(null)
    }
    if (speech.current.mute)
      // Without the voice, the mouth moves in the rhythm of a sentence
      speech.current.mute.mouth = [Math.abs(Math.sin(now * 9.1) * Math.sin(now * 5.3 + 1)), 0]
    if (speech.current.text && now > speech.current.until) {
      finish()
      setCaption(null)
    }
    Object.assign(visitor, { x: me.x, z: me.z })
    const { offer } = speech.current
    if (offer) {
      const { group, person, id, options } = offer
      const isGone =
        !isOut ||
        !canTalk ||
        speech.current.isShout ||
        group.people.some(({ escape, knock }) => escape || knock) ||
        Math.hypot(person.x - me.x, person.z - me.z) > CHAT
      if (offer.choice === null && chat.choice !== null) {
        offer.choice = chat.choice
        chat.partner = person
        setReplies(null)
      }
      if (isGone || (offer.choice === null && now > offer.until)) endChat()
      else if (offer.choice !== null && !speech.current.text) {
        const [mine, then] = options[offer.choice]
        if (!offer.isAsked) {
          offer.isAsked = true
          const { id: file, language } = replyOf(mine, `${id}-me-${offer.choice}`)
          say(file, `You: ${captionOf(mine, language)}`, visitor, group)
        } else {
          giveWord(figures, group, group.people.indexOf(person))
          const { id: file, language } = replyOf(then, `${id}-then-${offer.choice}`)
          say(file, captionOf(then, language), person, group)
          speech.current.greeter = person
          // The group goes on in the language of the visitor. A call does not change.
          if (group.people.length > 1) group.language = language
          endChat()
        }
      }
    }
    // The last words come after the offer
    if (!speech.current.offer && speech.current.greeter !== chat.partner) chat.partner = null
    chat.isOpen = Boolean(speech.current.offer || chat.partner)
    for (const { meshes } of figures) for (const mesh of meshes) mesh.count = 0
    let bikeCount = 0
    // The haze hides people who are far away. They walk on, but nobody draws them.
    const show = (person, turn) => {
      const { x, z } = person
      const distance = Math.hypot(x - camera.position.x, z - camera.position.z)
      if (distance > SIGHT) return false
      lookAround(person, turn, step)
      person.rest = Math.max(0, person.rest - step / BLEND_SECONDS)
      const { pitch, height } = person.knock ? poseOf(person.knock) : { pitch: 0, height: 0 }
      dummy.position.set(x, heightAt(x, z) + height, z)
      dummy.rotation.set(pitch, turn, person.knock ? 0 : -(person.lean ?? 0), 'YXZ')
      dummy.scale.setScalar(person.size)
      dummy.updateMatrix()
      draw(figures, person, distance)
      return true
    }

    drawVisitor(step, camera, isRiding)

    /** True when the car of the visitor hits somebody now. */
    const isHit = (person, hasBike) => isRiding && step > 0 && hitSomebody(person, rider, hasBike)
    for (const person of walkers)
      if (isHit(person)) {
        person.usual ??= person.clip
        shout(person, ...SCARED)
      } else if (isRiding && step > 0 && !person.knock && isInDanger(rider, person)) {
        if (!(person.flight > 0)) {
          person.usual ??= person.clip
          person.escape = escapeFrom(rider, person.x, person.z)
          changeClip(figures, person, 'run')
        }
        person.flight = 0.9
        shout(person, ...SCARED)
      }
    const eye = {
      ...{ x: me.x, z: me.z, turn: me.heading, speed: me.speed },
      isVisible: (x, z) => isInView({ x, z, ground: 0 }, camera)
    }
    // While Jafar walks from the door to the bike, walkers keep that way free. On foot the visitor walks anywhere,
    // and a closed doorway would trap the people who walk along the house.
    const doorWay = journey.phase === 'walk' ? DOOR_WAY : []
    const traffic = [...obstacles.trams, ...obstacles.cars]
    // The visitor on foot is somebody too: the people of the street keep away from the body
    const onFoot = isRiding || hero.inside ? [] : [{ x: hero.x, z: hero.z, space: 0.9, room: 0.9 }]
    const talkers = groups.filter(({ isClose }) => isClose).flatMap(({ people }) => people)
    moveCrowd('walkers', walkers, eye, [cyclists, talkers, doorWay, onFoot], traffic, random, step)
    for (const person of walkers) {
      const { clips } = figures[person.figure]
      if (person.knock && !moveFallen(figures, person, step)) {
        show(person, person.facing)
        continue
      }
      if (person.usual && person.flight <= 0) {
        changeClip(figures, person, person.usual)
        person.usual = null
      }
      const move = person.length ?? 0
      person.part = (person.part + move / (clips[person.clip].stride * person.size)) % 1
      show(person, face(person, person.turn, step))
      const gap = Math.hypot(person.x - me.x, person.z - me.z)
      if (isRiding && isRinging && gap < 14) person.interest = 2.5
      if (isOut && gap < LOAD_OWN) loadOwn(person, person.language)
      if (isRiding && gap < 0.85 && Math.abs(rider.speed) > 4 && now > person.missed) {
        addNearMiss(gap - 0.55, now)
        person.missed = now + 3
        shout(person, ...ON_PAVEMENT)
      }
    }

    for (const person of cyclists) {
      if (isHit(person, true)) shout(person, 0, RIDERS[person.name].lines.length - 1)
      else if (isRiding && !person.knock && isInDanger(rider, person, person.move, person.turn)) {
        // Brakes, goes to the side, and shouts
        person.scared = 0.8
        shout(person, 0, RIDERS[person.name].lines.length - 1)
      }
      person.scared = Math.max(0, person.scared - step)
      person.limit = person.scared > 0 ? 0.4 : 1
    }
    moveCrowd('cyclists', cyclists, eye, [walkers, talkers, onFoot], traffic, random, step)
    const drawBike = person => {
      bikes.current.setMatrixAt(bikeCount, dummy.matrix)
      // The pedals turn with the legs
      bikeModel.attributes.aPhase.array[bikeCount++] = person.part * Math.PI * 2
    }
    for (const person of cyclists) {
      if (person.knock && !moveFallen(figures, person, step)) {
        if (!show(person, person.facing)) continue
        // The bike lies next to its rider
        const { x, z, turn, roll } = person.knock.bike
        dummy.position.set(x, heightAt(x, z), z)
        dummy.rotation.set(0, turn, roll, 'YXZ')
        dummy.updateMatrix()
        drawBike(person)
        continue
      }
      person.part = (person.part + ((person.length ?? 0) * 1.25) / (Math.PI * 2)) % 1
      // A cyclist who stops puts a foot on the street. The pedals stay where they are.
      const isWaiting = person.move < (person.clip === 'wait' ? 0.6 : 0.3)
      const clip = isWaiting ? 'wait' : 'ride'
      if (person.clip !== clip) changeClip(figures, person, clip, person.part)
      person.lean += ((isWaiting ? FOOT_LEAN : 0) - person.lean) * Math.min(1, 6 * step)
      if (!show(person, face(person, person.turn, step))) continue
      drawBike(person)
    }

    for (const person of passengers) {
      // The trams moved before the people, so nobody slides through the seats
      const { x, y, z, turn, slope } = cabins[person.car]
      const [sin, cos] = [Math.sin(turn), Math.cos(turn)]
      person.x = x + person.place[0] * cos + person.place[1] * sin
      person.z = z - person.place[0] * sin + person.place[1] * cos
      const distance = Math.hypot(person.x - camera.position.x, person.z - camera.position.z)
      if (distance > 1.4 * SIGHT) continue
      const heading = turn + Math.PI / 2 + person.turn
      if (person.isCurious && distance < 12) person.interest = 0.6
      lookAround(person, heading, step)
      person.part = (person.part + step / figures[person.figure].clips[person.clip].seconds) % 1
      dummy.position.set(person.x, y + person.place[0] * slope, person.z)
      dummy.rotation.set(0, heading, 0)
      dummy.scale.setScalar(person.size)
      dummy.updateMatrix()
      draw(figures, person, distance)
    }

    // Somebody sits behind the wheel of each car that drives, and of the car of the visitor
    const driveSeat = (person, matrix, kind, distance) => {
      const [across, along, high] = DRIVER_SEATS[kind]
      seat.position.set(across, high, along)
      seat.scale.setScalar(person.size * DRIVER_SCALE)
      seat.updateMatrix()
      dummy.matrix.multiplyMatrices(matrix, seat.matrix)
      draw(figures, person, distance)
    }
    for (const car of parking.traffic.cars) {
      if (!car.isNear || car.kindIndex === undefined) continue
      if (!car.driver) {
        const person = createPerson(drivers.random, drivers.byCar.size)
        person.figure = figureOf(person.figure, car.sex)
        person.clip = 'sit'
        car.driver = person
        drivers.byCar.set(car, person)
      }
      const person = car.driver
      const distance = Math.hypot(car.x - camera.position.x, car.z - camera.position.z)
      if (distance > 1.4 * SIGHT) continue
      Object.assign(person, { x: car.x, z: car.z })
      if (distance < 12) person.interest = Math.max(person.interest, 0.3)
      lookAround(person, car.turn, step)
      person.part = (person.part + step / figures[person.figure].clips.sit.seconds) % 1
      driveSeat(person, car.matrix, car.kindIndex, distance)
    }
    const own = parking.traffic.driven?.[drive.kind]
    if (isRiding && drive.isOn && own?.isNear) {
      drivers.own ??= {
        ...createPerson(drivers.random, 999),
        figure: hero.figure,
        tint: hero.tint ?? [1, 1, 1],
        clip: 'sit',
        size: 1
      }
      const person = drivers.own
      person.part = (person.part + step / figures[person.figure].clips.sit.seconds) % 1
      const distance = Math.hypot(rider.x - camera.position.x, rider.z - camera.position.z)
      driveSeat(person, own.matrix, drive.kind, distance)
    }

    let closest = null
    const crowd = [...walkers, ...cyclists, ...talkers]
    for (const group of groups) {
      const { people } = group
      const { focus } = journey
      const distance = Math.hypot(people[0].x - focus.x, people[0].z - focus.z)
      group.isClose = distance < REACH
      // Nobody sees or hears this group
      if (!group.isClose) {
        if (distance > LEFT && group.hasVisitor)
          Object.assign(group, { hasVisitor: false, opening: 0, visit: group.visit + 1 })
        group.language = null
        continue
      }
      const isScared = person => !person.knock && isInDanger(rider, person)
      const interrupt = () => {
        if (speech.current.group !== group) return
        hushVoices()
        finish()
        setCaption(null)
      }
      for (const person of people)
        if (isHit(person)) {
          interrupt()
          person.escape = null
          shout(person, FRIGHT, FRIGHT)
          Object.assign(group, { line: 0, quietUntil: Infinity, greetAt: now + 9 })
        }
      if (isRiding && step > 0 && people.some(isScared)) {
        const first = people.find(isScared)
        interrupt()
        const taken = []
        for (const person of people) {
          if (person.escape === 'run' || person.knock) continue
          person.goal = escapeFrom(rider, person.x, person.z, taken)
          taken.push(person.goal)
          Object.assign(person, { escape: 'run', way: person.facing ?? person.heading, tried: 0 })
          changeClip(figures, person, 'run')
        }
        shout(first, FRIGHT, FRIGHT)
        Object.assign(group, { line: 0, quietUntil: Infinity, greetAt: now + 9 })
      }
      for (const person of people)
        if (person.knock && moveFallen(figures, person, step)) {
          Object.assign(person, { escape: 'back', goal: person.home, tried: 0 })
          changeClip(figures, person, 'walk')
        }
      const isAway = people.some(({ escape, knock }) => escape || knock)
      if (isAway) {
        for (const person of people)
          if (person.escape) {
            runAway(figures, person, people.length, closeTo(person, crowd, 2), now, step)
            pushAside(person, closeTo(person, traffic, 6), isWalkable, step)
          }
        if (people.every(({ escape, knock }) => !escape && !knock)) group.quietUntil = now + 3
      }
      const teller = people[group.speaker]
      const clip = figures[teller.figure].clips[teller.clip]
      group.time += step
      // While the visitor hears the group, the lines decide who speaks
      if (people.length > 1 && !isAway && now > group.heardUntil) {
        if (distance < SILENT && canTalk) {
          if (teller.clip !== 'listen') changeClip(figures, teller, 'listen')
        } else if (group.time > clip.seconds * 0.9)
          giveWord(figures, group, (group.speaker + 1) % people.length)
      }
      if (distance > LOAD + 8) group.language = null
      else if (isOut && distance < LOAD) {
        const { id, talk, talks } = group
        group.language ??= languageOf(speech.current.visits++)
        const language = group.ownLanguage ?? group.language
        talks[talk].forEach((_, line) => loadVoice(`${language}/${talkId(id, talk, line)}`))
        if (!talk && TALK_REPLIES[id]) loadReplies(talkId(id, talk), TALK_REPLIES[id].options)
      }
      if (isOut && distance < LOAD_OWN)
        for (const person of people) {
          const { line, options } = REPLIES[person.name]
          loadOwn(person, group.language)
          loadReplies(`${person.name}-${line}`, options)
        }
      if (group.hasVisitor && distance > LEFT) {
        Object.assign(group, { hasVisitor: false, opening: 0, visit: group.visit + 1 })
      }
      for (const person of people) {
        const { seconds } = figures[person.figure].clips[person.clip]
        if (person.knock) {
          show(person, person.facing)
          continue
        }
        if (!person.escape) person.part = (person.part + step / seconds) % 1
        if (isOut && (distance < 4 || (isRinging && distance < 14)))
          person.interest = Math.max(person.interest, 0.6)
        const heading =
          person.escape === 'wait' ||
          person === speech.current.greeter ||
          person === speech.current.offer?.person
            ? Math.atan2(me.x - person.x, me.z - person.z)
            : person.escape
            ? person.way
            : person.heading
        show(person, face(person, heading, step))
      }
      // The visitor comes first, also when the group did not finish its own talk
      const isOpening = group.opening < OPENING && !group.line
      const isTalking = distance < EAR && now > group.quietUntil && !isOpening
      const isGreeting = !isTalking && !isAway && distance < GREET && now > group.greetAt
      // Nobody speaks from behind the visitor
      const isSeen = (isTalking || isGreeting) && people.some(person => isInView(person, camera))
      if (isSeen && (!closest || distance < closest.distance))
        closest = { group, distance, isGreeting }
    }
    if (isOut && canTalk && closest && !speech.current.text && !speech.current.offer) {
      const { group, isGreeting } = closest
      const { people } = group
      if (isGreeting) {
        // They take turns, but only those in the picture
        let speaker
        do speaker = group.greetings++ % people.length
        while (!isInView(people[speaker], camera))
        // The person who said hello also asks the question
        if (group.opening < OPENING - 1) group.greetings--
        const person = people[speaker]
        const { visit } = group
        const { length } = PEOPLE[person.name].lines
        const line = chooseLine(person.memory, length, { visit, isRaining: weather.rain > 0.3 })
        group.hasVisitor = true
        giveWord(figures, group, speaker)
        sayOwn(person, line, group)
        const replies = REPLIES[person.name]
        if (line === replies.line)
          askVisitor(group, person, `${person.name}-${line}`, replies.options)
        speech.current.greeter = person
        const isReady = line === replies.line || group.opening >= OPENING
        group.opening = isReady ? OPENING : group.opening + 1
        group.greetAt =
          speech.current.until + (group.opening < OPENING ? OPENING_PAUSE : GREET_PAUSE)
      } else {
        const lines = group.talks[group.talk]
        const [speaker, line] = lines[group.line]
        giveWord(figures, group, speaker)
        const { id, talk } = group
        const language = group.ownLanguage ?? group.language
        const file = `${language}/${talkId(id, talk, group.line)}`
        say(file, captionOf(line, language), people[speaker], group)
        group.line = (group.line + 1) % lines.length
        if (!group.line) {
          const replies = talk === 0 && closest.distance < CHAT && TALK_REPLIES[id]
          if (replies && isInView(people[replies.speaker], camera))
            askVisitor(group, people[replies.speaker], talkId(id, talk), replies.options)
          group.talk = (group.talk + 1) % group.talks.length
          group.quietUntil = speech.current.until + QUIET_SECONDS
          group.greetAt = speech.current.until + GREET_AFTER
        }
      }
    }

    // People who stand still for reduced motion have no call
    if (step)
      updatePhones(
        canTalk ? everybody.filter(isOnPhone) : [],
        camera,
        isOutside(),
        ({ figure }) => FIGURES[figure][1]
      )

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

useLoader.preload(FileLoader, FIGURE_FILES, loader => loader.setResponseType('arraybuffer'))
useTexture.preload(FIGURE_PICTURES)
