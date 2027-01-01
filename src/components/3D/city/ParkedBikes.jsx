import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { Matrix4, MeshStandardMaterial, Object3D } from 'three'
import { buildStreetBike } from '../Bicycle'
import { falling } from '../ride/crash'
import { heightAt } from '../ride/map'
import { moveParked } from '../ride/parking'
import { Instances } from './Instances'

const BIKE_COLORS = ['#ffffff', '#c98a7a', '#9db6c9', '#b8c9a0', '#e0c98a', '#8f8f93']
/** Bikes that can fall at the same time. */
const MOST = 16
/** How fast a bike tips over, in radians for each second and second. */
const TIP = 9
/** A bike that hits the street comes up again with this share of its speed. */
const BOUNCE = 0.25

const dummy = new Object3D()
const rollOf = place => place[5] ?? 0

/** The parked bikes. A bike that a car hits falls over, and stays on the street. `places` are [x, z, turn, size, raised, roll]. */
export function ParkedBikes({ places }) {
  const [geometry, material] = useMemo(
    () => [
      buildStreetBike(),
      // The lamps of parked bikes are off, but their glass is light
      new MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.3 })
    ],
    []
  )
  const moving = useMemo(
    () =>
      Array.from({ length: MOST }, () => ({
        matrix: new Matrix4(),
        tint: '#ffffff',
        isNear: false
      })),
    []
  )
  useFrame((_, delta) => {
    const step = Math.min(delta, 0.1)
    // A bike that lies is in the list again since the last frame
    for (let i = falling.length - 1; i >= 0; i--) if (falling[i].isDone) falling.splice(i, 1)
    moving.forEach((copy, i) => {
      const bike = falling[i]
      copy.isNear = Boolean(bike)
      if (!bike) return
      const { slot, place, goal } = bike
      if (!bike.hasLeft) {
        bike.hasLeft = true
        moveParked('bikes', slot, null)
      }
      bike.speed += TIP * step
      bike.roll += bike.speed * step
      if (bike.roll > Math.abs(goal)) {
        bike.roll = Math.abs(goal)
        bike.speed *= -BOUNCE
        if (Math.abs(bike.speed) < 0.5) {
          bike.isDone = true
          moveParked('bikes', slot, [...place.slice(0, 4), place[4] ?? 0, goal])
        }
      }
      const [x, z, turn, size, raised = 0] = place
      const [dx, dz] = [Math.sin(turn) / 2, Math.cos(turn) / 2]
      const [front, back] = [heightAt(x + dx, z + dz), heightAt(x - dx, z - dz)]
      dummy.position.set(x, (front + back) / 2 + raised, z)
      dummy.rotation.set(-Math.atan(front - back), turn, bike.roll * Math.sign(goal), 'YXZ')
      dummy.scale.setScalar(size)
      dummy.updateMatrix()
      copy.matrix.copy(dummy.matrix)
      copy.tint = BIKE_COLORS[slot % BIKE_COLORS.length]
    })
  })
  return (
    <Instances {...{ places, geometry, material, moving, rollOf }} isOnSlope tints={BIKE_COLORS} />
  )
}
