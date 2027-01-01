import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useAtom, useAtomValue, useSetAtom } from 'jotai'
import { CanvasTexture, Euler, MathUtils, Matrix4, Quaternion, sRGBEncoding, Vector3 } from 'three'
import { avatarCurrentAnimationAtom } from '@/atoms/3d'
import { targetAtom, talkAtom } from '@/atoms/visit'
import { gameAtom, restartAtom } from '@/atoms/game'
import { currentSectionAtom, isSidebarOpenedAtom, showFullInformationAtom } from '@/atoms/menu'
import {
  isAtDeskAtom,
  isReadyAtom,
  nearStopAtom,
  captionAtom,
  panelAtom,
  phaseAtom,
  repliesAtom
} from '@/atoms/ride'
import { Avatar } from './Avatar'
import { BIKE, Bicycle, FOOT_LEAN, shownLean, STAND_LEAN } from './Bicycle'
import { GLOBE } from './geography'
import { OFFICE } from './Home'
import { chat } from './ride/chat'
import { createConversation } from './visit/conversation'
import { crash } from './ride/crash'
import { createFlight, DIVE_SECONDS, ZOOM_SECONDS } from './ride/flight'
import { tulipAt } from './ride/game'
import {
  bike,
  isOutside,
  journey,
  leaveBike,
  resetBike,
  rideBike,
  driveCar,
  shared,
  weather
} from './ride/journey'
import { CHASE, chaseHeight, freeDistance, hitsTram, pushOut } from './ride/chase'
import { heightAt, NORTH, START, stopAt, wrap } from './ride/map'
import { MAX_SPEED, moveBike } from './ride/physics'
import { CAR_TOP, drive, moveCar } from './ride/drive'
import {
  hushVoices,
  loadVoice,
  playCrash,
  playTulip,
  playVoice,
  updateBikeSound,
  updateRain,
  updateWind
} from './ride/sound'
import {
  BIKE_LABEL_HEIGHT,
  CAMERA,
  DOOR_LABEL,
  enterOffice,
  followYaw,
  hero,
  HERO_CAMERA,
  HERO_LOOK,
  jafar,
  jafarHeading,
  leaveOffice,
  nearTarget,
  TALK,
  updateVisit,
  visit
} from './ride/visit'
import { DOOR, sampleWalk } from './ride/walk'
import { settings } from './ride/settings'
import { chooseAsk, chooseTheft, idsOf, theft } from './ride/theft'
import { moveWeather } from './ride/weather'
import { useControls } from './useControls'

const { clamp, damp, lerp, smoothstep, smootherstep } = MathUtils

const AUTOMATIC_SECONDS = 15
/** Seconds of the walk after the button to head out, and the shortest time for the avatar to follow it. */
const HURRIED_SECONDS = 4.5
const FASTEST_WALK = 1.2
const READY_FRAMES = 6
const EYES = 1.66
const DESK_FOV = 50.5
const EYES_FOV = 74
/** Highest speed in m/s while somebody waits for an answer. */
const CHAT_SPEED = 1.5
/** Speed of the time for the bike while a panel is open, so it rolls out in slow motion. */
const PANEL_TIME = 0.35
/** How fast the view follows the mouse. With an open panel it is five times slower. */
const MOUSE_PACE = 5
const PANEL_MOUSE_PACE = MOUSE_PACE / 5
/** Largest turn of the head on the bike. */
const EYES_TURN = 0.5
/** Largest turn of the head of the rider to somebody in a chat, and of the view from the eyes. */
const HEAD_TURN = 1.3
const GAZE_TURN = 2.2
/** Seconds after which a view that the visitor turned goes back behind them, while they walk, ride or drive. */
const LOOK_SECONDS = 0.8
/** A bike faster than this, in m/s, that hits a tram or a car falls over. Seconds on the street, and the angle of the bike. */
const FALL_FROM = 2.5
const FALL_SECONDS = 1.8
const FALL_ROLL = 1.3
/** Speeds in m/s between which the view of the mouse goes back to the middle: in motion the view looks ahead. */
const CENTER_FROM = 1
const CENTER_AT = 3.5

const fromOffice = (x, y, z) =>
  new Vector3(x, y, z).multiplyScalar(OFFICE.scale).add(new Vector3(...OFFICE.position))
const DESK_CAMERA = fromOffice(2.085, 1.978, 3.022)
const DESK_TARGET = fromOffice(-6.085, 0.076, -3.699)

const FLIGHT = createFlight(new Vector3(...HERO_CAMERA))
/** The first view looks at the house, the zoom ends with a look at the station, and the flight ends at the visitor. */
const HOUSE_TARGET = new Vector3(-1.1, 1.6, -3.5)
const STATION_TARGET = new Vector3(670, 45, 133)
/** The part of the zoom in which nothing moves yet, and its end: it is still fast there, because the flight goes on. */
const ZOOM = [0.139, 1.12]
/** The way ahead of the camera around which the city is drawn, in metres. */
const FOCUS_AHEAD = 50
/** View from space: distance to the ground, angle from straight down, turn, and how far under the ground it looks. North is at the top, and a third of the globe is below the window. */
const SPACE = {
  distance: GLOBE.radius * 0.975,
  tilt: 0.36,
  turn: NORTH - Math.PI,
  below: GLOBE.radius * 0.06
}
/** Heights between which the sky changes to space. */
const AIR = [GLOBE.radius * 0.1875, GLOBE.radius * 0.875]
const UP = new Vector3(0, 1, 0)
const HERO_TARGET = new Vector3(...HERO_LOOK)
const NOBODY = { forward: 0, right: 0, run: false }
/** Turn of the head of Jafar while he speaks, in radians. */
const NOD = 0.16
/** Faster than this the visitor runs. */
const RUN_CLIP_FROM = 4.5
/** Metres between the camera and the ground. */
const CAMERA_ABOVE_GROUND = 0.45
/** The camera behind a visitor who is in the house follows this place in front of the wall. */
const STREET_FROM = 0.4
const isVisiting = () => journey.phase === 'street' || journey.phase === 'visit'

