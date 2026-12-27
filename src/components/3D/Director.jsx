import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useAtom, useAtomValue, useSetAtom } from 'jotai'
import { CatmullRomCurve3, Euler, MathUtils, Quaternion, Vector3 } from 'three'
import { avatarCurrentAnimationAtom } from '@/atoms/3d'
import { currentSectionAtom, isSidebarOpenedAtom, showFullInformationAtom } from '@/atoms/menu'
import { isAtDeskAtom, nearStopAtom, panelAtom, phaseAtom } from '@/atoms/ride'
import { Avatar } from './Avatar'
import { Bicycle } from './Bicycle'
import { OFFICE } from './Home'
import { bike, journey, resetBike, shared } from './ride/journey'
import { heightAt, START, stopAt, unbend } from './ride/map'
import { moveBike } from './ride/physics'
import { DOOR, sampleWalk } from './ride/walk'
import { useControls } from './useControls'

const { clamp, damp, lerp, smoothstep, smootherstep } = MathUtils

const DIVE_SECONDS = 10
const AUTOMATIC_SECONDS = 15
const EYES = 1.66
const DESK_FOV = 50.5
const EYES_FOV = 70

const fromOffice = (x, y, z) =>
  new Vector3(x, y, z).multiplyScalar(OFFICE.scale).add(new Vector3(...OFFICE.position))
const DESK_CAMERA = fromOffice(2.085, 1.978, 3.022)
const DESK_TARGET = fromOffice(-6.085, 0.076, -3.699)

// The last part of the dive: from above the canal through the window to the desk
const ENTRY = new CatmullRomCurve3(
  [
    new Vector3(3.5, 6, 21),
    new Vector3(0.2, 2.5, 8),
    new Vector3(-0.9, 1.72, 1.2),
    new Vector3(-0.86, 1.6, -0.6),
    DESK_CAMERA
  ],
  false,
  'centripetal'
)
const ENTRY_TARGET = new Vector3(-1.1, 1.6, -3.5)
const ENTRY_START = 0.72
/** View from space: distance to the ground, angle from straight down, turn. */
const SPACE = { distance: 27000, tilt: 0.5, turn: 0.35 }
const UP = new Vector3(0, 1, 0)

