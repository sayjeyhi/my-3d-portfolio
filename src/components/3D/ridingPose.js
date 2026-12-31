import { Matrix4, Quaternion, Vector3 } from 'three'
import { BIKE, groundFoot, pedalPosition, steerAngle, turnWithBar } from './Bicycle'

const HIPS = new Vector3(0, BIKE.saddle[1] + 0.1, BIKE.saddle[2] + 0.02)
const FORWARD = new Vector3(0, 0, 1)
/** Heights of the ankle and the toes when the shoe is flat on the street. */
const [ANKLE, TOES] = [0.126, 0.042]
const ELBOWS = new Vector3(0, -1, -0.4)

const [start, middle, end, goal, bend, knee, from, to] = Array.from(
  { length: 8 },
  () => new Vector3()
)
const [turn, world, parent, animated] = Array.from({ length: 4 }, () => new Quaternion())

/** Turns a bone so that its child points at `target`. */
function aim(bone, child, target, weight) {
  bone.getWorldPosition(from)
  child.getWorldPosition(to)
  turn.setFromUnitVectors(
    to.sub(from).normalize(),
    goalDirection.copy(target).sub(from).normalize()
  )
  bone.getWorldQuaternion(world).premultiply(turn)
  bone.parent.getWorldQuaternion(parent).invert()
  animated.copy(bone.quaternion)
  bone.quaternion.copy(animated).slerp(parent.multiply(world), weight)
  bone.updateWorldMatrix(false, true)
}
const goalDirection = new Vector3()

/** Finds the place of the knee or the elbow, for a limb with its end at `goal`. The joint moves in the direction `bend`. */
function findJoint([upper, lower, tip]) {
  upper.getWorldPosition(start)
  lower.getWorldPosition(middle)
  tip.getWorldPosition(end)
  const upperLength = start.distanceTo(middle)
  const lowerLength = middle.distanceTo(end)
  const distance = Math.min(start.distanceTo(goal), (upperLength + lowerLength) * 0.999)
  const along = (upperLength ** 2 - lowerLength ** 2 + distance ** 2) / (2 * distance)
  const height = Math.sqrt(Math.max(upperLength ** 2 - along ** 2, 0))
  const axis = goal.clone().sub(start).normalize()
  bend.addScaledVector(axis, -bend.dot(axis)).normalize()
  knee.copy(start).addScaledVector(axis, along).addScaledVector(bend, height)
}

/** Bends an arm or a leg so that its end is at `goal`. */
function reach(limb, weight) {
  const [upper, lower, tip] = limb
  findJoint(limb)
  aim(upper, lower, knee, weight)
  aim(lower, tip, goal, weight)
}

const basis = new Matrix4()
const third = new Vector3()
const onStreet = new Vector3()

/** The turn that has two axes at right angles as its x and y axis. */
const turnOf = (quaternion, first, second) =>
  quaternion.setFromRotationMatrix(
    basis.makeBasis(first, second, third.crossVectors(first, second))
  )

/** Makes `axis` a unit vector at a right angle to `direction`. */
const straighten = (axis, direction) =>
  axis.addScaledVector(direction, -axis.dot(direction)).normalize()

/** Turns a bone so that its two own axes point along two directions of the world. */
function orient(bone, [ownFirst, ownSecond], first, second, weight) {
  turnOf(world, first, second).multiply(turnOf(turn, ownFirst, ownSecond).invert())
  bone.parent.getWorldQuaternion(parent).invert()
  bone.quaternion.slerp(parent.multiply(world), weight)
  bone.updateWorldMatrix(false, true)
}

const FINGERS = ['Index', 'Middle', 'Ring', 'Pinky']
/** Directions of the three parts of a finger around the grip: 0 is forward, PI / 2 is down. */
const CURL = [0.75, 2.2, 3.5]
const [inner, outer, along, ahead, down, bone1, bone2, hinge, roll] = Array.from(
  { length: 9 },
  () => new Vector3()
)
/** The idle clip twists the chest. On the bike both shoulders must be equally far from the handlebar. */
const TORSO = ['Spine', 'Spine1', 'Spine2', 'LeftShoulder', 'RightShoulder']
// The rig has z as its up axis and looks along -y
const RIG_FORWARD = new Vector3(0, -1, 0)

