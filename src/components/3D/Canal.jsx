import { useMemo } from 'react'
import { Color } from 'three'
import { shared } from './timeline'

/** Stepped canal water with moving cartoon ripples. */
export function CanalWaterMaterial() {
  const uniforms = useMemo(
    () => ({
      uTime: shared.uTime,
      uDeep: { value: new Color('#3f9fbd') },
      uShallow: { value: new Color('#7fd0d8') }
    }),
    []
  )
  return (
    <shaderMaterial
      uniforms={uniforms}
      vertexShader={`
        varying vec2 vWater;
        void main() {
          vWater = position.xz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `}
      fragmentShader={`
        varying vec2 vWater;
        uniform float uTime;
        uniform vec3 uDeep, uShallow;
        void main() {
          vec2 p = vWater;
          float wave = 0.5 + 0.5 * sin(p.x * 1.6 + sin(p.y * 1.1 + uTime * 0.3) * 1.5 + uTime * 0.4);
          vec3 color = mix(uDeep, uShallow, floor(wave * 4.0) / 4.0);
          // Short white glints that drift with the water
          float row = floor(p.x * 5.0);
          float glint = sin(p.y * 3.0 + row * 2.4 + uTime * 0.5) * sin(p.y * 1.3 - row * 1.7);
          float thin = smoothstep(0.32, 0.22, abs(fract(p.x * 5.0) - 0.5 + 0.12 * sin(p.y * 6.0 + uTime)));
          color = mix(color, vec3(1.0), step(0.72, glint) * thin * 0.7);
          gl_FragColor = vec4(color, 1.0);
          #include <encodings_fragment>
        }
      `}
    />
  )
}
