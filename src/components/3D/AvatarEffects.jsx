import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { MathUtils } from 'three'
import { journey, PARK_PAGE } from './timeline'
import { ParticleField } from './ParticleField'

const STEP_DUST = `
  float life = fract(t * 1.6 + seed.x);
  p = vec3(-0.08 - life * 0.55, 0.02 + 0.13 * seed.y * life, (seed.z - 0.5) * 0.22);
  size *= 0.4 + life * 0.8;
  alpha = (1.0 - life) * 0.6;
`

/** Small clouds of dust behind the feet of the avatar. */
export function AvatarEffects() {
  const group = useRef()
  const stepAmount = useMemo(() => ({ value: 0 }), [])

  useFrame(() => {
    group.current.position.fromArray(journey.position)
    const isWalking = journey.page > PARK_PAGE + 0.1
    stepAmount.value = isWalking ? MathUtils.clamp(Math.abs(journey.speed) - 0.2, 0, 1) : 0
  })

  return (
    <group ref={group}>
      <ParticleField
        count={16}
        size={0.07}
        shape="dot"
        additive={false}
        motion={STEP_DUST}
        colors={['#fffaf0', '#e9dcc6']}
        amount={stepAmount}
      />
    </group>
  )
}
