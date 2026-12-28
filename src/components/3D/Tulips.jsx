import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useAtomValue } from 'jotai'
import { AdditiveBlending, MeshStandardMaterial } from 'three'
import { gameAtom } from '@/atoms/game'
import { createMesher } from './city/mesher'
import { journey, shared } from './ride/journey'
import { TULIPS } from './ride/game'
import { bend, heightAt } from './ride/map'

const COLORS = ['#e8432e', '#f2a51f', '#d94f86', '#8f4fb8']

/** One large tulip: a stem, two leaves and a flower. */
function buildTulip(color) {
  const mesher = createMesher()
  const { pipe } = mesher.world
  const line = (points, radius, paint, sides) => pipe('tulip', points, radius, paint, sides)
  line(
    [
      [0, 0, 0],
      [0.015, 0.3, 0],
      [0, 0.6, 0]
    ],
    0.018,
    '#4f8a3a',
    8
  )
  for (const side of [-1, 1]) {
    line(
      [
        [0, 0.05, 0],
        [side * 0.09, 0.25, 0],
        [side * 0.17, 0.44, 0.02]
      ],
      [0.02, 0.045, 0.002],
      '#5c9c43',
      8
    )
  }
  line(
    [
      [0, 0.58, 0],
      [0, 0.63, 0],
      [0, 0.72, 0],
      [0, 0.82, 0],
      [0, 0.86, 0]
    ],
    [0.02, 0.085, 0.112, 0.085, 0.05],
    color,
    12
  )
  return mesher.build().tulip
}

/** Tulips on the streets. The bike collects them. */
export function Tulips() {
  const { tulips } = useAtomValue(gameAtom)
  const geometries = useMemo(() => COLORS.map(buildTulip), [])
  const material = useMemo(
    () => new MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }),
    []
  )
  return TULIPS.map((place, i) => (
    <Tulip
      key={i}
      place={place}
      geometry={geometries[i % COLORS.length]}
      material={material}
      isCollected={tulips.includes(i)}
    />
  ))
}

function Tulip({ place: [u, v], geometry, material, isCollected }) {
  const group = useRef()
  const flower = useRef()
  const left = useRef(isCollected ? 0 : 1)
  const position = useMemo(() => {
    const [x, z] = bend(u, v)
    return [x, heightAt(u, v), z]
  }, [u, v])

  useFrame((_, delta) => {
    // A collected tulip jumps up and gets small
    left.current = isCollected ? Math.max(0, left.current - delta * 2.2) : 1
    group.current.visible = left.current > 0 && journey.phase !== 'dive'
    if (!group.current.visible) return
    const time = shared.uTime.value
    flower.current.rotation.y = time * 1.3 + u + (1 - left.current) * 9
    flower.current.position.y = 0.32 + 0.08 * Math.sin(time * 2.1 + u) + (1 - left.current) * 1.4
    group.current.scale.setScalar(Math.min(1, left.current * 1.6))
  })

  return (
    <group ref={group} position={position}>
      <mesh ref={flower} geometry={geometry} material={material} scale={1.25} castShadow />
      <mesh rotation-x={-Math.PI / 2} position-y={0.03}>
        <ringGeometry args={[0.42, 0.56, 40]} />
        <meshBasicMaterial
          color="#ffd98a"
          transparent
          opacity={0.75}
          depthWrite={false}
          blending={AdditiveBlending}
        />
      </mesh>
    </group>
  )
}