/** Larger angle for a narrow window, so an upright phone also sees the street next to the bike. */
function widen(fov, aspect) {
  const factor = clamp(1.15 / aspect, 1, 1.5)
  return MathUtils.radToDeg(2 * Math.atan(Math.tan(MathUtils.degToRad(fov / 2)) * factor))
}

/** Slope of the ground under the bike, positive when it goes down. */
function slopeAt() {
  const [front, back] = [0.5, -0.5].map(way =>
    heightAt(bike.x + Math.sin(bike.heading) * way, bike.z + Math.cos(bike.heading) * way)
  )
  return Math.atan(back - front)
}

/** A small name above the head of Jafar. It is in the scene, so only the openings of the house show it to the street. */
function JafarLabel() {
  const sprite = useRef()
  const map = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 80
    const context = canvas.getContext('2d')
    context.fillStyle = 'rgba(20, 24, 28, 0.78)'
    context.beginPath()
    context.roundRect(4, 4, 248, 72, 36)
    context.fill()
    context.fillStyle = '#ffffff'
    context.font = '700 44px system-ui, sans-serif'
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.fillText('Jafar', 128, 43)
    const texture = new CanvasTexture(canvas)
    texture.encoding = sRGBEncoding
    return texture
  }, [])
  useFrame(() => {
    // On the bike the rider is Jafar, and nobody needs the name
    sprite.current.visible =
      journey.phase === 'street' || (journey.phase === 'visit' && visit.shot < 0.5)
  })
  return (
    <sprite ref={sprite} position={[0, 1.38, 0]} scale={[0.4, 0.125, 1]}>
      <spriteMaterial map={map} toneMapped={false} fog={false} transparent />
    </sprite>
  )
}

