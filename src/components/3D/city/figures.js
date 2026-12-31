import {
  BufferAttribute,
  BufferGeometry,
  DataTexture,
  FloatType,
  MathUtils,
  MeshDepthMaterial,
  MeshStandardMaterial,
  NearestFilter,
  Quaternion,
  RGBADepthPacking,
  RGBAFormat,
  Vector2,
  Vector3
} from 'three'
import { BIKE, FOOT_LEAN, groundFoot, pedalPosition } from '../Bicycle'

/** Microsoft Rocketbox avatars, made by scripts/bake-people.mjs. The letter is the set of clips. */
export const FIGURES = [
  ['male-03', 'm'],
  ['female-07', 'f'],
  ['male-12', 'm'],
  ['female-14', 'f'],
  ['male-07', 'm'],
  ['female-09', 'f'],
  ['male-04', 'm'],
  ['female-04', 'f'],
  ['male-20', 'm'],
  ['female-11', 'f'],
  ['male-05', 'm'],
  ['female-06', 'f']
]
const folder = '/models/people'
export const FIGURE_FILES = [
  ...FIGURES.map(([name]) => `${folder}/${name}.bin`),
  `${folder}/clips-m.bin`,
  `${folder}/clips-f.bin`
]
/** First the colours of all figures, then their folds. */
export const FIGURE_PICTURES = ['', '-normal'].flatMap(kind =>
  FIGURES.map(([name]) => `${folder}/${name}${kind}.webp`)
)

const ARRAYS = { Int16Array, Int8Array, Uint8Array, Uint16Array }

/** Reads a file of bake-people.mjs. */
export function unpack(buffer) {
  const length = new DataView(buffer).getUint32(0, true)
  const { arrays, ...description } = JSON.parse(
    new TextDecoder().decode(new Uint8Array(buffer, 4, length))
  )
  for (const [name, [type, offset, count]] of Object.entries(arrays))
    description[name] = new ARRAYS[type](buffer, 4 + length + offset, count)
  return description
}

const RIDE_FRAMES = 24
const X = new Vector3(1, 0, 0)
const tilt = angle => new Quaternion().setFromAxisAngle(X, angle)

/** Turns and places of the bones for one model. */
function createRig({ bones, parents, places, turns }) {
  const rest = places.map((place, i) => ({
    place: new Vector3(...place),
    turn: new Quaternion(...turns[i])
  }))
  const offsets = rest.map(({ place, turn }, i) =>
    parents[i] < 0
      ? place.clone()
      : place
          .clone()
          .sub(rest[parents[i]].place)
          .applyQuaternion(rest[parents[i]].turn.clone().invert())
  )
  return { bones, parents, rest, offsets, at: name => bones.indexOf(name) }
}

const pose = rig => rig.bones.map(() => ({ place: new Vector3(), turn: new Quaternion() }))

/** Places of all bones for the turns against their parents. */
function follow(rig, now, readTurn, hips) {
  rig.bones.forEach((_, i) => {
    const parent = now[rig.parents[i]]
    readTurn(i, now[i].turn)
    if (!parent) now[i].place.copy(hips)
    else {
      now[i].turn.premultiply(parent.turn)
      now[i].place.copy(rig.offsets[i]).applyQuaternion(parent.turn).add(parent.place)
    }
  })
}

/** Highest move down that keeps all feet on or above the ground. */
const sink = (rig, now) =>
  Math.min(
    ...['L_Foot', 'R_Foot', 'L_Toe0', 'R_Toe0'].map(name => {
      const i = rig.at(name)
      return now[i].place.y - rig.rest[i].place.y
    })
  )

