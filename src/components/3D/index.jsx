import { useScroll } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useAtom, useSetAtom } from 'jotai'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Euler, MathUtils, Quaternion, Spherical, Vector3 } from 'three'
import { isSidebarOpenedAtom } from '@/atoms/menu.js'
import { avatarCurrentAnimationAtom } from '@/atoms/3d.js'
import { Amsterdam } from './Amsterdam'
import { Assendelft } from './Assendelft'
import { Avatar } from './Avatar'
import { AvatarEffects } from './AvatarEffects'
import { Bicycle, ParkedBicycles } from './Bicycle'
import { City } from './City'
import { Planet } from './Planet'
import { Sky } from './Sky'
import {
  ASSENDELFT_MATRIX,
  CONTACT_PAGE,
  FLIGHT,
  isInAssendelft,
  journey,
  PARK_PAGE,
  LAST_PAGE,
  sample,
  shared,
  STREET_Y
} from './timeline'

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

// Move of the camera and of its target while the menu is open in the office
const MENU_CAMERA = new Vector3(-5.202, 0.492, -0.762)
const MENU_TARGET = new Vector3(14.657, -2.866, 0.72)

// Size of the avatar and the bike in Amsterdam
const BIKE_SCALE = 0.5

const HOME_TURN = new Quaternion().setFromRotationMatrix(ASSENDELFT_MATRIX)
const HOME_UP = new Vector3(0, 1, 0).applyQuaternion(HOME_TURN)
const WORLD_UP = new Vector3(0, 1, 0)

// View from the highest point: what the camera looks at, and [distance, angle from straight down, turn]
const TOP_TARGET = new Vector3(25, 0, 43)
const TOP_VIEW = [800, 0.55, 0.5236]

function getAnimation(page, speed) {
  if (page < 0.25) return 'Typing'
  if (page > CONTACT_PAGE - 0.03) return 'PhoneCall'
  if (Math.abs(speed) < 0.12 || journey.ride > 0) return 'Idle'
  return isInAssendelft(page) ? 'Running' : 'Walking'
}