/**
 * Keeps what the riding pose needs from the pose of the file, where the arms are straight to the side:
 * the turn of the torso and the fingers, and for each part of the arm its direction and its hinge.
 * Call it before the first animation.
 */
export function rememberRest(nodes) {
  if (nodes.Hips.userData.isRemembered) return
  nodes.Hips.userData.isRemembered = true
  for (const [name, bone] of Object.entries(nodes)) {
    if (TORSO.includes(name) || /Hand(Thumb|Index|Middle|Ring|Pinky)\d/.test(name)) {
      bone.userData.rest = bone.quaternion.clone()
    }
  }
  const { Hips, Spine, LeftUpLeg, RightUpLeg } = nodes
  const up = Spine.position.clone().normalize()
  const left = LeftUpLeg.position.clone().sub(RightUpLeg.position)
  Hips.userData.axes = [up, straighten(left, up)]
  for (const name of ['Left', 'Right']) {
    for (const [part, child] of [
      ['Arm', 'ForeArm'],
      ['ForeArm', 'Hand'],
      ['Hand', 'HandMiddle1']
    ]) {
      const bone = nodes[name + part]
      const inRig = new Quaternion()
      for (let node = bone; node !== nodes.Hips.parent; node = node.parent) {
        inRig.premultiply(node.quaternion)
      }
      const direction = nodes[name + child].position.clone().normalize()
      // An elbow bends to the front. The first finger is on the side of the thumb.
      const front =
        part === 'Hand'
          ? nodes[`${name}HandIndex1`].position.clone().sub(nodes[`${name}HandPinky1`].position)
          : RIG_FORWARD.clone().applyQuaternion(inRig.invert())
      straighten(front, direction)
      bone.userData.axes = [direction, direction.clone().cross(front)]
    }
    // Each part of a finger bends to the palm. The second axis of a left hand looks out of the palm
    const inside = nodes[`${name}Hand`].userData.axes[1].clone()
    if (name === 'Right') inside.negate()
    for (const finger of FINGERS) {
      const inHand = new Quaternion()
      for (const part of [1, 2, 3]) {
        const bone = nodes[`${name}Hand${finger}${part}`]
        inHand.multiply(bone.quaternion)
        const direction = nodes[`${name}Hand${finger}${part + 1}`].position.clone().normalize()
        bone.userData.inside = inside.clone().applyQuaternion(inHand.clone().invert())
        bone.userData.bend = direction.cross(bone.userData.inside).normalize()
      }
    }
  }
}