/** Pose on a bike for one turn of the crank, or with the left foot on the street. All turns are against the pose of the model. */
function sit(rig, now, turn, isWaiting) {
  const { rest, at, parents, offsets } = rig
  const bends = new Map()
  const back = { Pelvis: 0.12, Spine: 0.2, Spine1: 0.26, Spine2: 0.3, Neck: 0.16, Head: 0.02 }
  for (const [name, angle] of Object.entries(back)) bends.set(at(name), tilt(angle))
  const put = i => {
    const parent = parents[i]
    if (parent < 0) now[i].place.set(BIKE.saddle[0], BIKE.saddle[1] + 0.1, BIKE.saddle[2] + 0.02)
    else now[i].place.copy(offsets[i]).applyQuaternion(now[parent].turn).add(now[parent].place)
    const bend = bends.get(i) ?? bends.get(parent) ?? new Quaternion()
    if (!bends.has(i)) bends.set(i, bend)
    now[i].turn.copy(rest[i].turn).premultiply(bend)
  }
  const aim = (name, next, goal) => {
    const [i, k] = [at(name), at(next)]
    const from = rest[k].place.clone().sub(rest[i].place).normalize()
    bends.set(
      i,
      new Quaternion().setFromUnitVectors(from, goal.clone().sub(now[i].place).normalize())
    )
    put(i)
  }
  /** Bends a limb so that its end is at `goal`. The middle joint points to `pole`. */
  const reach = (upper, lower, end, goal, pole) => {
    const [a, b, c] = [upper, lower, end].map(at)
    put(a)
    const start = now[a].place
    const [long, short] = [
      rest[a].place.distanceTo(rest[b].place),
      rest[b].place.distanceTo(rest[c].place)
    ]
    const way = goal.clone().sub(start)
    const distance = Math.min(way.length(), long + short - 0.004)
    way.normalize()
    const along = (long ** 2 + distance ** 2 - short ** 2) / (2 * distance)
    const out = Math.sqrt(Math.max(0, long ** 2 - along ** 2))
    const side = pole.clone().addScaledVector(way, -pole.dot(way)).normalize()
    const joint = start.clone().addScaledVector(way, along).addScaledVector(side, out)
    aim(upper, lower, joint)
    put(b)
    aim(lower, end, start.clone().addScaledVector(way, distance))
  }
  rig.bones.forEach((name, i) => {
    const side = name[0] === 'L' ? 1 : -1
    const part = name.slice(2)
    if (part === 'Thigh') {
      const [x, y, z] = pedalPosition(side, turn)
      const goal =
        isWaiting && side > 0
          ? new Vector3(...groundFoot(rest[at('L_Foot')].place.y, FOOT_LEAN))
          : new Vector3(x - side * 0.02, y + 0.115, z - 0.1)
      reach(name, `${name[0]}_Calf`, `${name[0]}_Foot`, goal, new Vector3(side * 0.12, 0.2, 1))
    } else if (part === 'UpperArm') {
      const goal = new Vector3(side * 0.3, BIKE.grip[0][1] + 0.045, BIKE.grip[0][2] - 0.1)
      reach(name, `${name[0]}_Forearm`, `${name[0]}_Hand`, goal, new Vector3(side * 0.7, -1, -0.3))
    } else if (part === 'Hand') {
      aim(name, `${name[0]}_Finger2`, now[i].place.clone().add(new Vector3(0, -0.02, 0.1)))
    } else if (/^Finger/.test(part)) {
      const curl = part === 'Finger2' ? 0.9 : part === 'Finger21' ? 2 : 0.5
      bends.set(i, tilt(curl).multiply(bends.get(at(`${name[0]}_Hand`))))
      put(i)
    } else if (part === 'Foot') {
      const angle = 0.12 + 0.16 * Math.sin(turn + (side > 0 ? 0 : Math.PI))
      bends.set(i, tilt(isWaiting && side > 0 ? 0 : angle))
      put(i)
    } else if (part !== 'Calf' && part !== 'Forearm') put(i)
  })
}