/** Moves the visitor: the dive, the walk and the ride. It is the only part that writes the camera. */
export function Director() {
  const avatar = useRef()
  const bicycle = useRef()
  const [phase, setPhase] = useAtom(phaseAtom)
  const [nearStop, setNearStop] = useAtom(nearStopAtom)
  const [isAtDesk, setIsAtDesk] = useAtom(isAtDeskAtom)
  const setAnimation = useSetAtom(avatarCurrentAnimationAtom)
  const setIsReady = useSetAtom(isReadyAtom)
  const setSection = useSetAtom(currentSectionAtom)
  const isMenuOpen = useAtomValue(isSidebarOpenedAtom)
  const isInformationOpen = useAtomValue(showFullInformationAtom)
  const panel = useAtomValue(panelAtom)
  const replies = useAtomValue(repliesAtom)
  const [game, setGame] = useAtom(gameAtom)
  const restart = useSetAtom(restartAtom)
  const isBlocked = Boolean(isMenuOpen || isInformationOpen || panel)
  const controls = useControls(isBlocked)
  journey.isBlocked = isBlocked
  const setTarget = useSetAtom(targetAtom)
  const setTalk = useSetAtom(talkAtom)
  const setCaption = useSetAtom(captionAtom)

  const state = useMemo(
    () => ({
      target: new Vector3(),
      point: new Vector3(),
      end: new Vector3(),
      goal: new Vector3(),
      quaternion: new Quaternion(),
      euler: new Euler(0, 0, 0, 'YXZ'),
      last: new Vector3(),
      look: { x: 0, y: 0 },
      /** The look at somebody in a chat: its turn from the way of the bike, its slope, and its strength from 0 to 1. */
      gaze: { yaw: 0, pitch: 0, amount: 0 },
      /** The part of the view that comes from dragging. */
      free: { x: 0, y: 0 },
      frames: 0,
      /** Time that is not in the game yet, and the last tulip. */
      seconds: 0,
      tulip: -1,
      restarts: 0,
      slope: 0,
      lean: 0,
      /** The fall of the visitor from the bike, see `startFall`, or null. */
      fall: null,
      /** 0 is the view from the eyes, 1 the view from behind the bike. */
      chase: 0,
      yaw: 0,
      distance: CHASE.distance,
      eye: new Vector3(),
      matrix: new Matrix4(),
      bob: 0,
      /** The visit: time, the camera behind the visitor, what the visitor can use, and the direction of Jafar. */
      clock: 0,
      heroDistance: CAMERA.distance,
      dragX: 0,
      usable: null,
      jafarTurn: null,
      mute: null,
      stage: 'street'
    }),
    []
  )

  // The talk in the office: Jafar and the visitor take turns
  const conversation = useMemo(
    () =>
      createConversation({
        say(who, file) {
          hushVoices()
          const seconds = playVoice(file, who === 'me' ? hero : jafar)
          // Without a voice file the mouth moves in the rhythm of a sentence
          state.mute = seconds ? null : who
          return seconds
        },
        show: setTalk,
        load: loadVoice,
        end: leaveOffice
      }),
    []
  )
  useLayoutEffect(() => {
    visit.rider = avatar.current
    visit.onEnter = () => conversation.prepare()
    visit.onTalk = () => conversation.start(state.clock)
    return () => Object.assign(visit, { rider: null, onEnter: () => {}, onTalk: () => {} })
  }, [conversation])
  // The visitor asks for the bike or the car of somebody else. Then the owner shouts, or cries, from the place where
  // it stood.
  useEffect(() => {
    const owner = { x: 0, z: 0, mouth: [0, 0] }
    const timers = { caption: 0, owner: 0 }
    /** When the words of the visitor end, in ms of `performance.now`. */
    let askEnds = 0
    const say = (id, words, speaker) => {
      hushVoices()
      const seconds = playVoice(id, speaker) ?? 0.8 + words.length * 0.06
      setCaption(words)
      clearTimeout(timers.caption)
      timers.caption = setTimeout(() => setCaption(null), seconds * 1000 + 600)
      return seconds
    }
    // The visitor sits on the bike or in the car before the words end, and `resetVisit` puts `hero` back at the house.
    // The voice comes from where the visitor is now, or it would be too far away to hear.
    const me = {
      get x() {
        return journey.phase === 'street' ? hero.x : bike.x
      },
      get z() {
        return journey.phase === 'street' ? hero.z : bike.z
      },
      get mouth() {
        return hero.mouth
      },
      set mouth(shape) {
        hero.mouth = shape
      }
    }
    theft.onAsk = kind => {
      if (!settings.isTalkAllowed) return
      const { id, words } = chooseAsk(kind)
      askEnds = performance.now() + say(id, words, me) * 1000
    }
    theft.onTake = (kind, x, z, sex) => {
      if (!settings.isTalkAllowed) return
      const { id, words } = chooseTheft(kind, sex)
      clearTimeout(timers.owner)
      timers.owner = setTimeout(
        () => {
          Object.assign(owner, { x, z, mouth: [0, 0] })
          say(id, words, owner)
        },
        Math.max(0, askEnds - performance.now()) + 250
      )
    }
    return () => {
      Object.assign(theft, { onAsk: () => {}, onTake: () => {} })
      clearTimeout(timers.caption)
      clearTimeout(timers.owner)
    }
  }, [])
  // A key opens the door, takes the bike or leaves it
  useEffect(() => {
    const handleKeyDown = event => {
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return
      if (event.target.closest?.('input, textarea')) return
      if (isBlocked) return
      if (event.code === 'KeyE' && journey.phase === 'ride') return leaveBike()
      if (journey.phase !== 'street') return
      if (event.code === 'KeyO' && nearTarget() === 'door') enterOffice()
      if (event.code !== 'KeyE') return
      const target = nearTarget()
      if (target === 'bike') rideBike()
      if (target === 'car') driveCar()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isBlocked])

  useFrame(({ camera, gl, clock }, delta) => {
    const step = Math.min(delta, 0.1)
    if (!shared.isStill) shared.uTime.value += step
    shared.uPixelsPerUnit.value = (gl.domElement.height / 2) * camera.projectionMatrix.elements[5]

    // Change of place behind a black screen
    journey.veil = clamp(journey.veil + (journey.travel ? step : -step) * 2.6, 0, 1)
    if (journey.travel && journey.veil === 1) {
      journey.travel()
      journey.travel = null
      state.last.copy(avatar.current.position.set(0, 0, 0))
    }

    if (journey.phase === 'dive') dive(camera, step)
    if (journey.phase === 'walk') walk(step)
    if (journey.phase === 'ride') ride(step)
    if (isVisiting()) visitStep(step)
    placeAvatar(step)
    if (journey.phase !== 'dive') {
      follow(camera, step)
      Object.assign(
        journey.focus,
        isVisiting() ? { x: hero.x, z: hero.z } : { x: bike.x, z: bike.z }
      )
    }

    const { walk: progress } = journey
    const next = journey.phase
    if (next !== phase) setPhase(next)
    updateBikeSound(bike, next === 'ride')
    updateWind(next === 'ride' ? bike.speed : 0, isOutside())
    // The city that stands still for reduced motion stays dry
    if (next !== 'dive' && !shared.isStill) {
      moveWeather(weather, step, Math.random, settings.isRainAllowed, settings.isAlwaysRaining)
    }
    shared.uRain.value = weather.rain
    shared.uWet.value = weather.wet
    updateRain(weather.rain, isOutside())
    const desk = next === 'walk' && progress < 0.05
    if (desk !== isAtDesk) {
      setIsAtDesk(desk)
      setSection(desk ? 0 : 1)
    }
    const stop = next === 'ride' ? stopAt(bike.x, bike.z) : null
    if (stop !== nearStop) setNearStop(stop)
    // The settings change the light, so the city stays sharp behind them
    blurTo('corners', panel && panel !== 'settings' ? 1 : 0, step)
    // Fast riding softens the edges a little (a third of the first strength). It starts at two thirds of the top speed.
    const fast = next === 'ride' ? smoothstep(bike.speed / MAX_SPEED, 0.65, 1) : 0
    // Running on foot softens the edges as much as fast riding does
    const running =
      next === 'street' ? smoothstep(hero.speed, RUN_CLIP_FROM, RUN_CLIP_FROM + 1.5) : 0
    blurTo('speed', Math.max(fast, running) * 0.13, step)
    blurTo(
      'dialogue',
      replies && (next === 'ride' || next === 'street') && !isBlocked ? 1 : 0,
      step
    )
  })

  /** Below the last small step the blur is 0, so its pass does not run. */
  function blurTo(part, goal, step) {
    const value = damp(journey.blur[part], goal, 5, step)
    journey.blur[part] = Math.abs(value - goal) < 0.01 ? goal : value
  }

  function dive(camera, step) {
    // The first frames are slow. The globe waits under its picture until they are done.
    state.frames++
    if (state.frames === READY_FRAMES) setIsReady(true)
    if (state.frames > READY_FRAMES) {
      journey.dive = shared.isStill ? 1 : Math.min(1, journey.dive + step / DIVE_SECONDS)
    }
    const { dive: progress } = journey
    const { target, point, goal } = state
    const seconds = progress * DIVE_SECONDS
    const metres = FLIGHT.metresAt(Math.max(0, seconds - ZOOM_SECONDS))
    const left = FLIGHT.length - metres

    if (seconds < ZOOM_SECONDS) {
      // Equal steps of time change the distance by equal factors, so the zoom feels even
      const zoom = smootherstep(seconds / ZOOM_SECONDS, ...ZOOM) / smootherstep(1, ...ZOOM)
      point.subVectors(FLIGHT.start, STATION_TARGET)
      const distance = SPACE.distance * (point.length() / SPACE.distance) ** zoom
      const [endTilt, endTurn] = [Math.acos(point.y / point.length()), Math.atan2(point.x, point.z)]
      const lower = smoothstep(zoom, 0.8, 1)
      const tilt = lerp(SPACE.tilt * (1 - 0.6 * smoothstep(zoom, 0, 0.5)), endTilt, lower)
      const turn = lerp(SPACE.turn, endTurn, smoothstep(zoom, 0.3, 1))
      target.copy(HOUSE_TARGET).lerp(STATION_TARGET, smoothstep(zoom, 0, 0.6))
      camera.position.setFromSphericalCoords(distance, tilt, turn).add(target)
      target.y -= SPACE.below * (1 - smoothstep(zoom, 0, 0.3))
    } else {
      FLIGHT.pointAt(metres, camera.position)
      FLIGHT.lookAt(metres, goal)
      target.copy(STATION_TARGET).lerp(goal, smoothstep(metres, 0, 90))
      target.lerp(HOUSE_TARGET, 1 - smoothstep(left, 9, 30))
      target.lerp(HERO_TARGET, 1 - smoothstep(left, 0, 4.5))
    }
    FLIGHT.pointAt(metres + FOCUS_AHEAD, goal)
    Object.assign(journey.focus, { x: goal.x, z: goal.z })
    camera.up.copy(UP)
    camera.lookAt(target)

    const height = camera.position.y
    journey.altitude = height > AIR[0] ? smoothstep(Math.log(height), ...AIR.map(Math.log)) : 0
    camera.near = Math.max(0.05, height * 0.02)
    camera.far = height > 14 ? height * 4 + 3500 : 700
    camera.fov = lerp(DESK_FOV, widen(DESK_FOV, camera.aspect), 1 - smoothstep(left, 0, 20))
    camera.updateProjectionMatrix()
    if (progress === 1) journey.phase = 'street'
  }

  function walk(step) {
    const { keys } = controls
    if (keys.forward) journey.walkTarget += step / 11
    if (keys.back) journey.walkTarget -= step / 11
    if (keys.back) journey.isAutomatic = false
    if (journey.isAutomatic)
      journey.walkTarget += step / (journey.isHurried ? HURRIED_SECONDS : AUTOMATIC_SECONDS)
    journey.walkTarget = clamp(journey.walkTarget, 0, 1)
    // A fast scroll does not make the avatar fly
    const limit = journey.isHurried ? FASTEST_WALK : 3.2
    const wanted = (journey.walkTarget - journey.walk) * (1 - Math.exp(-5 * step))
    journey.walk += clamp(wanted, -step / limit, step / limit)
    if (journey.walkTarget === 1 && journey.walk > 0.998) {
      Object.assign(journey, { walk: 1, phase: 'ride', isAutomatic: false, push: 0 })
      resetBike()
    }
  }

  /** The bike hit a tram or a car: the visitor falls to the side away from it. */
  function startFall(thing, speed) {
    const [dx, dz] = [thing.x - bike.x, thing.z - bike.z]
    // Along the bike to its left, as the lean: a positive lean tips the top to the left
    const side = dx * Math.cos(bike.heading) - dz * Math.sin(bike.heading)
    state.fall = { time: 0, roll: state.lean, rate: 0, goal: side > 0 ? -FALL_ROLL : FALL_ROLL }
    playCrash(speed / 13, true)
  }

  /** The bike and the visitor fall over and lie on the street, then the visitor stands up next to the bike. */
  function fallStep(step) {
    const { fall } = state
    fall.time += step
    fall.rate += 9 * step
    const left = fall.goal - fall.roll
    fall.roll += Math.sign(left) * Math.min(Math.abs(left), fall.rate * step)
    bike.speed = 0
    if (fall.isLeaving) {
      // The black screen is over: the visitor stands, or rides on where there is no room to stand
      if (!journey.travel) state.fall = null
      return
    }
    if (fall.time > FALL_SECONDS) {
      fall.isLeaving = true
      leaveBike()
    }
  }

  function ride(step) {
    const { keys, isBlocked } = controls
    if (state.fall) return fallStep(step)
    // Close to the house, a scroll back while the bike stands still gets the visitor off the bike
    const isAtStart = Math.hypot(bike.x - START.x, bike.z - START.z) < 1.2
    if (!drive.isOn && isAtStart && journey.push < 0 && Math.abs(bike.speed) < 0.4) {
      journey.push = 0
      leaveBike()
      return
    }
    const before = { ...bike }
    const throttle = clamp((keys.forward ? 1 : 0) - (keys.back ? 1 : 0) + controls.stick.y, -1, 1)
    const steering = clamp(
      (keys.left ? 1 : 0) - (keys.right ? 1 : 0) + controls.tilt + controls.stick.x,
      -1,
      1
    )
    const time = panel ? step * PANEL_TIME : step
    if (drive.isOn)
      moveCar(
        bike,
        {
          throttle,
          steer: steering,
          brake: Boolean(keys.brake) || isBlocked,
          limit: chat.isOpen ? CHAT_SPEED : CAR_TOP
        },
        time
      )
    else
      moveBike(
        bike,
        {
          throttle,
          steer: steering,
          brake: Boolean(keys.brake) || isBlocked,
          push: clamp(journey.push, -2, 2),
          wheelie: Boolean(keys.wheelie),
          noHands: Boolean(keys.noHands),
          limit: chat.isOpen ? CHAT_SPEED : MAX_SPEED
        },
        time
      )
    journey.push = 0
    if (drive.isOn) crash(before, bike, step)
    else {
      const thing = hitsTram(before, bike)
      if (thing) {
        const speed = Math.abs(before.speed)
        Object.assign(bike, before, { speed: 0 })
        if (speed > FALL_FROM) startFall(thing, speed)
      }
    }

    if (state.restarts !== journey.restarts) {
      state.restarts = journey.restarts
      Object.assign(state, { seconds: 0, tulip: -1 })
      restart()
      return
    }
    if (!isBlocked && !game.isFinished && Math.abs(bike.speed) > 0.1) state.seconds += step
    const tulip = tulipAt(bike.x, bike.z, game.tulips)
    if (tulip >= 0 && tulip !== state.tulip) {
      state.tulip = tulip
      playTulip()
      saveTime({ tulips: [...game.tulips, tulip] })
    } else if (state.seconds >= 5) saveTime()
    if (tulip < 0) state.tulip = -1
  }

  /** The time goes to the game in steps, because each change draws the page again. */
  function saveTime(change) {
    const { seconds } = state
    state.seconds = 0
    setGame(old => ({ ...old, ...change, seconds: old.seconds + seconds }))
  }

  /** The visitor walks, goes through the door and talks. Jafar walks to the visitor and back. */
  function visitStep(step) {
    const { keys, stick } = controls
    const input = {
      forward: clamp((keys.forward ? 1 : 0) - (keys.back ? 1 : 0) + stick.y, -1, 1),
      right: clamp((keys.right ? 1 : 0) - (keys.left ? 1 : 0) - stick.x, -1, 1),
      run: Boolean(keys.run)
    }
    const move = isBlocked || journey.travel ? NOBODY : input
    state.clock += step
    updateVisit(step, move)
    followYaw(step, move, controls.drag.isActive)
    journey.phase = visit.stage === 'street' ? 'street' : 'visit'
    journey.walk = visit.jafar

    // A visitor who leaves in the middle of the talk stops it
    if (visit.stage === 'leave' && conversation.state.stage !== 'idle') {
      conversation.stop()
      hushVoices()
    }
    if (visit.pick !== null) {
      conversation.choose(visit.pick)
      visit.pick = null
    }
    if (visit.stage === 'talk') conversation.update(state.clock)
    const { stage } = conversation.state
    const [isJafarSpeaking, isHeroSpeaking] = [stage === 'jafar', stage === 'me']
    // The mouth of somebody without a voice file moves in the rhythm of a sentence
    const flap = [Math.abs(Math.sin(state.clock * 9.1) * Math.sin(state.clock * 5.3 + 1)), 0]
    if (state.mute === 'me' && isHeroSpeaking) hero.mouth = flap
    else if (state.mute === 'me') hero.mouth = [0, 0]
    if (state.mute === 'jafar') jafar.mouth = isJafarSpeaking ? flap : [0, 0]
    // Jafar nods and turns his head a little while he speaks
    journey.gaze = isJafarSpeaking ? NOD * Math.sin(state.clock * 1.9) : 0
    jafar.isSpeaking = isJafarSpeaking

    const moving = hero.moved / Math.max(step, 0.001) > 0.2
    hero.want = moving
      ? hero.speed > RUN_CLIP_FROM
        ? 'run'
        : 'walk'
      : isHeroSpeaking
      ? 'talk'
      : 'listen'
    hero.look = 0

    const usable = visit.stage === 'street' && !isBlocked ? nearTarget() : null
    if (usable !== state.usable) {
      state.usable = usable
      setTarget(usable)
      // The voices of the owner are ready before the visitor takes the bike or the car
      if (usable === 'bike' || usable === 'car') idsOf(usable).forEach(loadVoice)
    }
  }

  function placeAvatar(step) {
    const { walk: progress } = journey
    const { point, last } = state
    const isRiding = journey.phase === 'ride'
    const [x, y, z] = sampleWalk('position', progress)
    const [turn] = sampleWalk('turn', progress)
    ;[journey.ride] = isRiding ? [1] : sampleWalk('ride', progress)
    ;[journey.reach] = sampleWalk('reach', progress)
    ;[journey.door] = sampleWalk('door', progress)
    if (isVisiting()) {
      // The door opens for the visitor, and nobody reaches for the handle
      journey.door = visit.door
      journey.reach = 0
    }
    const { x: hinge, z: wall, width, handle } = DOOR
    const angle = journey.door * DOOR.open
    journey.handle.set(
      hinge - Math.cos(angle) * (width - 0.1),
      handle + 0.1,
      wall - Math.sin(angle) * (width - 0.1) - 0.1
    )

    // Visitors who prefer reduced motion do not feel the stones
    const shake = shared.isStill || !isRiding ? 0 : 1
    // On one wheel the bike turns around its back axle
    const [, axleY, axleZ] = BIKE.backWheel
    const [sin, cos] = [Math.sin(bike.wheelie), Math.cos(bike.wheelie)]
    const up = axleY * (1 - cos) - axleZ * sin
    const back = axleZ * (1 - cos) + axleY * sin
    bicycle.current.position.set(
      bike.x + Math.sin(bike.heading) * back,
      bike.y + up + shake * (bike.bump + bike.shock),
      bike.z + Math.cos(bike.heading) * back
    )
    // The bike leans on its stand until the visitor sits on it, and then on a foot when it stops.
    // On a bridge it follows the slope.
    const foot = smoothstep(bike.foot, 0, 1) * FOOT_LEAN
    state.lean = state.fall
      ? state.fall.roll
      : shownLean(bike) + lerp(STAND_LEAN, foot, journey.ride)
    bicycle.current.rotation.set(
      state.slope + shake * bike.pitch - bike.wheelie,
      bike.heading,
      -state.lean
    )

    // In a car, the car is drawn by `Cars` and the visitor by nobody
    bicycle.current.visible = !(isRiding && drive.isOn)
    avatar.current.visible = !(isRiding && drive.isOn)
    if (isRiding) {
      avatar.current.position.copy(bicycle.current.position)
      avatar.current.rotation.copy(bicycle.current.rotation)
    } else {
      avatar.current.position.set(x, y, z)
      const speed = point.copy(avatar.current.position).sub(last).length() / Math.max(step, 0.001)
      journey.speed = damp(journey.speed, speed, 10, step)
      let heading = turn
      if (isVisiting()) {
        // Jafar turns to the visitor, and walks back to his desk with his face to it
        const wanted = jafarHeading(progress)
        state.jafarTurn =
          (state.jafarTurn ?? wanted) +
          wrap(wanted - (state.jafarTurn ?? wanted)) * (1 - Math.exp(-8 * step))
        heading = state.jafarTurn
      } else state.jafarTurn = null
      avatar.current.rotation.set(0, heading, 0)
    }
    last.copy(avatar.current.position)
    const isWalking = !isRiding && progress > 0.09 && journey.ride === 0 && journey.speed > 0.12
    setAnimation(progress < 0.09 && !isRiding ? 'Typing' : isWalking ? 'Walking' : 'Idle')
  }

  /** Lets the view follow the drag. While the visitor moves, it goes back after a moment. */
  function lookFreely(step) {
    const { drag } = controls
    const { free } = state
    const pace = journey.phase === 'ride' ? Math.abs(bike.speed) : journey.speed
    if (!drag.isActive) {
      // After more than one turn, the short way back
      const turns = Math.round(drag.x / (2 * Math.PI)) * 2 * Math.PI
      drag.x -= turns
      free.x -= turns
      if (pace > 0.5 && performance.now() - drag.time > LOOK_SECONDS * 1000) {
        drag.x = damp(drag.x, 0, 3.5, step)
        drag.y = damp(drag.y, 0, 3.5, step)
      }
    }
    free.x = damp(free.x, drag.x, 14, step)
    free.y = damp(free.y, drag.y, 14, step)
    return free
  }

  /** Follows the person that the visitor speaks to. A drag of the visitor is stronger. */
  function gazeAt(step) {
    const { gaze } = state
    const { partner } = chat
    const isLooking = partner && journey.phase === 'ride'
    if (isLooking) {
      const [x, z] = [partner.x - bike.x, partner.z - bike.z]
      const angle = wrap(Math.atan2(x, z) - bike.heading)
      const height = (partner.ground ?? 0) + EYES * partner.size - (bike.y + EYES)
      gaze.yaw = clamp(angle, -GAZE_TURN, GAZE_TURN)
      gaze.pitch = Math.atan2(height, Math.hypot(x, z))
    }
    gaze.amount = damp(gaze.amount, isLooking && !controls.drag.isActive ? 1 : 0, 4, step)
    if (gaze.amount < 0.001) gaze.amount = 0
    journey.gaze = clamp(gaze.yaw, -HEAD_TURN, HEAD_TURN) * gaze.amount
    return gaze
  }

  /**
   * The view behind the visitor, and the view of the talk. Dragging turns the camera, and a walk to a side turns it
   * after the visitor.
   */
  function followHero(camera, step) {
    const { eye, target, point, end } = state
    const { drag } = controls
    journey.isFirstPerson = false
    journey.altitude = 0

    const turned = drag.x - state.dragX
    state.dragX = drag.x
    if (visit.shot < 0.5) visit.yaw += turned
    // A view that the visitor dragged up or down goes back while they walk or run
    if (!drag.isActive && hero.speed > 0.5 && performance.now() - drag.time > LOOK_SECONDS * 1000)
      drag.y = damp(drag.y, 0, 3.5, step)
    const [angle, wanted] = [visit.yaw, CAMERA.distance]
    // The camera stays in the street while the visitor is in the house: in the wall it would have no room
    const z = visit.stage === 'street' ? hero.z : Math.max(hero.z, STREET_FROM)
    // The camera comes closer to the visitor before a wall or a thing, and goes back slowly
    const clear = freeDistance(hero.x, z, angle, wanted, 0.45)
    state.heroDistance = damp(
      state.heroDistance,
      clear,
      state.heroDistance > clear ? 14 : 2.5,
      step
    )
    state.heroDistance = pushOut(hero.x, z, angle, state.heroDistance, wanted, 0.15)
    const lift = clamp(-drag.y * 2.2, -0.9, 1.4)
    const distance = state.heroDistance
    eye.set(hero.x - Math.sin(angle) * distance, 0, z - Math.cos(angle) * distance)
    // A close camera is higher, and looks down at the visitor
    eye.y = Math.max(
      hero.y + CAMERA.height + lift + 0.6 * (1 - distance / wanted),
      heightAt(eye.x, eye.z) + CAMERA_ABOVE_GROUND
    )
    target.set(hero.x, hero.y + CAMERA.look, hero.z)

    // The talk: through the door, then left along the front wall, to a view of both from the side. The mouse looks
    // around a little.
    const shot = smoothstep(visit.shot, 0, 1)
    const { wide, tall } = TALK
    const narrow = 1 - smoothstep(camera.aspect, 0.6, 1.4)
    if (shot > 0) {
      const { mouse } = controls
      eye.lerp(point.set(...TALK.door), smoothstep(shot, 0, 0.7))
      eye.lerp(point.set(...wide.eye).lerp(end.set(...tall.eye), narrow), smoothstep(shot, 0.55, 1))
      target.lerp(point.set(...wide.look).lerp(end.set(...tall.look), narrow), shot)
      target.x += shot * -mouse.x * 0.25
      target.y += shot * -mouse.y * 0.15
    }
    camera.up.copy(UP)
    camera.position.copy(eye)
    camera.lookAt(target)
    const half = Math.max(
      Math.tan(MathUtils.degToRad(TALK.fov / 2)),
      lerp(wide.side, tall.side, narrow) / camera.aspect
    )
    const talkFov = MathUtils.radToDeg(2 * Math.atan(half))
    camera.fov = lerp(widen(DESK_FOV, camera.aspect), talkFov, shot)
    camera.near = 0.05
    camera.far = 700
    camera.updateProjectionMatrix()
    placeLabel(camera)
  }

  /** Where the label of the door or of the bike is on the screen. */
  function placeLabel(camera) {
    const { point } = state
    const kind = state.usable
    if (!kind) return
    if (kind === 'door') point.set(...DOOR_LABEL)
    else if (kind === 'car')
      point.set(visit.at.x, heightAt(visit.at.x, visit.at.z) + 1.6, visit.at.z)
    else point.set(visit.at.x, heightAt(visit.at.x, visit.at.z) + BIKE_LABEL_HEIGHT, visit.at.z)
    point.project(camera)
    Object.assign(visit.label, {
      kind,
      x: (point.x * 0.5 + 0.5) * window.innerWidth,
      y: (-point.y * 0.5 + 0.5) * window.innerHeight,
      isOnScreen: point.z < 1 && Math.abs(point.x) < 0.92 && Math.abs(point.y) < 0.85
    })
  }

  function follow(camera, step) {
    if (isVisiting()) return followHero(camera, step)
    const { walk: progress, ride: seat } = journey
    const { target, point, euler, quaternion, look } = state
    const isRiding = journey.phase === 'ride'
    const [followed] = isRiding ? [1] : sampleWalk('follow', progress)
    const [behind] = isRiding ? [0] : sampleWalk('behind', progress)
    const [pitch] = sampleWalk('pitch', progress)
    const isChasing = isRiding && (journey.isThirdPerson || drive.isOn)
    state.chase = damp(state.chase, isChasing ? 1 : 0, 5, step)
    if (Math.abs(state.chase - (isChasing ? 1 : 0)) < 0.002) state.chase = isChasing ? 1 : 0
    const chase = smoothstep(state.chase, 0, 1)
    journey.isFirstPerson = followed === 1 && behind < 0.3 && chase < 0.2
    journey.altitude = 0

    const free = lookFreely(step)
    const gaze = gazeAt(step)
    // The mouse turns the head
    const { mouse } = controls
    const mousePace = panel ? PANEL_MOUSE_PACE : MOUSE_PACE
    const isSeated = seat * (1 - chase)
    const turn = lerp(lerp(0.3, 1.3, seat), 2 * EYES_TURN, isSeated)
    // In motion the view goes back to the middle, and the mouse only turns it a little
    const centered =
      1 - 0.85 * smoothstep(Math.abs(bike.speed), CENTER_FROM, CENTER_AT) * (isRiding ? 1 : 0)
    look.x = damp(look.x, -mouse.x * turn * centered, mousePace, step)
    // A look over the shoulder also goes up, or the own arm would fill the picture
    const lift = 0.3 * isSeated * smoothstep(Math.abs(look.x), 0.08, EYES_TURN)
    const nod = mouse.y > 0 ? lerp(0.2, 0.1, isSeated) : lerp(0.2, 0.6, seat)
    look.y = damp(look.y, -mouse.y * nod * centered, mousePace, step)

    // Desk
    camera.up.copy(UP)
    camera.position.copy(DESK_CAMERA)
    target.copy(DESK_TARGET)
    camera.lookAt(target)
    camera.translateX(mouse.x * 0.08)
    camera.translateY(-mouse.y * 0.05)
    camera.lookAt(target)
    camera.rotateOnWorldAxis(UP, free.x)
    camera.rotateX(free.y)

    if (followed > 0) {
      const { position, rotation } = avatar.current
      state.bob += journey.speed * step * 4.4
      const bob = isRiding ? 0 : 0.018 * Math.sin(state.bob) * Math.min(1, journey.speed)
      state.slope = isRiding ? damp(state.slope, slopeAt(), 12, step) : 0
      const heading = rotation.y
      const isShaken = isRiding && !shared.isStill
      const tilt = state.slope + (isShaken ? bike.pitch : 0)
      // The body moves from one pedal to the other
      const sway = isShaken ? 0.0055 * Math.sin(bike.crank) * Math.min(1, bike.speed / 3) : 0
      // On a bridge the eyes tilt with the bike, or the arms would move out of the picture
      point
        .set(-behind * 0.24, EYES + bob + behind * 0.06 + 0.05 * seat, 0.1 - behind - 0.32 * seat)
        .applyEuler(euler.set(tilt - bike.wheelie, heading, -state.lean * seat))
        .add(position)
      // Turn of the view from the drag and from the look at somebody
      const turned = free.x + gaze.amount * wrap(gaze.yaw - look.x - free.x)
      // The rider sees only the own arms and legs. The end of an arm at the shoulder must stay under the picture.
      const aside = smoothstep(Math.abs(wrap(turned)), 0.05, 0.5)
      const lowest = lerp(-1.35, lerp(-0.4, 0.05, aside), seat)
      // Behind the rider, a street that goes up is a street that goes down
      // On one wheel the view goes up with the arms, or their ends at the shoulders would be in the picture
      const slope = (tilt * 0.8 - bike.wheelie * 0.8) * Math.cos(turned)
      const own = pitch + lift + look.y + free.y - slope
      euler.set(
        clamp(lerp(own, gaze.pitch, gaze.amount), lowest, 1.35),
        heading + Math.PI + look.x + turned,
        shownLean(bike) * 0.6 * seat + sway
      )
      quaternion.setFromEuler(euler)
      // The way from the desk to the back of the avatar stays in the room
      camera.position.lerp(point, followed)
      camera.quaternion.slerp(quaternion, followed)
    }
    if (chase > 0) chaseBike(camera, chase, step)
    else state.yaw = bike.heading

    const wind = isRiding ? 5 * smoothstep(Math.abs(bike.speed), 2, 7.5) : 0
    camera.fov = lerp(DESK_FOV, EYES_FOV, smoothstep(followed - behind / 1.75, 0, 1)) + wind
    camera.fov = lerp(camera.fov, CHASE.fov + wind * 1.4, chase)
    camera.fov = widen(camera.fov, camera.aspect)
    camera.near = 0.05
    camera.far = 700
    camera.updateProjectionMatrix()
  }

  /** Moves the camera behind the bike. It follows a turn a little later, and the mouse goes around the rider. */
  function chaseBike(camera, amount, step) {
    const { eye, target, look, free, matrix, quaternion } = state
    state.yaw += wrap(bike.heading - state.yaw) * (1 - Math.exp(-3.2 * step))
    const angle = state.yaw + look.x * 1.6 + free.x
    const wanted = CHASE.distance + (drive.isOn ? 2.4 : 0) + 0.09 * Math.abs(bike.speed)
    // The camera goes to a place in front of an obstacle, and never into one. The way back is slow.
    const clear = freeDistance(bike.x, bike.z, angle, wanted, 0.45)
    const speed = state.distance > clear ? 14 : 2.5
    const distance = damp(state.distance, clear, speed, step)
    state.distance = pushOut(bike.x, bike.z, angle, distance, wanted, 0.15)
    eye.set(bike.x - Math.sin(angle) * state.distance, 0, bike.z - Math.cos(angle) * state.distance)
    eye.y = chaseHeight(eye.x, eye.z, bike.y, (look.y + free.y) * -2.2, state.distance, wanted)
    target.set(
      bike.x + Math.sin(state.yaw) * 0.9,
      bike.y + CHASE.target + (drive.isOn ? 0.5 : 0),
      bike.z + Math.cos(state.yaw) * 0.9
    )
    // A crash shakes the view
    if (drive.isOn) {
      eye.y += 1.1 * drive.jolt.pitch
      target.x += 1.4 * drive.jolt.roll * Math.cos(state.yaw)
      target.z -= 1.4 * drive.jolt.roll * Math.sin(state.yaw)
    }
    camera.position.lerp(eye, amount)
    quaternion.setFromRotationMatrix(matrix.lookAt(eye, target, UP))
    camera.quaternion.slerp(quaternion, amount)
  }

  return (
    <>
      <group ref={avatar} rotation-order="YXZ">
        <Avatar />
        <JafarLabel />
      </group>
      <group ref={bicycle} rotation-order="YXZ">
        <Bicycle />
      </group>
    </>
  )
}
