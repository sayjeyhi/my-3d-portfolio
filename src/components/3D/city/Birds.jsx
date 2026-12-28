import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Color, DoubleSide, MeshStandardMaterial, Object3D } from 'three'
import { angleAt, bend, heightAt, WATER_Y } from '../ride/map'
import { bike, shared } from '../ride/journey'
import { createMesher } from './mesher'
import { createRandom } from './random'

/** Middle of each group in the plan: [u, v]. */
const FLOCKS = [
  [-13, 2.6],
  [27, 4.2],
  [-52, 3],
  [9, 25.4],
  [-34, 26],
  [20, -25.5],
  [58, 3.4]
]
const PER_FLOCK = 7
/** They fly away when the bike is this close, and stay away for some seconds. */
const FEAR = 5.5
const AWAY_SECONDS = 9
const FLIGHT_SECONDS = 2.6
const GREYS = ['#4b525a', '#5b626a', '#3a3f47', '#6b7076']

/** Pigeon with legs, or a duck with a green head, a yellow bill and a wide body on the water. */
function buildBody(isDuck = false) {
  const mesher = createMesher()
  const { pipe } = mesher.world
  if (isDuck) {
    pipe(
      'bird',
      [
        [0, 0.12, -0.2],
        [0, 0.09, -0.12],
        [0, 0.075, -0.03],
        [0, 0.08, 0.06],
        [0, 0.1, 0.12],
        [0, 0.11, 0.135]
      ],
      [0.012, 0.055, 0.075, 0.07, 0.042, 0.01],
      '#8b8378',
      10
    )
    pipe(
      'bird',
      [
        [0, 0.09, 0.09],
        [0, 0.15, 0.115],
        [0, 0.17, 0.118]
      ],
      [0.045, 0.026, 0.024],
      '#5b3a26',
      9
    )
    pipe(
      'bird',
      [
        [0, 0.17, 0.118],
        [0, 0.2, 0.125],
        [0, 0.225, 0.13],
        [0, 0.24, 0.13]
      ],
      [0.024, 0.033, 0.026, 0.004],
      '#14432e',
      9
    )
    pipe(
      'bird',
      [
        [0, 0.203, 0.15],
        [0, 0.195, 0.2]
      ],
      [0.015, 0.009],
      '#d1a02c',
      6
    )
    return mesher.build().bird
  }
  pipe(
    'bird',
    [
      [0, 0.13, -0.2],
      [0, 0.13, -0.11],
      [0, 0.13, -0.05],
      [0, 0.14, 0.03],
      [0, 0.17, 0.09],
      [0, 0.215, 0.11],
      [0, 0.245, 0.12],
      [0, 0.262, 0.125]
    ],
    [0.018, 0.034, 0.058, 0.062, 0.043, 0.028, 0.026, 0.004],
    '#ffffff',
    9
  )
  pipe(
    'bird',
    [
      [0, 0.243, 0.14],
      [0, 0.232, 0.172]
    ],
    [0.009, 0.002],
    '#5a5048',
    5
  )
  for (const side of [-0.022, 0.022])
    pipe(
      'bird',
      [
        [side, 0.09, 0],
        [side, 0, 0.012]
      ],
      0.006,
      '#c2543f',
      4
    )
  return mesher.build().bird
}

/** One wing at the shoulder, to the side of +x. */
function buildWing() {
  const mesher = createMesher()
  mesher.world.quad(
    'wing',
    [
      [0, 0, -0.07],
      [0.3, 0, -0.1],
      [0.26, 0, 0.02],
      [0, 0, 0.06]
    ],
    '#7f868e'
  )
  return mesher.build().wing
}

const dummy = new Object3D()
const color = new Color()

/** Ducks on the canal: [u, v, direction, metres per second]. */
const DUCKS = [
  [-20, 9.6, 1, 0.22],
  [-21, 10.1, 1, 0.22],
  [-20.6, 10.7, 1, 0.22],
  [14, 17.5, -1, 0.3],
  [14.9, 18, -1, 0.3],
  [40, 10.2, 1, 0.25],
  [41, 9.6, 1, 0.25],
  [-48, 18.6, -1, 0.2],
  [30, 9.2, -1, 0.16]
]
/** They swim this far and come back. */
const SWIM = 9

