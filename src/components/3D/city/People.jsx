import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  MathUtils,
  MeshDepthMaterial,
  MeshStandardMaterial,
  Object3D,
  RGBADepthPacking,
  SphereGeometry,
  Vector3
} from 'three'
import { mergeBufferGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { angleAt, bend, FENCE, heightAt, unbend, VIEW_END } from '../ride/map'
import { obstacles } from '../ride/chase'
import { bike as rider, shared } from '../ride/journey'
import { buildStreetBike } from '../Bicycle'
import { walkWay } from './places'
import { createRandom } from './random'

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
const [COAT, LEG, SKIN_PART, HAIR_PART, SHOE] = [0, 1, 2, 3, 4]

// Heights of the joints of a person who stands straight
const JOINTS = { hip: 0.9, knee: 0.48, ankle: 0.08, shoulder: 1.42, elbow: 1.14, wrist: 0.9 }
const SIDES = 12

/**
 * Person of 1.78 m that stands straight and looks along +z. `part` picks the colour, `limb` tells the shader
 * which joints move the vertex: 1 left leg, 2 right leg, 3 left arm, 4 right arm, 0 the rest.
 */
function buildPerson() {
  const parts = []
  const add = (geometry, part, limb = 0) => {
    const { count } = geometry.attributes.position
    geometry.setAttribute('part', new Float32BufferAttribute(new Float32Array(count).fill(part), 1))
    geometry.setAttribute('limb', new Float32BufferAttribute(new Float32Array(count).fill(limb), 1))
    geometry.deleteAttribute('uv')
    parts.push(geometry)
  }
  const ball = ([x, y, z], [a, b, c], part, limb) =>
    add(new SphereGeometry(1, 8, 6).scale(a, b, c).translate(x, y, z), part, limb)
  /** Smooth skin through oval rings [y, half width, half depth, x, z], from the bottom to the top. */
  const skin = (rings, part, limb) => {
    const curve = new CatmullRomCurve3(rings.map(([y, , , x = 0, z = 0]) => new Vector3(x, y, z)))
    const sizes = new CatmullRomCurve3(rings.map(([, w, d]) => new Vector3(w, d, 0)))
    const steps = rings.length * 2
    const geometry = new CylinderGeometry(1, 1, 1, SIDES, steps, false)
    const { position } = geometry.attributes
    const [middle, size] = [new Vector3(), new Vector3()]
    for (let i = 0; i < position.count; i++) {
      const t = MathUtils.clamp(position.getY(i) + 0.5, 0, 1)
      curve.getPoint(t, middle)
      sizes.getPoint(t, size)
      position.setXYZ(
        i,
        middle.x + position.getX(i) * size.x,
        middle.y,
        middle.z + position.getZ(i) * size.y
      )
    }
    geometry.computeVertexNormals()
    add(geometry, part, limb)
  }

  // Coat from the hem to the collar
  skin(
    [
      [0.8, 0.185, 0.135],
      [0.92, 0.178, 0.132],
      [1.08, 0.158, 0.118],
      [1.24, 0.178, 0.13, 0, 0.008],
      [1.38, 0.19, 0.122],
      [1.46, 0.14, 0.095],
      [1.51, 0.066, 0.066]
    ],
    COAT
  )
  skin(
    [
      [1.46, 0.052, 0.054],
      [1.58, 0.047, 0.05, 0, 0.012]
    ],
    SKIN_PART
  )
  // Head with jaw, nose, ears and eyes
  skin(
    [
      [1.545, 0.03, 0.035, 0, 0.045],
      [1.575, 0.056, 0.07, 0, 0.026],
      [1.64, 0.072, 0.092, 0, 0.014],
      [1.71, 0.076, 0.098, 0, 0.006],
      [1.765, 0.05, 0.066],
      [1.785, 0.012, 0.016]
    ],
    SKIN_PART
  )
  ball([0, 1.645, 0.108], [0.012, 0.02, 0.018], SKIN_PART)
  for (const side of [-1, 1]) {
    ball([side * 0.075, 1.65, 0.005], [0.012, 0.028, 0.018], SKIN_PART)
    ball([side * 0.029, 1.672, 0.092], [0.0095, 0.008, 0.008], HAIR_PART)
  }
  add(
    new SphereGeometry(1, SIDES, 10, 0, Math.PI * 2, 0, 1.75)
      .scale(0.086, 0.105, 0.112)
      .rotateX(-0.42)
      .translate(0, 1.7, -0.012),
    HAIR_PART
  )

  const { hip, knee, ankle, shoulder, elbow, wrist } = JOINTS
  for (const [side, leg, arm] of [
    [1, 1, 3],
    [-1, 2, 4]
  ]) {
    const x = side * 0.092
    skin(
      [
        [ankle - 0.02, 0.05, 0.056, x],
        [0.2, 0.052, 0.058, x],
        [0.36, 0.06, 0.068, x, -0.012],
        [knee, 0.061, 0.066, x],
        [0.66, 0.074, 0.08, x],
        [hip, 0.078, 0.086, x]
      ],
      LEG,
      leg
    )
    // Shoe
    ball([x, 0.045, -0.02], [0.042, 0.05, 0.055], SHOE, leg)
    ball([x, 0.035, 0.07], [0.044, 0.036, 0.1], SHOE, leg)
    const reach = side * 0.215
    skin(
      [
        [wrist, 0.034, 0.036, reach],
        [1.02, 0.041, 0.044, reach],
        [elbow, 0.045, 0.047, reach],
        [1.28, 0.052, 0.056, reach],
        [shoulder - 0.02, 0.056, 0.064, side * 0.2],
        [shoulder + 0.035, 0.02, 0.03, side * 0.17]
      ],
      COAT,
      arm
    )
    ball([reach, wrist - 0.05, 0.008], [0.022, 0.058, 0.036], SKIN_PART, arm)
    ball([reach, wrist - 0.04, 0.045], [0.012, 0.03, 0.014], SKIN_PART, arm)
  }
  return mergeBufferGeometries(parts)
}

// Joint angles are positive when the limb moves to the front (+z). The saddle and the pedals fit the street bike.
const POSE = `
  const float HIP = ${JOINTS.hip}, KNEE = ${JOINTS.knee}, ANKLE = ${JOINTS.ankle.toFixed(2)};
  const float SHOULDER = ${JOINTS.shoulder}, ELBOW = ${JOINTS.elbow}, WRIST = ${JOINTS.wrist};

  void bendAt(inout vec3 p, inout vec3 n, float y, float z, float angle) {
    float c = cos(angle), s = sin(angle);
    vec2 q = p.yz - vec2(y, z);
    p.yz = vec2(y, z) + vec2(q.x * c + q.y * s, q.y * c - q.x * s);
    n.yz = vec2(n.y * c + n.z * s, n.z * c - n.y * s);
  }
  float bump(float phase, float middle, float width) {
    float d = mod(phase - middle + 3.14159, 6.28318) - 3.14159;
    return exp(-d * d / (width * width));
  }
  /** Hip, knee and foot angles of a step. The heel lands at phase 0, the leg swings from 3.8 to 6.3. */
  vec3 stepAngles(float phase) {
    float hip = 0.06 + 0.4 * cos(phase);
    float knee = 0.06 + 0.2 * bump(phase, 0.8, 0.55) + 1.02 * bump(phase, 4.55, 0.8);
    float foot = 0.25 * bump(phase, 6.1, 0.5) - 0.5 * bump(phase, 3.75, 0.6);
    return vec3(hip, knee, foot);
  }
  /** Lowest point of a leg below the hip. The body goes up and down so that this point is on the ground. */
  float reachOf(vec3 a) {
    float shin = a.x - a.y, sole = shin + a.z;
    float ankle = (HIP - KNEE) * cos(a.x) + (KNEE - ANKLE) * cos(shin);
    return ankle + max(ANKLE * cos(sole) - 0.15 * sin(sole), ANKLE * cos(sole) + 0.06 * sin(sole));
  }
  /** Angles of the two bones that bring the end of a limb to a point [y, z] below its first joint. */
  vec2 reachFor(vec2 goal, float upper, float lower, float side) {
    float d = min(length(goal), upper + lower - 0.002);
    float direction = atan(goal.y, -goal.x);
    float a = acos(clamp((upper * upper + d * d - lower * lower) / (2.0 * upper * d), -1.0, 1.0));
    float b = acos(clamp((upper * upper + lower * lower - d * d) / (2.0 * upper * lower), -1.0, 1.0));
    return vec2(direction + side * a, side * (3.14159 - b));
  }
  void pose(inout vec3 p, inout vec3 n) {
    bool isLeg = limb > 0.5 && limb < 2.5, isArm = limb > 2.5;
    float turn = (limb > 1.5 && limb < 2.5) || (limb > 2.5 && limb < 3.5) ? 3.14159 : 0.0;
    #ifdef RIDING
      const float LEAN = 0.24;
      const vec2 SEAT = vec2(0.1, -0.24);
      if (isLeg) {
        vec2 pedal = vec2(0.34, -0.02) + 0.15 * vec2(cos(aPhase + turn), sin(aPhase + turn));
        vec2 angles = reachFor(pedal + vec2(ANKLE, -0.02) - vec2(HIP, 0.0) - SEAT, HIP - KNEE, KNEE - ANKLE, 1.0);
        float foot = angles.y - angles.x - 0.12;
        bendAt(p, n, ANKLE, 0.0, foot * smoothstep(ANKLE + 0.05, ANKLE - 0.02, p.y));
        bendAt(p, n, KNEE, 0.0, -angles.y * smoothstep(KNEE + 0.07, KNEE - 0.07, p.y));
        bendAt(p, n, HIP, 0.0, angles.x);
      } else {
        if (isArm) {
          vec2 shoulder = vec2(HIP + (SHOULDER - HIP) * cos(LEAN), (SHOULDER - HIP) * sin(LEAN)) + SEAT;
          vec2 angles = reachFor(vec2(1.13, 0.27) - shoulder, SHOULDER - ELBOW, ELBOW - WRIST + 0.04, -1.0);
          bendAt(p, n, ELBOW, 0.0, -angles.y * smoothstep(ELBOW + 0.06, ELBOW - 0.06, p.y));
          bendAt(p, n, SHOULDER, 0.0, (angles.x + LEAN) * smoothstep(SHOULDER + 0.03, SHOULDER - 0.08, p.y));
        }
        // The head stays upright
        bendAt(p, n, 1.52, 0.0, LEAN * 0.8 * smoothstep(1.5, 1.56, p.y));
        bendAt(p, n, HIP, 0.0, -LEAN * smoothstep(HIP - 0.06, HIP + 0.12, p.y));
      }
      p.yz += SEAT;
    #else
      vec3 left = stepAngles(aPhase), right = stepAngles(aPhase + 3.14159);
      if (isLeg) {
        vec3 a = turn > 0.0 ? right : left;
        bendAt(p, n, ANKLE, 0.0, a.z * smoothstep(ANKLE + 0.05, ANKLE - 0.02, p.y));
        bendAt(p, n, KNEE, 0.0, -a.y * smoothstep(KNEE + 0.07, KNEE - 0.07, p.y));
        bendAt(p, n, HIP, 0.0, a.x);
      } else {
        if (isArm) {
          float swing = -cos(aPhase + 3.14159 - turn);
          bendAt(p, n, ELBOW, 0.0, (0.38 + 0.2 * swing) * smoothstep(ELBOW + 0.06, ELBOW - 0.06, p.y));
          bendAt(p, n, SHOULDER, 0.0, (0.04 + 0.36 * swing) * smoothstep(SHOULDER + 0.03, SHOULDER - 0.08, p.y));
        }
        // The shoulders turn against the hips
        float twist = 0.11 * cos(aPhase) * smoothstep(0.95, 1.4, p.y) * smoothstep(1.62, 1.5, p.y);
        p.xz += twist * vec2(p.z, -p.x);
        bendAt(p, n, HIP, 0.0, -0.045);
        // The hem of the coat follows the legs
        p.z *= 1.0 + 0.45 * abs(cos(aPhase)) * smoothstep(0.98, 0.8, p.y) * (isArm ? 0.0 : 1.0);
      }
      p.y += max(reachOf(left), reachOf(right)) - HIP;
    #endif
  }
`

function createPersonMaterials(isRiding) {
  const patch = hasColor => shader => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        ${isRiding ? '#define RIDING' : ''}
        attribute float part, limb, aPhase;
        attribute vec3 aCoat, aLeg, aSkin, aHair;
        varying vec3 vPart;
        ${POSE}`
      )
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        vec3 posed = position;
        pose(posed, objectNormal);`
      )
      .replace(
        '#include <begin_vertex>',
        `${
          hasColor
            ? 'vec3 transformed = posed;'
            : 'vec3 transformed = position; vec3 unused = vec3(0.0); pose(transformed, unused);'
        }
        vPart = part < 0.5 ? aCoat : part < 1.5 ? aLeg : part < 2.5 ? aSkin : part < 3.5 ? aHair : vec3(0.02);`
      )
    if (!hasColor) return
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPart;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb = vPart;')
  }
  const material = new MeshStandardMaterial({ roughness: 0.85 })
  material.onBeforeCompile = patch(true)
  material.customProgramCacheKey = () => `person-${isRiding}`
  const depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking })
  depth.onBeforeCompile = patch(false)
  depth.customProgramCacheKey = () => `person-depth-${isRiding}`
  return [material, depth]
}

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
      u: random.between(-end, end),
      v: v + random.between(-0.15, 0.15),
      home: v,
      /** Share of the turn at the end of the street that is done, or null. */
      turn: null,
      from: 0,
      direction,
      pace: random.between(...speeds),
      speed: 1,
      size: random.between(0.94, 1.06),
      phase: random.between(0, 6),
      aside: 0,
      // Place in the world, for the camera
      x: 1e6,
      z: 1e6,
      radius,
      colors: COLORS.map(random.pick)
    }
  })
}