/** Texture with one row for each pose. A bone has three texels, the rows of its matrix. */
function bakePoses(rig, clips) {
  const { range, frames, clips: list } = clips
  const size = 4 + rig.bones.length * 4
  const total = frames.length / size
  const width = rig.bones.length * 3
  const calls = { ...list.stroll, start: total + RIDE_FRAMES }
  const wait = { start: calls.start + calls.frames, frames: RIDE_FRAMES }
  const height = wait.start + wait.frames
  const data = new Float32Array(width * height * 4)
  const now = pose(rig)
  const [turn, move] = [new Quaternion(), new Vector3()]
  const backTurns = rig.rest.map(({ turn }) => turn.clone().invert())
  const write = (row, down) =>
    now.forEach(({ place, turn: world }, i) => {
      turn.copy(world).multiply(backTurns[i])
      move.copy(rig.rest[i].place).applyQuaternion(turn).negate().add(place)
      const { x, y, z, w } = turn
      data.set(
        [
          ...[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), move.x],
          ...[2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), move.y - down],
          ...[2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y), move.z]
        ],
        (row * width + i * 3) * 4
      )
    })
  const hips = new Vector3()
  const readClip = ({ start, frames: count }, each) => {
    for (let k = 0; k < count; k++) {
      const row = (start + k) * size
      hips.fromArray(frames, row).multiplyScalar(range / 32767)
      follow(
        rig,
        now,
        (i, target) => {
          target.fromArray(frames, row + 4 + i * 4).normalize()
        },
        hips
      )
      each(start + k)
    }
  }
  for (const clip of Object.values(list)) {
    let down = Infinity
    readClip(clip, () => (down = Math.min(down, sink(rig, now))))
    readClip(clip, row => write(row, down))
  }
  // Somebody who walks with a phone at the ear: the legs of the walk, the arm and the head of the call
  const isCall = rig.bones.map(name => /^R_(Clav|Upper|Fore|Hand|Fing)|Head|Neck/.test(name))
  let down = Infinity
  for (const step of ['measure', 'write'])
    for (let k = 0; k < calls.frames; k++) {
      const [walk, call] = [list.stroll.start + k, list.phone.start + k].map(row => row * size)
      hips.fromArray(frames, walk).multiplyScalar(range / 32767)
      follow(
        rig,
        now,
        (i, target) => target.fromArray(frames, (isCall[i] ? call : walk) + 4 + i * 4).normalize(),
        hips
      )
      if (step === 'write') write(calls.start + k, down)
      else down = Math.min(down, sink(rig, now))
    }
  for (let k = 0; k < RIDE_FRAMES; k++) {
    const turn = (k / RIDE_FRAMES) * Math.PI * 2
    sit(rig, now, turn, false)
    write(total + k, 0)
    sit(rig, now, turn, true)
    write(wait.start + k, 0)
  }
  const texture = new DataTexture(data, width, height, RGBAFormat, FloatType)
  texture.minFilter = texture.magFilter = NearestFilter
  texture.needsUpdate = true
  // A person with longer legs makes longer steps
  const legs = rig.rest[rig.at('L_Thigh')].place.y / 0.92
  const all = Object.fromEntries(
    Object.entries({ ...list, calls }).map(([name, clip]) => [
      name,
      { ...clip, stride: clip.stride * legs }
    ])
  )
  return { texture, clips: { ...all, ride: { start: total, frames: RIDE_FRAMES }, wait } }
}

/** `aPose` is [row, next row, share of the next row, share of the pose before], `aBefore` is a row of that pose. `aMouth` is [how far it is open, how round it is]. */
const SKIN = `
  attribute vec3 aBones, aShares;
  attribute vec4 aPose;
  attribute vec3 aBefore;
  attribute float aLook;
  attribute vec2 aMouth;
  uniform sampler2D uPoses;
  uniform vec3 uHead, uJaw, uHinge, uLips;
  varying float vCloth;
  mat3x4 boneAt(float bone, vec3 rows) {
    ivec2 at = ivec2(int(bone) * 3, int(rows.x)), next = ivec2(at.x, int(rows.y));
    return mat3x4(
      mix(texelFetch(uPoses, at, 0), texelFetch(uPoses, next, 0), rows.z),
      mix(texelFetch(uPoses, at + ivec2(1, 0), 0), texelFetch(uPoses, next + ivec2(1, 0), 0), rows.z),
      mix(texelFetch(uPoses, at + ivec2(2, 0), 0), texelFetch(uPoses, next + ivec2(2, 0), 0), rows.z)
    );
  }
  mat3x4 bodyAt(vec3 rows) {
    mat3x4 body = boneAt(aBones.x, rows) * aShares.x;
    if (aShares.y > 0.0) body += boneAt(aBones.y, rows) * aShares.y;
    if (aShares.z > 0.0) body += boneAt(aBones.z, rows) * aShares.z;
    return body;
  }
  /** The head turns to the visitor. */
  vec3 turnHead(vec3 p, vec3 middle) {
    float share = dot(vec3(equal(ivec3(aBones), ivec3(5))) + vec3(equal(ivec3(aBones), ivec3(6))), aShares);
    float c = cos(aLook * share), s = sin(aLook * share);
    vec2 q = p.xz - middle.xz;
    return vec3(middle.x + q.x * c + q.y * s, p.y, middle.z + q.y * c - q.x * s);
  }
  /** Opens the mouth of the model before the bones move it. Bone 6 is the jaw. */
  void speak(inout vec3 p) {
    vec3 q = p - uLips;
    float round = aMouth.y * exp(-dot(q, q) / 0.0007);
    p.x *= 1.0 - 0.3 * round;
    p.z += 0.005 * round;
    float angle = 0.27 * aMouth.x * dot(vec3(equal(ivec3(aBones), ivec3(6))), aShares);
    q = p - uJaw;
    p = uJaw + q * cos(angle) + cross(uHinge, q) * sin(angle) + uHinge * dot(uHinge, q) * (1.0 - cos(angle));
  }
  void poseBody(inout vec3 p, inout vec3 n) {
    if (aMouth.x + aMouth.y > 0.01) speak(p);
    mat3x4 body = bodyAt(aPose.xyz), head = boneAt(5.0, aPose.xyz);
    if (aPose.w > 0.001) {
      body = body * (1.0 - aPose.w) + bodyAt(aBefore) * aPose.w;
      head = head * (1.0 - aPose.w) + boneAt(5.0, aBefore) * aPose.w;
    }
    p = vec4(p, 1.0) * body;
    n = vec4(n, 0.0) * body;
    if (abs(aLook) > 0.01) {
      p = turnHead(p, vec4(uHead, 1.0) * head);
      n = turnHead(n, vec3(0.0));
    }
  }`

