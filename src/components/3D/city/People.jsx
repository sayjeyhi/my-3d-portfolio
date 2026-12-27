import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  MeshDepthMaterial,
  MeshStandardMaterial,
  Object3D,
  Quaternion,
  RGBADepthPacking,
  SphereGeometry,
  Vector3
} from 'three'
import { mergeBufferGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { angleAt, bend, heightAt } from '../ride/map'
import { bike as rider, shared } from '../ride/journey'
import { buildStreetBike } from '../Bicycle'
import { createRandom } from './random'
import { VIEW_END } from './streets'

const COATS = [
  '#2b3440',
  '#6d2f2b',
  '#3d4a3c',
  '#b08a4e',
  '#1f2124',
  '#7d7a72',
  '#28486b',
  '#a34a38',
  '#cfc5b0',
  '#54395a'
]
const TROUSERS = ['#1d2430', '#2c3a52', '#3a3632', '#15171a', '#5b5346']
const SKIN = ['#e2b594', '#c98f68', '#8a5a3c', '#f0c9ad', '#5e3b28']
const HAIR = ['#2a1d14', '#5b3b20', '#111111', '#a67c45', '#8a8782', '#6e2f1b']
const COLORS = [COATS, TROUSERS, SKIN, HAIR]
const [COAT, LEG, SKIN_PART, HAIR_PART] = [0, 1, 2, 3]

/**
 * Person of 1.75 m that looks along +z. `part` picks the colour, `limb` moves the vertex while walking:
 * 1 left leg, 2 right leg, 3 left arm, 4 right arm.
 */
function buildPerson(isRiding) {
  const parts = []
  const add = (geometry, part, limb = 0) => {
    const { count } = geometry.attributes.position
    geometry.setAttribute('part', new Float32BufferAttribute(new Float32Array(count).fill(part), 1))
    geometry.setAttribute('limb', new Float32BufferAttribute(new Float32Array(count).fill(limb), 1))
    parts.push(geometry.toNonIndexed())
  }
  const ball = ([x, y, z], [a, b, c], part, limb) =>
    add(new SphereGeometry(1, 14, 10).scale(a, b, c).translate(x, y, z), part, limb)
  const bar = (from, to, r0, r1, part, limb) => {
    const [start, end] = [new Vector3(...from), new Vector3(...to)]
    const along = end.clone().sub(start)
    const turn = new Quaternion().setFromUnitVectors(
      new Vector3(0, 1, 0),
      along.clone().normalize()
    )
    const middle = start.clone().add(end).multiplyScalar(0.5)
    add(
      new CylinderGeometry(r1, r0, along.length(), 10).applyQuaternion(turn).translate(...middle),
      part,
      limb
    )
    ball(to, [r1, r1, r1], part, limb)
  }
  const hip = isRiding ? 1.0 : 0.92
  const lean = isRiding ? 0.12 : 0
  const back = isRiding ? -0.22 : 0
  const at = (x, y, z) => [x, y, z + back]
  // Body, neck, head and hair
  add(
    new CylinderGeometry(0.19, 0.2, 0.52, 14)
      .scale(1, 1, 0.66)
      .translate(...at(0, hip + 0.3, lean * 0.4)),
    COAT
  )
  ball(at(0, hip + 0.55, lean * 0.8), [0.21, 0.09, 0.13], COAT)
  ball(at(0, hip + 0.02, 0), [0.2, 0.12, 0.145], isRiding ? LEG : COAT)
  bar(at(0, hip + 0.56, lean), at(0, hip + 0.66, lean), 0.055, 0.05, SKIN_PART)
  ball(at(0, hip + 0.74, lean + 0.02), [0.085, 0.115, 0.1], SKIN_PART)
  ball(at(0, hip + 0.78, lean - 0.01), [0.095, 0.105, 0.105], HAIR_PART)
  for (const [side, leg, arm] of [
    [1, 1, 3],
    [-1, 2, 4]
  ]) {
    const x = side * 0.09
    if (isRiding) {
      const knee = side > 0 ? [0.62, 0.32] : [0.86, 0.36]
      const foot = side > 0 ? [0.2, 0.2] : [0.46, 0.16]
      bar(at(x, hip, 0), at(x * 1.2, knee[0], knee[1]), 0.085, 0.06, LEG)
      bar(at(x * 1.2, knee[0], knee[1]), at(x * 1.2, foot[0], foot[1]), 0.06, 0.042, LEG)
      ball(at(x * 1.2, foot[0] - 0.04, foot[1] + 0.06), [0.045, 0.045, 0.13], HAIR_PART)
      bar(at(side * 0.22, hip + 0.52, lean), at(side * 0.29, hip + 0.28, 0.24), 0.055, 0.045, COAT)
      bar(at(side * 0.29, hip + 0.28, 0.24), at(side * 0.27, hip + 0.12, 0.46), 0.045, 0.036, COAT)
      ball(at(side * 0.27, hip + 0.12, 0.5), [0.04, 0.035, 0.055], SKIN_PART)
    } else {
      bar([x, 0.92, 0], [x, 0.5, 0.01], 0.088, 0.062, LEG, leg)
      bar([x, 0.5, 0.01], [x, 0.09, 0], 0.062, 0.045, LEG, leg)
      ball([x, 0.045, 0.05], [0.048, 0.05, 0.135], HAIR_PART, leg)
      bar([side * 0.225, 1.43, 0], [side * 0.26, 1.15, 0], 0.056, 0.047, COAT, arm)
      bar([side * 0.26, 1.15, 0], [side * 0.26, 0.9, 0.05], 0.047, 0.037, COAT, arm)
      ball([side * 0.26, 0.85, 0.06], [0.035, 0.055, 0.045], SKIN_PART, arm)
    }
  }
  return mergeBufferGeometries(parts)
}

const WALK = `
  float swing = sin(aPhase);
  if (limb > 0.5) {
    bool isLeg = limb < 2.5;
    float side = (limb < 1.5 || limb > 3.5) ? 1.0 : -1.0;
    float turn = side * swing * (isLeg ? 0.5 : 0.42);
    if (isLeg && transformed.y < 0.5) {
      // The knee bends while the leg moves to the front
      float knee = 0.75 * max(0.0, side * cos(aPhase)) + 0.08;
      vec2 low = transformed.yz - vec2(0.5, 0.0);
      transformed.yz = vec2(0.5, 0.0) + mat2(cos(knee), -sin(knee), sin(knee), cos(knee)) * low;
    }
    float pivot = isLeg ? 0.92 : 1.43;
    vec2 limbPoint = transformed.yz - vec2(pivot, 0.0);
    transformed.yz = vec2(pivot, 0.0) + mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * limbPoint;
  }
  transformed.y += 0.025 * abs(cos(aPhase)) - 0.02;
`

function createPersonMaterials(walks) {
  const patch = hasColor => shader => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute float part, limb, aPhase;
        attribute vec3 aCoat, aLeg, aSkin, aHair;
        varying vec3 vPart;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        ${walks ? WALK : ''}
        vPart = part < 0.5 ? aCoat : part < 1.5 ? aLeg : part < 2.5 ? aSkin : aHair;`
      )
    if (!hasColor) return
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPart;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb = vPart;')
  }
  const material = new MeshStandardMaterial({ roughness: 0.85 })
  material.onBeforeCompile = patch(true)
  material.customProgramCacheKey = () => `person-${walks}`
  const depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking })
  depth.onBeforeCompile = patch(false)
  depth.customProgramCacheKey = () => `person-depth-${walks}`
  return [material, depth]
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
  [60.5, 1],
  [53.4, -1],
  [60.5, 1],
  [53.4, -1]
]

function createCrowd(count, lanes, speeds, seed) {
  const random = createRandom(seed)
  return Array.from({ length: count }, (_, i) => {
    const [v, direction] = lanes[i % lanes.length]
    return {
      u: random.between(-VIEW_END, VIEW_END),
      v: v + random.between(-0.15, 0.15),
      lane: v * direction,
      direction,
      pace: random.between(...speeds),
      speed: 1,
      size: random.between(0.94, 1.06),
      phase: random.between(0, 6),
      aside: 0,
      colors: COLORS.map(random.pick)
    }
  })
}

const dummy = new Object3D()

/** Cyclists of one lane keep a distance. Returns the share of the own speed that is possible. */
function gapSpeed(people, person, isRiding) {
  if (!isRiding) return 1
  let gap = Infinity
  for (const other of people) {
    if (other === person || other.lane !== person.lane) continue
    const ahead = (other.u - person.u) * person.direction
    if (ahead >= 0) gap = Math.min(gap, ahead)
  }
  return (gap - 2.4) / 2
}

function Crowd({ people, isRiding, children }) {
  const mesh = useRef()
  const extra = useRef()
  const [geometry, [material, depth]] = useMemo(() => {
    const person = buildPerson(isRiding)
    const color = new Color()
    ;['aCoat', 'aLeg', 'aSkin', 'aHair'].forEach((name, part) => {
      const values = people.flatMap(({ colors }) => color.set(colors[part]).toArray())
      person.setAttribute(name, new InstancedBufferAttribute(new Float32Array(values), 3))
    })
    person.setAttribute('aPhase', new InstancedBufferAttribute(new Float32Array(people.length), 1))
    return [person, createPersonMaterials(!isRiding)]
  }, [])
  useLayoutEffect(() => {
    extra.current = mesh.current.parent.children.find(
      child => child !== mesh.current && child.isInstancedMesh
    )
  }, [])

  useFrame((_, delta) => {
    const step = shared.isStill ? 0 : Math.min(delta, 0.1)
    const { aPhase } = geometry.attributes
    people.forEach((person, i) => {
      const { direction, v } = person
      const ahead = (rider.u - person.u) * direction
      const beside = rider.v - v
      // People step aside, cyclists wait behind the visitor
      const isClose = Math.abs(ahead) < 4 && Math.abs(beside) < 1.3
      const isBehind = isRiding && ahead > 0 && ahead < 6 && Math.abs(beside) < 1.1
      const limit = isBehind ? rider.speed / person.pace : gapSpeed(people, person, isRiding)
      person.speed += (Math.min(1, Math.max(0, limit)) - person.speed) * Math.min(1, 3 * step)
      const outside = isRiding
        ? Math.sign(-beside || 1)
        : [2.05, 52.05].some(lane => Math.abs(v - lane) < 1)
        ? -1
        : 1
      person.aside +=
        ((isClose ? outside * (isRiding ? 0.8 : 1) : 0) - person.aside) * Math.min(1, 4 * step)
      const move = person.pace * person.speed * step
      person.u += move * direction
      if (person.u * direction > VIEW_END) person.u = -VIEW_END * direction
      person.phase += move * 4.3
      const lane = v + person.aside
      const [x, z] = bend(person.u, lane)
      const onPavement = !isRiding && (lane < 1.7 || lane > 27.3) && (lane < 52.6 || lane > 61.4)
      dummy.position.set(x, heightAt(person.u, lane) + (onPavement ? 0.08 : 0), z)
      dummy.rotation.set(0, angleAt(person.u) + (direction * Math.PI) / 2, 0)
      dummy.scale.setScalar(person.size)
      dummy.updateMatrix()
      mesh.current.setMatrixAt(i, dummy.matrix)
      extra.current?.setMatrixAt(i, dummy.matrix)
      aPhase.array[i] = person.phase
    })
    aPhase.needsUpdate = true
    mesh.current.instanceMatrix.needsUpdate = true
    if (extra.current) extra.current.instanceMatrix.needsUpdate = true
  })

  return (
    <group>
      <instancedMesh
        ref={mesh}
        args={[geometry, material, people.length]}
        customDepthMaterial={depth}
        frustumCulled={false}
        castShadow
        receiveShadow
      />
      {children}
    </group>
  )
}

export function People() {
  const walkers = useMemo(() => createCrowd(72, WALKERS, [1.05, 1.6], 91), [])
  const cyclists = useMemo(() => createCrowd(26, CYCLISTS, [3.6, 5.2], 53), [])
  const bikeModel = useMemo(() => buildStreetBike(), [])
  const bikeMaterial = useMemo(
    () => new MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.3 }),
    []
  )
  return (
    <>
      <Crowd people={walkers} />
      <Crowd people={cyclists} isRiding>
        <instancedMesh
          args={[bikeModel, bikeMaterial, cyclists.length]}
          frustumCulled={false}
          castShadow
        />
      </Crowd>
    </>
  )
}