const pavementOf = v =>
  PAVEMENTS.findIndex(([front, side]) => (v - front) * side > 0 && Math.abs(v - front) < 3)

const dummy = new Object3D()
const INSTANCED = ['aPhase', 'aCoat', 'aLeg', 'aSkin', 'aHair']
/** Distance in metres where people disappear in the haze. */
const SIGHT = 75

/** Cyclists of one lane keep a distance. Returns the share of the own speed that is possible. */
function gapSpeed(people, person, isRiding) {
  if (!isRiding) return 1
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

function Crowd({ people, isRiding, taken, children }) {
  const ways = useMemo(() => taken && PAVEMENTS.map(([front]) => walkWay(taken, front)), [taken])

  const mesh = useRef()
  const extra = useRef()
  const [geometry, [material, depth]] = useMemo(() => {
    const person = buildPerson()
    const color = new Color()
    ;['aCoat', 'aLeg', 'aSkin', 'aHair'].forEach((name, part) => {
      person.setAttribute(
        name,
        new InstancedBufferAttribute(new Float32Array(people.length * 3), 3)
      )
      for (const item of people) item[name] = color.set(item.colors[part]).toArray()
    })
    person.setAttribute('aPhase', new InstancedBufferAttribute(new Float32Array(people.length), 1))
    return [person, createPersonMaterials(isRiding)]
  }, [])
  useLayoutEffect(() => {
    obstacles[isRiding ? 'cyclists' : 'walkers'] = people
    extra.current = mesh.current.parent.children.find(
      child => child !== mesh.current && child.isInstancedMesh
    )
    // The pedals turn with the legs
    extra.current?.geometry.setAttribute('aPhase', geometry.attributes.aPhase)
  }, [])

  useFrame(({ camera }, delta) => {
    const step = shared.isStill ? 0 : Math.min(delta, 0.1)
    const { aPhase, ...tints } = Object.fromEntries(
      INSTANCED.map(name => [name, geometry.attributes[name]])
    )
    const [eyeU, eyeV] = unbend(camera.position.x, camera.position.z)
    // The haze hides people who are far away. They walk on, but nobody draws them.
    let i = 0
    people.forEach(person => {
      const isAtEnd = isRiding && person.turn === null && person.u * person.direction > CYCLE_END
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
      const { direction, v } = person
      const ahead = (rider.u - person.u) * direction
      const beside = rider.v - v
      // People step aside, cyclists wait behind the visitor
      const isClose = Math.abs(ahead) < 4 && Math.abs(beside) < 1.3
      const isBehind = isRiding && ahead > 0 && ahead < 6 && Math.abs(beside) < 1.1
      const limit = isWaiting
        ? 0
        : isBehind
        ? rider.speed / person.pace
        : gapSpeed(people, person, isRiding)
      person.speed += (Math.min(1, Math.max(0, limit)) - person.speed) * Math.min(1, 3 * step)
      const outside = isRiding ? Math.sign(-beside || 1) : -PAVEMENTS[pavementOf(v)][1]
      person.aside +=
        ((isClose ? outside * (isRiding ? 0.8 : 1) : 0) - person.aside) * Math.min(1, 4 * step)
      const move = person.pace * person.speed * step
      if (person.turn === null) person.u += move * direction
      else {
        person.turn += move / ((Math.PI / 2) * Math.abs(v - person.from))
        if (person.turn >= 1) person.turn = null
      }
      if (person.u * direction > VIEW_END) person.u = -VIEW_END * direction
      // One turn of the phase is two steps, or one turn of the pedals
      person.phase = (person.phase + move * (isRiding ? 1.25 : 4.2)) % (Math.PI * 2)
      let { u } = person
      let lane = v + person.aside
      let heading = (direction * Math.PI) / 2
      let raised = 0
      if (person.turn !== null) {
        // Half a circle from the old lane to the new one
        const angle = person.turn * Math.PI
        const radius = (v - person.from) / 2
        u -= direction * Math.abs(radius) * Math.sin(angle)
        lane = person.from + radius * (1 - Math.cos(angle)) + person.aside
        heading = Math.atan2(-direction * Math.cos(angle), Math.sign(radius) * Math.sin(angle))
      } else if (!isRiding) {
        // Around the stairs, the lamps and the objects at the wall
        const index = pavementOf(v)
        const [front, side, kerb] = PAVEMENTS[index]
        const way = at => Math.max(side * (v + person.aside - front), ways[index](at))
        lane = front + side * way(u)
        heading = Math.atan2(
          direction * 0.6,
          side * (way(u + direction * 0.3) - way(u - direction * 0.3))
        )
        raised = 0.08 * MathUtils.clamp((kerb - way(u)) / 0.2 + 0.5, 0, 1)
      }
      if (Math.abs(u - eyeU) > SIGHT || Math.abs(lane - eyeV) > SIGHT) return
      const [x, z] = bend(u, lane)
      Object.assign(person, { x, z })
      dummy.position.set(x, heightAt(u, lane) + raised, z)
      dummy.rotation.set(0, angleAt(u) + heading, 0)
      dummy.scale.setScalar(person.size)
      dummy.updateMatrix()
      mesh.current.setMatrixAt(i, dummy.matrix)
      extra.current?.setMatrixAt(i, dummy.matrix)
      aPhase.array[i] = person.phase
      for (const [name, tint] of Object.entries(tints)) tint.array.set(person[name], i * 3)
      i++
    })
    for (const name of INSTANCED) geometry.attributes[name].needsUpdate = true
    mesh.current.count = i
    if (extra.current) extra.current.count = i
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

/** `taken` are the parts of the walls with stairs and objects, from `placeObjects`. */
export function People({ taken }) {
  const walkers = useMemo(() => createCrowd(72, WALKERS, [1.05, 1.6], 91, 0.4, VIEW_END), [])
  const cyclists = useMemo(() => createCrowd(16, CYCLISTS, [3.6, 5.2], 53, 0.6, CYCLE_END), [])
  const bikeModel = useMemo(() => buildStreetBike(), [])
  const bikeMaterial = useMemo(createBikeMaterial, [])
  return (
    <>
      <Crowd people={walkers} taken={taken} />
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
