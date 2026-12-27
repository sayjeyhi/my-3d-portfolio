import { Quaternion, Vector3 } from 'three'
import { BIKE, PEDAL_RATIO, pedalPosition } from './Bicycle'

const HIPS = new Vector3(0, BIKE.saddle[1] + 0.1, BIKE.saddle[2] + 0.02)
const FORWARD = new Vector3(0, 0, 1)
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

/** Bends an arm or a leg so that its end is at `goal`. The joint moves in the direction `bend`. */
function reach([upper, lower, tip], weight) {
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
  aim(upper, lower, knee, weight)
  aim(lower, tip, goal, weight)
}

/** Puts the right hand at a point in the world, for example at a door handle. */
export function reachWithHand(root, nodes, point, weight) {
  root.updateWorldMatrix(true, true)
  goal.copy(point)
  bend.set(-0.5, -1, -0.2).transformDirection(root.matrixWorld)
  reach([nodes.RightArm, nodes.RightForeArm, nodes.RightHand], weight)
}

/**
 * Puts the avatar on the bike, on top of the animation of this frame.
 * `root` is the group of the avatar: it has the same place, turn and size as the bike.
 */
export function applyRidingPose(root, nodes, weight, ridden) {
  root.updateWorldMatrix(true, true)
  const { Hips, Spine } = nodes
  goal.copy(HIPS)
  root.localToWorld(goal)
  Hips.parent.worldToLocal(goal)
  Hips.position.lerp(goal, weight)
  Hips.updateWorldMatrix(false, true)

  // Lean the back a little to the handlebar
  Spine.getWorldPosition(start)
  root.localToWorld(goal.set(0, 2, BIKE.saddle[2] + 0.22))
  aim(Spine, nodes.Neck, goal, weight)

  const crank = ridden * PEDAL_RATIO
  for (const [name, side] of [
    ['Left', 1],
    ['Right', -1]
  ]) {
    const [x, y, z] = pedalPosition(side, crank)
    // The ankle is above and behind the pedal
    root.localToWorld(goal.set(x * 0.9, y + 0.11, z - 0.09))
    bend.copy(FORWARD).transformDirection(root.matrixWorld)
    reach([nodes[`${name}UpLeg`], nodes[`${name}Leg`], nodes[`${name}Foot`]], weight)
    root.localToWorld(goal.set(x * 1.05, y + 0.02, z + 0.06))
    aim(nodes[`${name}Foot`], nodes[`${name}ToeBase`], goal, weight)

    root.localToWorld(goal.set(side * BIKE.grip[0], BIKE.grip[1] + 0.04, BIKE.grip[2] - 0.12))
    bend
      .copy(ELBOWS)
      .setX(side * 0.6)
      .transformDirection(root.matrixWorld)
    reach([nodes[`${name}Arm`], nodes[`${name}ForeArm`], nodes[`${name}Hand`]], weight)
    root.localToWorld(goal.set(side * BIKE.grip[0], BIKE.grip[1] - 0.01, BIKE.grip[2] + 0.1))
    aim(nodes[`${name}Hand`], nodes[`${name}HandMiddle1`], goal, weight)
  }
}