/** Ducks that swim up and down along the walls of the canal. */
export function Ducks() {
  const ducks = useRef()
  const [body, material] = useMemo(
    () => [buildBody(true), new MeshStandardMaterial({ vertexColors: true, roughness: 0.65 })],
    []
  )
  useFrame(() => {
    const time = shared.uTime.value
    DUCKS.forEach(([u, v, direction, pace], i) => {
      // A slow way there and back, with a small turn at both ends
      const part = (time * pace) / SWIM + i * 0.05
      const at = u + direction * SWIM * Math.sin(part)
      const [x, z] = bend(at, v + 0.35 * Math.sin(part * 2))
      dummy.position.set(x, WATER_Y - 0.035 + 0.008 * Math.sin(time * 2 + i), z)
      const along = direction * Math.cos(part)
      dummy.rotation.set(0, Math.atan2(along, 0.25 * Math.cos(part * 2)) + angleAt(at), 0)
      dummy.scale.setScalar(1.5)
      dummy.updateMatrix()
      ducks.current.setMatrixAt(i, dummy.matrix)
    })
    ducks.current.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh
      ref={ducks}
      args={[body, material, DUCKS.length]}
      frustumCulled={false}
      castShadow
    />
  )
}

/** Pigeons that pick on the street and fly away from the bike. */
export function Pigeons() {
  const bodies = useRef()
  const wings = useRef()
  const { birds, body, wing, material, wingMaterial } = useMemo(() => {
    const random = createRandom(29)
    const birds = FLOCKS.flatMap(([u, v]) =>
      Array.from({ length: PER_FLOCK }, () => {
        const place = [u + random.between(-1.5, 1.5), v + random.between(-0.8, 0.8)]
        const [x, z] = bend(...place)
        return {
          x,
          z,
          y: heightAt(...place) + 0.01,
          turn: random.between(0, 6.3),
          phase: random.between(0, 30),
          /** Seconds since the bird flew up, or null on the street. */
          flight: null,
          way: random.between(-0.7, 0.7)
        }
      })
    )
    return {
      birds,
      body: buildBody(),
      wing: buildWing(),
      material: new MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }),
      wingMaterial: new MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.8,
        side: DoubleSide
      })
    }
  }, [])
  useFrame((_, delta) => {
    const step = Math.min(delta, 0.05)
    const time = shared.uTime.value
    birds.forEach((bird, i) => {
      const away = Math.hypot(bird.x - bike.x, bird.z - bike.z)
      if (bird.flight === null && away < FEAR + bird.way && Math.abs(bike.speed) > 0.6) {
        bird.flight = 0
        bird.turn = Math.atan2(bird.x - bike.x, bird.z - bike.z) + bird.way
      }
      if (bird.flight !== null) {
        bird.flight += step
        if (bird.flight > AWAY_SECONDS && away > 14) bird.flight = null
      }
      const part = bird.flight === null ? 0 : bird.flight / FLIGHT_SECONDS
      const isFlying = part > 0 && part < 1
      const far = part * 13
      const beat = time * 0.35 + bird.phase
      // On the street: some fast picks, then a moment to look around
      const picks = Math.sin(beat * 2) > 0.1 ? Math.max(0, Math.sin(time * 9 + bird.phase)) : 0
      const look = bird.turn + (isFlying ? 0 : Math.floor(beat) * 1.7)
      dummy.position.set(
        bird.x + Math.sin(bird.turn) * far,
        bird.y + 7 * part ** 1.3,
        bird.z + Math.cos(bird.turn) * far
      )
      dummy.rotation.set(isFlying ? -0.35 : picks * 0.75, look, 0, 'YXZ')
      dummy.scale.setScalar(part >= 1 ? 0 : 1)
      dummy.updateMatrix()
      bodies.current.setMatrixAt(i, dummy.matrix)
      const root = dummy.matrix.clone()
      for (const side of [0, 1]) {
        const flap = Math.sin(time * 42 + bird.phase) * 0.95 + 0.25
        dummy.position.set(side ? -0.04 : 0.04, 0.17, 0.01)
        dummy.rotation.set(0, 0, side ? -flap : flap)
        dummy.scale.set(isFlying ? (side ? -1 : 1) : 0, isFlying ? 1 : 0, isFlying ? 1 : 0)
        dummy.updateMatrix()
        wings.current.setMatrixAt(i * 2 + side, dummy.matrix.premultiply(root))
      }
    })
    bodies.current.instanceMatrix.needsUpdate = true
    wings.current.instanceMatrix.needsUpdate = true
  })
  return (
    <>
      <instancedMesh
        ref={mesh => {
          bodies.current = mesh
          mesh && birds.forEach((_, i) => mesh.setColorAt(i, color.set(GREYS[i % GREYS.length])))
        }}
        args={[body, material, birds.length]}
        frustumCulled={false}
        castShadow
        receiveShadow
      />
      <instancedMesh
        ref={wings}
        args={[wing, wingMaterial, birds.length * 2]}
        frustumCulled={false}
      />
    </>
  )
}