/** Teeth and tongue are in the dark: the part of the head behind the lips. */
const INSIDE = `vTint = aTint;
  vec3 lip = uLips - position;
  vInside = smoothstep(0.004, 0.014, lip.z - 0.5 * abs(lip.x)) * step(abs(lip.x), 0.032) * step(abs(lip.y), 0.035);`

function createMaterials(map, folds, poses, { head, jaw, hinge, lips }) {
  const patch = isColor => shader => {
    shader.uniforms.uPoses = { value: poses }
    shader.uniforms.uHead = { value: head }
    shader.uniforms.uJaw = { value: jaw }
    shader.uniforms.uHinge = { value: hinge }
    shader.uniforms.uLips = { value: lips }
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>${
          isColor ? '\nattribute vec3 aTint; varying vec3 vTint; varying float vInside;' : ''
        }\n${SKIN}`
      )
      .replace(
        '#include <begin_vertex>',
        `vec3 transformed = position; ${isColor ? '' : 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);'}
         ${isColor ? INSIDE : 'poseBody(transformed, objectNormal);'}
         ${isColor ? 'transformed = posed;' : ''}`
      )
    if (!isColor) return
    shader.vertexShader = shader.vertexShader.replace(
      '#include <beginnormal_vertex>',
      'vec3 objectNormal = normal, posed = position; poseBody(posed, objectNormal);'
    )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vTint;\nvarying float vInside;\nfloat clothPart = 0.0;'
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = mix(0.6, 0.92, clothPart);`
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        {
          // Small fibres at the edge of cloth, and light that goes through the skin, make the outline brighter
          float edge = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
          reflectedLight.indirectDiffuse *= 1.0 + edge * mix(0.7, 1.6, clothPart);
          reflectedLight.directDiffuse += (1.0 - clothPart) * vec3(0.05, 0.012, 0.006) * (0.4 + edge) * uSkyLight.rgb;
        }`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        {
          // Only the clothes get another colour. Skin is red to yellow, and the head has its own part of the picture.
          vec3 c = diffuseColor.rgb;
          float skin = smoothstep(1.25, 1.6, c.r / max(c.g, 0.004)) * smoothstep(1.02, 1.2, c.g / max(c.b, 0.004)) * smoothstep(0.06, 0.16, c.r);
          float cloth = (1.0 - step(0.6667, vUv.x)) * (1.0 - skin);
          // Blood under the skin: some places are redder, others are paler
          float blood = sin(vUv.x * 71.0 + 3.0 * sin(vUv.y * 43.0)) * sin(vUv.y * 59.0 + 2.0 * sin(vUv.x * 37.0));
          c *= mix(vec3(1.0), vec3(1.0 + 0.05 * blood, 1.0 - 0.07 * blood, 1.0 - 0.08 * blood), skin);
          clothPart = cloth;
          // The weave of the cloth. Further away it would only flicker.
          vec2 thread = sin(vUv * vec2(1536.0, 1024.0) * 1.9);
          float near = smoothstep(7.0, 2.5, vViewPosition.z);
          diffuseColor.rgb = c * mix(vec3(1.0), vTint * (1.0 + 0.16 * near * thread.x * thread.y), cloth);
          diffuseColor.rgb *= 1.0 - 0.85 * vInside;
        }`
      )
  }
  const material = new MeshStandardMaterial({
    map,
    normalMap: folds,
    normalScale: new Vector2(1.9, 1.9),
    alphaTest: 0.45,
    roughness: 0.82,
    envMapIntensity: 1.5
  })
  material.onBeforeCompile = patch(true)
  material.customProgramCacheKey = () => 'figure'
  const depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking, map, alphaTest: 0.45 })
  depth.onBeforeCompile = patch(false)
  depth.customProgramCacheKey = () => 'figure-depth'
  return [material, depth]
}