/** Puts a hand on its grip and closes the fingers around it. */
function holdGrip(root, nodes, name, side, angle, weight) {
  const hand = nodes[`${name}Hand`]
  const [from, to] = BIKE.grip.map(([x, y, z], i) =>
    root.localToWorld(turnWithBar((i ? outer : inner).set(side * x, y, z), angle))
  )
  along.subVectors(from, to).normalize()
  down.set(0, -1, 0).transformDirection(root.matrixWorld)
  // Across the grip, away from the rider, and a little down from the wrist to the knuckles
  ahead.crossVectors(along, down).multiplyScalar(side).normalize()
  ahead.addScaledVector(down, 0.12).normalize()
  down.addScaledVector(ahead, -down.dot(ahead)).normalize()

  goal.addVectors(from, to).multiplyScalar(0.5)
  goal.addScaledVector(ahead, -0.088).addScaledVector(down, -0.034)
  bend
    .copy(ELBOWS)
    .setX(side * 0.55)
    .transformDirection(root.matrixWorld)
  const [upper, lower] = [nodes[`${name}Arm`], nodes[`${name}ForeArm`]]
  findJoint([upper, lower, hand])
  bone1.subVectors(knee, start).normalize()
  bone2.subVectors(goal, knee).normalize()
  hinge.crossVectors(bone1, bone2).normalize()
  straighten(along, ahead)
  roll.crossVectors(ahead, along)
  orient(upper, upper.userData.axes, bone1, hinge, weight)
  // The forearm takes half of the turn between the elbow and the hand, so the skin does not twist at one place
  hinge.add(straighten(goalDirection.copy(roll), bone2))
  orient(lower, lower.userData.axes, bone2, straighten(hinge, bone2), weight)
  orient(hand, hand.userData.axes, ahead, roll, weight)

  const point = (finger, part, forwards, downwards, inwards) => {
    const bone = nodes[`${name}Hand${finger}${part}`]
    const tip = nodes[`${name}Hand${finger}${part + 1}`]
    animated.copy(bone.quaternion)
    bone.quaternion.copy(bone.userData.rest)
    bone.updateWorldMatrix(false, true)
    bone.getWorldPosition(goal)
    goal
      .addScaledVector(ahead, forwards)
      .addScaledVector(down, downwards)
      .addScaledVector(along, inwards)
    const before = animated.clone()
    aim(bone, tip, goal, 1)
    bone.quaternion.copy(before.slerp(bone.quaternion, weight))
    bone.updateWorldMatrix(false, true)
  }
  for (const finger of FINGERS) {
    CURL.forEach((curl, i) => point(finger, i + 1, Math.cos(curl), Math.sin(curl), 0))
  }
  // The thumb goes around the other side of the grip
  point('Thumb', 1, 0.5, 0.45, 0.75)
  point('Thumb', 2, 0.75, 0.6, 0.3)
  point('Thumb', 3, 0.7, 0.75, -0.1)
}

/** Puts the right hand at a point in the world, for example at a door handle. */
export function reachWithHand(root, nodes, point, weight) {
  root.updateWorldMatrix(true, true)
  goal.copy(point)
  bend.set(-0.5, -1, -0.2).transformDirection(root.matrixWorld)
  reach([nodes.RightArm, nodes.RightForeArm, nodes.RightHand], weight)
}

/** Turns of the three parts of a finger in a loose fist, from the first finger to the little one, in radians. */
const BENDS = [
  [0.65, 0.95, 0.5],
  [0.85, 1.05, 0.6],
  [1, 1.1, 0.65],
  [1.1, 1.1, 0.65]
]
/** The model has its fingers wide apart. These turns to the middle finger close them, in radians. */
const CLOSE = [-0.1, 0, 0.09, 0.17]
const [wrist, palm, back] = Array.from({ length: 3 }, () => new Vector3())
const closing = new Quaternion()

/**
 * Moves the arms from the animation of this frame to the poses of `createGestures`. The elbow stays near the body, and
 * the forearm takes a part of the turn of the hand, as the two bones in it do.
 */
export function moveArms(root, nodes, { weight, ...poses }) {
  root.updateWorldMatrix(true, true)
  for (const [name, side] of [
    ['Left', 1],
    ['Right', -1]
  ]) {
    const pose = poses[name.toLowerCase()]
    const [upper, lower, hand] = ['Arm', 'ForeArm', 'Hand'].map(part => nodes[name + part])
    const toWorld = (vector, [x, y, z]) =>
      vector.set(side * x, y, z).transformDirection(root.matrixWorld)
    root.localToWorld(goal.set(side * pose.hand[0], pose.hand[1], pose.hand[2]))
    toWorld(bend, [0.45, -1, -0.35])
    findJoint([upper, lower, hand])
    bone1.subVectors(knee, start).normalize()
    bone2.subVectors(goal, knee).normalize()
    hinge.crossVectors(bone1, bone2).normalize()
    // A wrist does not bend far, so the fingers partly follow the forearm
    toWorld(wrist, pose.fingers).lerp(bone2, 0.4).normalize()
    straighten(toWorld(palm, pose.palm), wrist)
    back.copy(palm).multiplyScalar(side)
    orient(upper, upper.userData.axes, bone1, hinge, weight)
    hinge.add(straighten(goalDirection.copy(back), bone2))
    orient(lower, lower.userData.axes, bone2, straighten(hinge, bone2), weight)
    orient(hand, hand.userData.axes, wrist, back, weight)
    FINGERS.forEach((finger, i) =>
      BENDS[i].forEach((angle, part) => {
        const bone = nodes[`${name}Hand${finger}${part + 1}`]
        turn.setFromAxisAngle(bone.userData.bend, angle * pose.curl)
        if (part === 0)
          turn.premultiply(closing.setFromAxisAngle(bone.userData.inside, side * CLOSE[i]))
        bone.quaternion.slerp(turn.premultiply(bone.userData.rest), weight)
      })
    )
  }
}

