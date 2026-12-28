import { useMemo } from 'react'
import { AdditiveBlending, Color, NormalBlending } from 'three'
import { shared } from './ride/journey'

const SHAPES = {
  glow: `float d = length(gl_PointCoord - 0.5) * 2.0;
         float mask = smoothstep(1.0, 0.0, d);
         mask = mask * mask + smoothstep(0.35, 0.2, d) * 0.6;`,
  dot: `float mask = smoothstep(0.5, 0.42, length(gl_PointCoord - 0.5));`
}

/**
 * Points whose whole movement runs in the vertex shader. JavaScript only updates uniforms.
 *
 * `motion` is GLSL that sets `p` (local position) and may change `size` (local units) and `alpha`.
 * It can read `seed` (four random numbers from 0 to 1), `t` (seconds) and `uAmount`.
 * `amount` is a uniform object ({ value }) that fades the whole field.
 */
export function ParticleField({
  count,
  motion,
  size = 0.05,
  colors = ['#ffffff', '#ffffff'],
  shape = 'glow',
  additive = true,
  amount
}) {
  const seeds = useMemo(() => Float32Array.from({ length: count * 4 }, Math.random), [count])
  const positions = useMemo(() => new Float32Array(count * 3), [count])
  const uniforms = useMemo(
    () => ({
      uTime: shared.uTime,
      uPixelsPerUnit: shared.uPixelsPerUnit,
      uAmount: amount ?? { value: 1 },
      uSize: { value: size },
      uColorA: { value: new Color(colors[0]) },
      uColorB: { value: new Color(colors[1]) }
    }),
    // Everything here is constant for each field. Callers change the uniform values, not the props.
    []
  )

  return (
    <points frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-seed" args={[seeds, 4]} />
      </bufferGeometry>
      <shaderMaterial
        transparent
        depthWrite={false}
        toneMapped={false}
        blending={additive ? AdditiveBlending : NormalBlending}
        uniforms={uniforms}
        vertexShader={`
          attribute vec4 seed;
          uniform float uTime, uAmount, uSize, uPixelsPerUnit;
          uniform vec3 uColorA, uColorB;
          varying vec3 vColor;
          varying float vAlpha;
          void main() {
            float t = uTime;
            float size = uSize * (0.5 + seed.w);
            float alpha = 1.0;
            vec3 p = vec3(0.0);
            ${motion}
            vec4 view = modelViewMatrix * vec4(p, 1.0);
            float scale = length(modelMatrix[1].xyz);
            gl_Position = projectionMatrix * view;
            gl_PointSize = size * scale * uPixelsPerUnit / max(-view.z, 0.1);
            vColor = mix(uColorA, uColorB, fract(seed.w * 7.31));
            vAlpha = alpha * uAmount;
            if (vAlpha < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          }
        `}
        fragmentShader={`
          varying vec3 vColor;
          varying float vAlpha;
          void main() {
            ${SHAPES[shape]}
            gl_FragColor = vec4(vColor, clamp(mask, 0.0, 1.0) * vAlpha);
            if (gl_FragColor.a < 0.004) discard;
            #include <encodings_fragment>
          }
        `}
      />
    </points>
  )
}