/** Geometry for one level of detail: 0 is for people who are close. */
function createGeometry(model, level) {
  const geometry = new BufferGeometry()
  const scaled = Float32Array.from(model.position, value => (value * model.range) / 32767)
  for (const [name, array, size, normalized] of [
    ['position', scaled, 4, false],
    ['normal', model.normal, 4, true],
    ['uv', model.uv, 2, true],
    ['aBones', model.skinIndex, 4, false],
    ['aShares', model.skinWeight, 4, true]
  ])
    geometry.setAttribute(name, new BufferAttribute(array, size, normalized))
  geometry.setIndex(new BufferAttribute(model[`index${level}`], 1))
  return geometry
}

/** The middle of the mouth: the highest place at the front of the chin that moves with the jaw. */
function findLips({ position, range, skinIndex, skinWeight }, jaw) {
  const chin = []
  for (let i = 0; i < position.length; i += 4)
    for (let k = 0; k < 3; k++)
      if (skinIndex[i + k] === jaw && skinWeight[i + k] > 100 && Math.abs(position[i]) < 200)
        chin.push([position[i + 1], position[i + 2]].map(value => (value * range) / 32767))
  const front = Math.max(...chin.map(([, z]) => z))
  return new Vector3(0, Math.max(...chin.map(([y, z]) => (z > front - 0.02 ? y : 0))), front)
}

/**
 * The mouth of the model has no back, so an open mouth would show the street behind the head.
 * This adds a surface behind the teeth, from the head (bone 5) to the jaw (bone 6).
 */
function closeThroat(model, lips) {
  const { range, position, uv } = model
  const count = position.length / 4
  const size = 32767 / range
  const corners = [
    [-0.022, -0.026, -0.016],
    [0.022, -0.026, -0.016],
    [0.024, 0.012, -0.036],
    [-0.024, 0.012, -0.036]
  ]
  const add = (name, values) => {
    const array = new model[name].constructor(model[name].length + values.length)
    array.set(model[name])
    array.set(values, model[name].length)
    model[name] = array
  }
  // Any place of the picture is good, because INSIDE makes it dark
  const [s, t] = uv
  add(
    'position',
    corners.flatMap(([x, y, z]) => [x * size, (lips.y + y) * size, (lips.z + z) * size, 0])
  )
  add(
    'normal',
    corners.flatMap(() => [0, 0, 127, 0])
  )
  add(
    'uv',
    corners.flatMap(() => [s, t])
  )
  add(
    'skinIndex',
    corners.flatMap(([, y]) => [y < 0 ? 6 : 5, 0, 0, 0])
  )
  add(
    'skinWeight',
    corners.flatMap(() => [255, 0, 0, 0])
  )
  for (let level = 0; level < LEVELS; level++)
    add(
      `index${level}`,
      [0, 1, 2, 0, 2, 3].map(i => count + i)
    )
}

export const LEVELS = 3

/** Everything that is needed to draw one of the people many times. */
export function createFigure(buffer, clips, map, folds) {
  const model = unpack(buffer)
  const rig = createRig(model)
  const { texture, clips: list } = bakePoses(rig, clips)
  const jaw = rig.rest[rig.at('MJaw')]
  const lips = findLips(model, rig.at('MJaw'))
  closeThroat(model, lips)
  const [material, depth] = createMaterials(map, folds, texture, {
    head: rig.rest[rig.at('Head')].place,
    jaw: jaw.place,
    hinge: new Vector3(0, 0, 1).applyQuaternion(jaw.turn),
    lips
  })
  return {
    levels: Array.from({ length: LEVELS }, (_, level) => createGeometry(model, level)),
    material,
    depth,
    clips: list
  }
}

/** Row of a clip for a share of its loop, as [row, next row, share of the next row]. */
export function rowsAt({ start, frames }, part, target, offset) {
  const at = MathUtils.euclideanModulo(part, 1) * frames
  const frame = Math.min(frames - 1, Math.floor(at))
  target[offset] = start + frame
  target[offset + 1] = start + ((frame + 1) % frames)
  target[offset + 2] = at - frame
}