export const ThreeD = () => {
  const scroll = useScroll()
  const avatar = useRef()
  const bike = useRef()
  const [section, setSection] = useState(0)
  const setAnimation = useSetAtom(avatarCurrentAnimationAtom)
  const [menuOpened, setMenuOpened] = useAtom(isSidebarOpenedAtom)

  const state = useMemo(
    () => ({
      menu: 0,
      turn: 0,
      mouse: { x: 0, y: 0 },
      values: [],
      previous: new Vector3(),
      offset: new Vector3(),
      view: new Spherical(),
      target: new Vector3(),
      rotation: new Euler(0, 0, 0, 'YXZ')
    }),
    []
  )

  useEffect(() => {
    const handleMouseMove = event => {
      state.mouse.x = event.clientX / window.innerWidth - 0.5
      state.mouse.y = event.clientY / window.innerHeight - 0.5
    }
    window.addEventListener('mousemove', handleMouseMove)
    return () => window.removeEventListener('mousemove', handleMouseMove)
  }, [])

  useFrame(({ camera, gl }, delta) => {
    const step = Math.min(delta, 0.1)
    const page = scroll.offset * LAST_PAGE
    const isHome = isInAssendelft(page)
    const { values, target, previous, offset, view } = state

    if (!prefersReducedMotion) shared.uTime.value += step
    shared.uPixelsPerUnit.value = (gl.domElement.height / 2) * camera.projectionMatrix.elements[5]

    /**
     * Avatar
     */
    previous.fromArray(journey.position)
    const isSamePlace = isHome === isInAssendelft(journey.page)
    const direction = Math.sign(page - journey.page)
    journey.page = page

    // The bike looks along its path
    const [bikeX, bikeZ] = sample('bikePosition', page, values)
    const [ahead, behind] = [0.02, -0.02].map(step =>
      sample('bikePosition', MathUtils.clamp(page, 2.98, PARK_PAGE - 0.03) + step)
    )
    const heading = Math.atan2(ahead[0] - behind[0], ahead[1] - behind[1])
    const [ride] = sample('ride', page, values)
    journey.ride = isHome ? 0 : ride
    const { position: bikePosition, rotation: bikeRotation } = bike.current
    journey.ridden +=
      (direction * Math.hypot(bikeX - bikePosition.x, bikeZ - bikePosition.z)) / BIKE_SCALE
    bikePosition.set(bikeX, STREET_Y, bikeZ)
    // The parked bike leans on its stand
    bikeRotation.set(0, heading, 0.12 * (1 - ride))

    avatar.current.position.fromArray(
      sample(isHome ? 'homePosition' : 'avatarPosition', page, values)
    )
    if (isHome) avatar.current.position.applyMatrix4(ASSENDELFT_MATRIX)
    else if (page < PARK_PAGE) avatar.current.position.copy(bikePosition)
    avatar.current.position.toArray(journey.position)

    // Speed along the path. It is negative when the visitor scrolls up.
    const speed = isSamePlace
      ? (direction * previous.distanceTo(avatar.current.position)) / step
      : 0
    journey.speed = MathUtils.damp(journey.speed, speed, 10, step)

    // Walk or run back when the visitor scrolls up
    const isOnFoot = isHome ? page > 0.25 : page > PARK_PAGE + 0.1 && page < CONTACT_PAGE - 0.03
    if (isOnFoot && journey.speed < -0.12) state.turnTo = Math.PI
    else if (!isOnFoot || journey.speed > 0.05) state.turnTo = 0
    state.turn = MathUtils.damp(state.turn, state.turnTo ?? 0, 9, step)

    const [lean, turn] = isHome ? sample('homeRotation', page, values) : [0, heading]
    state.rotation.set(lean, turn + state.turn, 0)
    avatar.current.quaternion.setFromEuler(state.rotation)
    if (isHome) avatar.current.quaternion.premultiply(HOME_TURN)
    avatar.current.scale.setScalar(isHome ? sample('homeScale', page, values)[0] : BIKE_SCALE)
    setAnimation(getAnimation(page, journey.speed))

    /**
     * Camera
     */
    state.menu = MathUtils.damp(state.menu, menuOpened ? 1 : 0, 4, step)
    camera.position.fromArray(sample(isHome ? 'homeCamera' : 'camera', page, values))
    target.fromArray(sample(isHome ? 'homeTarget' : 'target', page, values))
    camera.position.addScaledVector(MENU_CAMERA, state.menu)
    target.addScaledVector(MENU_TARGET, state.menu)
    if (isHome) {
      camera.position.applyMatrix4(ASSENDELFT_MATRIX)
      target.applyMatrix4(ASSENDELFT_MATRIX)
    } else {
      camera.position.add(avatar.current.position)
      target.add(avatar.current.position)
      // During the ride the camera waits at the corner, then it goes along
      const wait = 1 - MathUtils.smoothstep(page, 3.55, 4)
      camera.position.lerp(offset.fromArray(sample('rideCamera', page, values)), wait)
      target.lerp(offset.fromArray(sample('rideTarget', page, values)), wait)
    }

    // Between the towns, mix this view with the view from the highest point
    const climb = isHome
      ? MathUtils.smoothstep(page, FLIGHT.leave, FLIGHT.top)
      : 1 - MathUtils.smoothstep(page, FLIGHT.top, FLIGHT.arrive)
    view.setFromVector3(offset.subVectors(camera.position, target))
    if (climb > 0) {
      const [distance, tilt, turn] = TOP_VIEW
      const start = view.radius
      // Equal steps of the scroll change the distance by equal factors, so the zoom feels even
      view.radius = start * (distance / start) ** climb
      // Look down until the end of the dive, so the camera stays above the roofs
      view.phi = MathUtils.lerp(view.phi, tilt, 1 - (1 - climb) ** 4)
      view.theta = MathUtils.lerp(view.theta, turn, climb)
      target.lerp(TOP_TARGET, (view.radius - start) / (distance - start))
      camera.position.setFromSpherical(view).add(target)
    }
    journey.distance = view.radius
    journey.altitude = MathUtils.smoothstep(Math.log(view.radius), Math.log(40), Math.log(600))
    camera.near = Math.max(0.05, view.radius * 0.02)
    // The glow around the planet is far behind the horizon
    camera.far = 200 + view.radius * 4 + 3000 * journey.altitude
    camera.updateProjectionMatrix()

    // The mouse moves the camera a little
    const reach = Math.max(0.12, view.radius * 0.01)
    camera.position.y -= state.mouse.y * reach * 0.67
    camera.up.lerpVectors(WORLD_UP, HOME_UP, isHome ? 1 - climb : 0)
    camera.lookAt(target)
    camera.translateX(state.mouse.x * reach)

    /**
     * Page state
     */
    setSection(Math.min(Math.floor(page), 3))
    if (menuOpened && page > 0.25 && page < 0.75) setMenuOpened(false)
  })

  return (
    <>
      <Sky />
      <group ref={avatar}>
        <Avatar />
      </group>
      <group ref={bike} rotation-order="YXZ" scale={BIKE_SCALE}>
        <Bicycle />
      </group>
      <ParkedBicycles />
      <AvatarEffects />
      <Assendelft section={section} />
      <Planet />
      <Amsterdam />
      <City />
    </>
  )
}