/** Slope of the ground under the bike, positive when it goes down. */
function slopeAt() {
  const [front, back] = [0.5, -0.5].map(way =>
    heightAt(
      ...unbend(bike.x + Math.sin(bike.heading) * way, bike.z + Math.cos(bike.heading) * way)
    )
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
  const setSection = useSetAtom(currentSectionAtom)
  const isMenuOpen = useAtomValue(isSidebarOpenedAtom)
  const isInformationOpen = useAtomValue(showFullInformationAtom)
  const panel = useAtomValue(panelAtom)
  const isBlocked = Boolean(isMenuOpen || isInformationOpen || panel)
  const controls = useControls(isBlocked)

  const state = useMemo(
    () => ({
      target: new Vector3(),
      point: new Vector3(),
      goal: new Vector3(),
      quaternion: new Quaternion(),
      euler: new Euler(0, 0, 0, 'YXZ'),
      last: new Vector3(),
      look: { x: 0, y: 0 },
      slope: 0,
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
    if (journey.phase !== 'dive') follow(camera, step)

    const { walk: progress } = journey
    const next = journey.phase
    if (next !== phase) setPhase(next)
    const desk = next !== 'ride' && progress < 0.05
    if (desk !== isAtDesk) {
      setIsAtDesk(desk)
      setSection(desk ? 0 : 1)
    }
    const stop = next === 'ride' ? stopAt(bike.u, bike.v) : null
    if (stop !== nearStop) setNearStop(stop)
  })

  function dive(camera, step) {
    if (shared.isStill) journey.dive = 1
    journey.dive = Math.min(1, journey.dive + step / DIVE_SECONDS)
    const { dive: progress } = journey
    const { target, point, goal } = state
    const entry = clamp((progress - ENTRY_START) / (1 - ENTRY_START), 0, 1)
    const start = ENTRY.getPoint(0)

    if (entry === 0) {
      // Equal steps of time change the distance by equal factors, so the zoom feels even
      const zoom = smootherstep(progress, 0.1, ENTRY_START * 1.12)
      const end = start.distanceTo(ENTRY_TARGET)
      const full = smootherstep(ENTRY_START, 0.1, ENTRY_START * 1.12)
      const distance = SPACE.distance * (end / SPACE.distance) ** (zoom / full)
      point.subVectors(start, ENTRY_TARGET)
      const [endTilt, endTurn] = [Math.acos(point.y / point.length()), Math.atan2(point.x, point.z)]
      const lower = smoothstep(zoom / full, 0.88, 1)
      const tilt = lerp(SPACE.tilt * (1 - 0.6 * smoothstep(zoom, 0, 0.5)), endTilt, lower)
      const turn = lerp(SPACE.turn, endTurn, smoothstep(zoom / full, 0.3, 1))
      camera.position.setFromSphericalCoords(distance, tilt, turn).add(ENTRY_TARGET)
      target.copy(ENTRY_TARGET)
      // From space, look at the middle of the globe
      target.y -= 8000 * (1 - smoothstep(zoom, 0, 0.3))
    } else {
      const eased = entry * entry * (3 - 2 * entry) * 0.5 + entry * (1 - (1 - entry) * entry) * 0.5
      camera.position.copy(ENTRY.getPoint(clamp(eased, 0, 1)))
      target.copy(ENTRY_TARGET).lerp(goal.copy(DESK_TARGET), smoothstep(entry, 0.55, 1))
    }
    camera.up.copy(UP)
    camera.lookAt(target)

    const height = camera.position.y
    journey.altitude =
      height > 1500 ? smoothstep(Math.log(height), Math.log(1500), Math.log(9000)) + 0.001 : 0
    journey.cloud =
      smoothstep(Math.log(height), Math.log(620), Math.log(1250)) *
      (1 - smoothstep(Math.log(height), Math.log(1900), Math.log(3800)))
    camera.near = Math.max(0.05, height * 0.02)
    camera.far = Math.max(700, height * 4)
    camera.fov = DESK_FOV
    camera.updateProjectionMatrix()
    if (progress === 1) journey.phase = 'walk'
  }

  function walk(step) {
    const { keys } = controls
    if (keys.forward) journey.walkTarget += step / 11
    if (keys.back) journey.walkTarget -= step / 11
    if (keys.back) journey.isAutomatic = false
    if (journey.isAutomatic) journey.walkTarget += step / AUTOMATIC_SECONDS
    journey.walkTarget = clamp(journey.walkTarget, 0, 1)
    // A fast scroll does not make the avatar fly
    const wanted = (journey.walkTarget - journey.walk) * (1 - Math.exp(-5 * step))
    journey.walk += clamp(wanted, -step / 3.2, step / 3.2)
    if (journey.walkTarget === 1 && journey.walk > 0.998) {
      Object.assign(journey, { walk: 1, phase: 'ride', isAutomatic: false, push: 0 })
      resetBike()
    }
  }

  function ride(step) {
    const { keys, isBlocked } = controls
    // Close to the house, a scroll back while the bike stands still goes back to the walk
    const isAtStart = Math.hypot(bike.u - START.u, bike.v - START.v) < 1.2
    if (isAtStart && journey.push < 0 && Math.abs(bike.speed) < 0.4) {
      Object.assign(journey, { phase: 'walk', walkTarget: 1 + journey.push * 0.05, push: 0 })
      return
    }
    moveBike(
      bike,
      {
        throttle: (keys.forward ? 1 : 0) - (keys.back ? 1 : 0),
        steer: (keys.left ? 1 : 0) - (keys.right ? 1 : 0),
        brake: Boolean(keys.brake) || isBlocked,
        push: clamp(journey.push, -2, 2)
      },
      step
    )
    journey.push = 0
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

    bicycle.current.position.set(bike.x, bike.y, bike.z)
    // The bike stands on its stand until the visitor sits on it. On a bridge it follows the slope.
    bicycle.current.rotation.set(state.slope, bike.heading, -bike.lean - 0.09 * (1 - journey.ride))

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

  function follow(camera, step) {
    const { walk: progress, ride: seat } = journey
    const { target, point, euler, quaternion, look } = state
    const isRiding = journey.phase === 'ride'
    const [followed] = isRiding ? [1] : sampleWalk('follow', progress)
    const [behind] = isRiding ? [0] : sampleWalk('behind', progress)
    const [pitch] = isRiding ? [-0.24] : sampleWalk('pitch', progress)
    journey.isFirstPerson = followed === 1 && behind < 0.3
    journey.altitude = journey.cloud = 0

    // The mouse turns the head
    const { mouse } = controls
    look.x = damp(look.x, -mouse.x * lerp(0.3, 1.3, seat), 5, step)
    // On the bike the head goes down only a little, because the arms of the view end at the elbow
    const nod = mouse.y > 0 ? lerp(0.2, 0.06, seat) : lerp(0.2, 0.6, seat)
    look.y = damp(look.y, -mouse.y * nod, 5, step)

    // Desk
    camera.up.copy(UP)
    camera.position.copy(DESK_CAMERA)
    target.copy(DESK_TARGET)
    camera.lookAt(target)
    camera.translateX(mouse.x * 0.08)
    camera.translateY(-mouse.y * 0.05)
    camera.lookAt(target)

    if (followed > 0) {
      const { position, rotation } = avatar.current
      state.bob += journey.speed * step * 4.4
      const bob = isRiding ? 0 : 0.018 * Math.sin(state.bob) * Math.min(1, journey.speed)
      state.slope = isRiding ? damp(state.slope, slopeAt(), 12, step) : 0
      const heading = rotation.y
      // On a bridge the eyes tilt with the bike, or the arms would move out of the picture
      point
        .set(-behind * 0.24, EYES + bob + behind * 0.06 + 0.05 * seat, -behind - 0.6 * seat)
        .applyEuler(euler.set(state.slope, heading, 0))
        .add(position)
      euler.set(
        pitch + look.y - state.slope * 0.8,
        heading + Math.PI + look.x,
        bike.lean * 0.35 * seat
      )
      quaternion.setFromEuler(euler)
      // The way from the desk to the back of the avatar stays in the room
      camera.position.lerp(point, followed)
      camera.quaternion.slerp(quaternion, followed)
    }

    const wind = isRiding ? 5 * smoothstep(Math.abs(bike.speed), 2, 7.5) : 0
    camera.fov = lerp(DESK_FOV, EYES_FOV, smoothstep(followed - behind / 1.75, 0, 1)) + wind
    camera.near = 0.05
    camera.far = 700
    camera.updateProjectionMatrix()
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
