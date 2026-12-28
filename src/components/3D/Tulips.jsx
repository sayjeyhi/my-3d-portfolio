import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useAtomValue } from 'jotai'
import { AdditiveBlending, DoubleSide, MeshStandardMaterial } from 'three'
import { gameAtom } from '@/atoms/game'
import { journey, shared } from './ride/journey'
import { TULIPS } from './ride/game'
import { bend, heightAt } from './ride/map'
import { paintTulip, useTulipModel } from './tulipModel'

const COLORS = ['#e8432e', '#f2a51f', '#d94f86', '#8f4fb8']

/** Tulips on the streets. The bike collects them. */
export function Tulips() {
  const { tulips } = useAtomValue(gameAtom)
  const nodes = useTulipModel()
  const geometries = useMemo(() => COLORS.map(color => paintTulip(nodes, 'near', color)), [nodes])
  const material = useMemo(
    () => new MeshStandardMaterial({ vertexColors: true, roughness: 0.5, side: DoubleSide }),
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