const [upwards, bearing] = [new Vector3(), new Quaternion()]
/** Share of a turn of the head that each bone does. */
const NECK = { Neck: 0.4, Head: 0.6 }

/** Turns the head to the side, on top of the animation of this frame. A positive `angle` is to the left. */
export function turnHead(root, nodes, angle) {
  root.updateWorldMatrix(true, true)
  for (const [name, share] of Object.entries(NECK)) {
    const bone = nodes[name]
    const memory = (bone.userData.gaze ??= { own: new Quaternion(), turned: new Quaternion() })
    // An animation that stands still does not write the bone again. The turns would add up
    if (!bone.quaternion.equals(memory.turned)) memory.own.copy(bone.quaternion)
    bone.parent.getWorldQuaternion(parent).invert()
    upwards.set(0, 1, 0).applyQuaternion(parent)
    bone.quaternion.copy(memory.own).premultiply(bearing.setFromAxisAngle(upwards, angle * share))
    memory.turned.copy(bone.quaternion)
    bone.updateWorldMatrix(false, true)
  }
}

/**
 * Puts the avatar on the bike, on top of the animation of this frame.
 * `root` is the group of the avatar: it has the same place, turn and size as the bike.
 */
export function applyRidingPose(root, nodes, weight, bike) {
  root.updateWorldMatrix(true, true)
  const { Hips, Spine } = nodes
  goal.copy(HIPS)
  root.localToWorld(goal)
  Hips.parent.worldToLocal(goal)
  Hips.position.lerp(goal, weight)
  bone1.set(0, 1, 0).transformDirection(root.matrixWorld)
  bone2.set(1, 0, 0).transformDirection(root.matrixWorld)
  orient(Hips, Hips.userData.axes, bone1, bone2, weight)
  for (const name of TORSO) nodes[name].quaternion.slerp(nodes[name].userData.rest, weight)
  Hips.updateWorldMatrix(false, true)

  // Lean the back a little to the handlebar. Without hands the rider sits up
  const grip = 1 - bike.hands * bike.hands * (3 - 2 * bike.hands)
  Spine.getWorldPosition(start)
  root.localToWorld(goal.set(0, 2, BIKE.saddle[2] + 0.02 + 0.2 * grip))
  aim(Spine, nodes.Neck, goal, weight)

  const crank = bike.crank
  const steering = steerAngle(bike)
  for (const [name, side] of [
    ['Left', 1],
    ['Right', -1]
  ]) {
    const [x, y, z] = pedalPosition(side, crank)
    // The ankle is above and behind the pedal
    const foot = side > 0 ? bike.foot * bike.foot * (3 - 2 * bike.foot) : 0
    const ground = groundFoot(ANKLE, root.rotation.z * -1)
    root.localToWorld(goal.set(x * 0.9, y + 0.11, z - 0.09).lerp(onStreet.set(...ground), foot))
    bend.copy(FORWARD).transformDirection(root.matrixWorld)
    reach([nodes[`${name}UpLeg`], nodes[`${name}Leg`], nodes[`${name}Foot`]], weight)
    onStreet.add(third.set(0.02, TOES - ANKLE, 0.12))
    root.localToWorld(goal.set(x * 1.05, y + 0.02, z + 0.06).lerp(onStreet, foot))
    aim(nodes[`${name}Foot`], nodes[`${name}ToeBase`], goal, weight)

    // The arms of the idle clip hang down beside the rider
    if (grip > 0) holdGrip(root, nodes, name, side, steering, weight * grip)
  }
}
