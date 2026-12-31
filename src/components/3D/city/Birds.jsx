import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useTexture } from '@react-three/drei/core/useTexture'
import {
  Color,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedMesh,
  MeshStandardMaterial,
  Object3D,
  sRGBEncoding
} from 'three'
import { getCity, heightAt, WATER_Y } from '../ride/map'
import { bike, journey, shared } from '../ride/journey'
import { hero } from '../ride/visit'
import { createMesher } from './mesher'
import { usePack } from './pack'
import { createPigeons, movePigeon } from './pigeons'

/** A duck with a green head, a yellow bill and a wide body on the water. */
function buildDuck() {
  const mesher = createMesher()
  const { pipe } = mesher.world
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

const dummy = new Object3D()
const color = new Color()

/** They swim this far and come back. */
const SWIM = 5

/** Ducks that swim up and down along the walls of the canal. */
export function Ducks() {
  const ducks = useRef()
  const [places, body, material] = useMemo(
    () => [
      getCity().ducks,
      buildDuck(),
      new MeshStandardMaterial({ vertexColors: true, roughness: 0.65 })
    ],
    []
  )
  useFrame(() => {
    const time = shared.uTime.value
    places.forEach(([x, z, turn], i) => {
      // A slow way there and back, with a small turn at both ends
      const part = (time * (0.16 + (i % 4) * 0.045)) / SWIM + i * 0.7
      const [along, side] = [SWIM * Math.sin(part), 0.35 * Math.sin(part * 2)]
      const [sin, cos] = [Math.sin(turn), Math.cos(turn)]
      dummy.position.set(
        x + sin * along + cos * side,
        WATER_Y - 0.035 + 0.008 * Math.sin(time * 2 + i),
        z + cos * along - sin * side
      )
      dummy.rotation.set(0, turn + Math.atan2(0.25 * Math.cos(part * 2), Math.cos(part)), 0)
      dummy.scale.setScalar(1.5)
      dummy.updateMatrix()
      ducks.current.setMatrixAt(i, dummy.matrix)
    })
    ducks.current.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh
      ref={ducks}
      args={[body, material, places.length]}
      frustumCulled={false}
      castShadow
    />
  )
}

const PIGEONS = '/models/street/pigeon.bin'
const FEATHERS = '/models/street/pigeon.webp'
/** Farther than this from the visitor, nobody sees a pigeon. In metres. */
const SEEN = 70

/**
 * Material of the pigeons. `aPose` moves each corner by its `move`: a bird on the street bends down to the ground, and
 * a bird in the air turns its wings around the shoulders.
 */
function createFeathers(map, isFlying) {
  const material = new MeshStandardMaterial({
    map,
    roughness: 0.75,
    alphaTest: 0.5,
    side: DoubleSide
  })
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec3 move;
        attribute float aPose;`
      )
      .replace(
        '#include <begin_vertex>',
        isFlying
          ? `#include <begin_vertex>
            float span = move.x * max(abs(position.x) - 0.035, 0.0);
            // The tip of the wing comes a little after the arm
            float beat = sin(aPose - span * 3.0) * 0.95 + 0.18;
            transformed.x -= sign(position.x) * span * (1.0 - cos(beat));
            transformed.y += span * sin(beat);`
          : `#include <begin_vertex>
            transformed += move * aPose;`
      )
  }
  material.customProgramCacheKey = () => `feathers-${isFlying}`
  return material
}

/** Pigeons that walk around, pick on the street, and fly a round over the houses when the bike comes. */
export function Pigeons() {
  const { geometries } = usePack(PIGEONS)
  const picture = useTexture(FEATHERS)
  const { birds, standing, flying } = useMemo(() => {
    Object.assign(picture, { encoding: sRGBEncoding, flipY: false, anisotropy: 4 })
    picture.needsUpdate = true
    const birds = createPigeons(getCity().flocks)
    const createMesh = (geometry, isFlying) => {
      const own = geometry.clone()
      own.setAttribute('aPose', new InstancedBufferAttribute(new Float32Array(birds.length), 1))
      const mesh = new InstancedMesh(own, createFeathers(picture, isFlying), birds.length)
      birds.forEach((_, i) => mesh.setColorAt(i, color.set('#ffffff')))
      return Object.assign(mesh, { frustumCulled: false, castShadow: true, count: 0 })
    }
    return {
      birds,
      standing: createMesh(geometries.stand, false),
      flying: createMesh(geometries.fly, true)
    }
  }, [geometries, picture])

  useFrame((_, delta) => {
    const step = shared.isStill ? 0 : Math.min(delta, 0.05)
    const { focus } = journey
    const isOnFoot = journey.phase === 'street'
    const scarer = isOnFoot ? { x: hero.x, z: hero.z, speed: hero.speed, isOnFoot } : bike
    standing.count = flying.count = 0
    for (const bird of birds) {
      if (Math.hypot(bird.home[0] - focus.x, bird.home[1] - focus.z) > SEEN) continue
      movePigeon(bird, birds, scarer, step)
      const mesh = bird.isFlying ? flying : standing
      dummy.position.set(bird.x, heightAt(bird.x, bird.z) + bird.height, bird.z)
      dummy.rotation.set(-bird.climb, bird.turn, bird.lean, 'YXZ')
      dummy.scale.setScalar(bird.size)
      dummy.updateMatrix()
      const i = mesh.count++
      mesh.setMatrixAt(i, dummy.matrix)
      mesh.setColorAt(i, color.set(bird.tint))
      mesh.geometry.attributes.aPose.array[i] = bird.isFlying ? bird.beat : bird.bend
    }
    for (const mesh of [standing, flying]) {
      mesh.visible = mesh.count > 0
      mesh.instanceMatrix.needsUpdate = true
      mesh.instanceColor.needsUpdate = true
      mesh.geometry.attributes.aPose.needsUpdate = true
    }
  })
  return (
    <>
      <primitive object={standing} receiveShadow />
      <primitive object={flying} />
    </>
  )
}
