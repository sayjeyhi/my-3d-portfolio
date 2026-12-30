import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useAtom, useAtomValue, useSetAtom } from 'jotai'
import { Euler, MathUtils, Matrix4, Quaternion, Vector3 } from 'three'
import { avatarCurrentAnimationAtom } from '@/atoms/3d'
import { gameAtom, restartAtom } from '@/atoms/game'
import { currentSectionAtom, isSidebarOpenedAtom, showFullInformationAtom } from '@/atoms/menu'
import {
  isAtDeskAtom,
  isReadyAtom,
  nearStopAtom,
  panelAtom,
  phaseAtom,
  repliesAtom
} from '@/atoms/ride'
import { Avatar } from './Avatar'
import { BIKE, Bicycle, FOOT_LEAN, shownLean, STAND_LEAN } from './Bicycle'
import { OFFICE } from './Home'
import { chat } from './ride/chat'
import { createFlight, DIVE_SECONDS, ZOOM_SECONDS } from './ride/flight'
import { tulipAt } from './ride/game'
import { bike, isOutside, journey, resetBike, shared, weather } from './ride/journey'
import { CHASE, chaseHeight, freeDistance, hitsTram, pushOut } from './ride/chase'
import { heightAt, START, stopAt, wrap } from './ride/map'
import { MAX_SPEED, moveBike } from './ride/physics'
import { playTulip, updateBikeSound, updateRain, updateWind } from './ride/sound'
import { DOOR, sampleWalk } from './ride/walk'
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
/** Seconds after which a view that the visitor turned goes back to the street, while the bike rides. */
const LOOK_SECONDS = 2

const fromOffice = (x, y, z) =>
  new Vector3(x, y, z).multiplyScalar(OFFICE.scale).add(new Vector3(...OFFICE.position))
const DESK_CAMERA = fromOffice(2.085, 1.978, 3.022)
const DESK_TARGET = fromOffice(-6.085, 0.076, -3.699)

const FLIGHT = createFlight(DESK_CAMERA)
/** The first view looks at the house, the zoom ends with a look at the station, and the flight at the window. */
const HOUSE_TARGET = new Vector3(-1.1, 1.6, -3.5)
const STATION_TARGET = new Vector3(670, 45, 133)
/** The part of the zoom in which nothing moves yet, and its end: it is still fast there, because the flight goes on. */
const ZOOM = [0.139, 1.12]
/** The way ahead of the camera around which the city is drawn, in metres. */
const FOCUS_AHEAD = 50
/** View from space: distance to the ground, angle from straight down, turn, and how far under the ground it looks. A third of the globe is below the window. */
const SPACE = { distance: 7800, tilt: 0.36, turn: 0.35, below: 480 }
const UP = new Vector3(0, 1, 0)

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

  const state = useMemo(
    () => ({
      target: new Vector3(),
      point: new Vector3(),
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
      /** 0 is the view from the eyes, 1 the view from behind the bike. */
      chase: 0,
      yaw: 0,
      distance: CHASE.distance,
      eye: new Vector3(),
      matrix: new Matrix4(),
      bob: 0
    }),
    []
  )

  useFrame(({ camera, gl }, delta) => {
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
    placeAvatar(step)
    if (journey.phase !== 'dive') {
      follow(camera, step)
      Object.assign(journey.focus, { x: bike.x, z: bike.z })
    }

    const { walk: progress } = journey
    const next = journey.phase
    if (next !== phase) setPhase(next)
    updateBikeSound(bike, next === 'ride')
    updateWind(next === 'ride' ? bike.speed : 0, isOutside())
    // The city that stands still for reduced motion stays dry
    if (next !== 'dive' && !shared.isStill) moveWeather(weather, step)
    shared.uRain.value = weather.rain
    shared.uWet.value = weather.wet
    updateRain(weather.rain, isOutside())
    const desk = next !== 'ride' && progress < 0.05
    if (desk !== isAtDesk) {
      setIsAtDesk(desk)
      setSection(desk ? 0 : 1)
    }
    const stop = next === 'ride' ? stopAt(bike.x, bike.z) : null
    if (stop !== nearStop) setNearStop(stop)
    blurTo('corners', panel ? 1 : 0, step)
    blurTo('dialogue', replies && next === 'ride' && !isBlocked ? 1 : 0, step)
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
      target.lerp(DESK_TARGET, 1 - smoothstep(left, 0, 4.5))
    }
    FLIGHT.pointAt(metres + FOCUS_AHEAD, goal)
    Object.assign(journey.focus, { x: goal.x, z: goal.z })
    camera.up.copy(UP)
    camera.lookAt(target)

    const height = camera.position.y
    journey.altitude =
      height > 1500 ? smoothstep(Math.log(height), Math.log(1500), Math.log(7000)) : 0
    camera.near = Math.max(0.05, height * 0.02)
    camera.far = height > 14 ? height * 4 + 3500 : 700
    camera.fov = lerp(DESK_FOV, widen(DESK_FOV, camera.aspect), 1 - smoothstep(left, 0, 20))
    camera.updateProjectionMatrix()
    if (progress === 1) journey.phase = 'walk'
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

  function ride(step) {
    const { keys, isBlocked } = controls
    // Close to the house, a scroll back while the bike stands still goes back to the walk
    const isAtStart = Math.hypot(bike.x - START.x, bike.z - START.z) < 1.2
    if (isAtStart && journey.push < 0 && Math.abs(bike.speed) < 0.4) {
      Object.assign(journey, { phase: 'walk', walkTarget: 1 + journey.push * 0.05, push: 0 })
      return
    }
    const before = { ...bike }
    moveBike(
      bike,
      {
        throttle: clamp((keys.forward ? 1 : 0) - (keys.back ? 1 : 0) + controls.stick.y, -1, 1),
        steer: clamp(
          (keys.left ? 1 : 0) - (keys.right ? 1 : 0) + controls.tilt + controls.stick.x,
          -1,
          1
        ),
        brake: Boolean(keys.brake) || isBlocked,
        push: clamp(journey.push, -2, 2),
        wheelie: Boolean(keys.wheelie),
        noHands: Boolean(keys.noHands),
        limit: chat.isOpen ? CHAT_SPEED : MAX_SPEED
      },
      panel ? step * PANEL_TIME : step
    )
    journey.push = 0
    if (hitsTram(before, bike)) Object.assign(bike, before, { speed: 0 })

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

  function placeAvatar(step) {
    const { walk: progress } = journey
    const { point, last } = state
    const isRiding = journey.phase === 'ride'
    const [x, y, z] = sampleWalk('position', progress)
    const [turn] = sampleWalk('turn', progress)
    ;[journey.ride] = isRiding ? [1] : sampleWalk('ride', progress)
    ;[journey.reach] = sampleWalk('reach', progress)
    ;[journey.door] = sampleWalk('door', progress)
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
    state.lean = shownLean(bike) + lerp(STAND_LEAN, foot, journey.ride)
    bicycle.current.rotation.set(
      state.slope + shake * bike.pitch - bike.wheelie,
      bike.heading,
      -state.lean
    )

    if (isRiding) {
      avatar.current.position.copy(bicycle.current.position)
      avatar.current.rotation.copy(bicycle.current.rotation)
    } else {
      avatar.current.position.set(x, y, z)
      const speed = point.copy(avatar.current.position).sub(last).length() / Math.max(step, 0.001)
      journey.speed = damp(journey.speed, speed, 10, step)
      avatar.current.rotation.set(0, turn, 0)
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
        drag.x = damp(drag.x, 0, 2.5, step)
        drag.y = damp(drag.y, 0, 2.5, step)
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

  function follow(camera, step) {
    const { walk: progress, ride: seat } = journey
    const { target, point, euler, quaternion, look } = state
    const isRiding = journey.phase === 'ride'
    const [followed] = isRiding ? [1] : sampleWalk('follow', progress)
    const [behind] = isRiding ? [0] : sampleWalk('behind', progress)
    const [pitch] = sampleWalk('pitch', progress)
    const isChasing = isRiding && journey.isThirdPerson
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
    look.x = damp(look.x, -mouse.x * turn, mousePace, step)
    // A look over the shoulder also goes up, or the own arm would fill the picture
    const lift = 0.3 * isSeated * smoothstep(Math.abs(look.x), 0.08, EYES_TURN)
    const nod = mouse.y > 0 ? lerp(0.2, 0.1, isSeated) : lerp(0.2, 0.6, seat)
    look.y = damp(look.y, -mouse.y * nod, mousePace, step)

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
    const wanted = CHASE.distance + 0.09 * Math.abs(bike.speed)
    // The camera goes to a place in front of an obstacle, and never into one. The way back is slow.
    const clear = freeDistance(bike.x, bike.z, angle, wanted, 0.45)
    const speed = state.distance > clear ? 14 : 2.5
    const distance = damp(state.distance, clear, speed, step)
    state.distance = pushOut(bike.x, bike.z, angle, distance, wanted, 0.15)
    eye.set(bike.x - Math.sin(angle) * state.distance, 0, bike.z - Math.cos(angle) * state.distance)
    eye.y = chaseHeight(eye.x, eye.z, bike.y, (look.y + free.y) * -2.2, state.distance, wanted)
    target.set(
      bike.x + Math.sin(state.yaw) * 0.9,
      bike.y + CHASE.target,
      bike.z + Math.cos(state.yaw) * 0.9
    )
    camera.position.lerp(eye, amount)
    quaternion.setFromRotationMatrix(matrix.lookAt(eye, target, UP))
    camera.quaternion.slerp(quaternion, amount)
  }

  return (
    <>
      <group ref={avatar} rotation-order="YXZ">
        <Avatar />
      </group>
      <group ref={bicycle} rotation-order="YXZ">
        <Bicycle />
      </group>
    </>
  )
}
