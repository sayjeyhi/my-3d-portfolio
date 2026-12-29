import { useMemo } from 'react'
import { AdditiveBlending, CircleGeometry, ShaderMaterial } from 'three'
import { bend, heightAt } from '../ride/map'
import { shared } from '../ride/journey'
import { Instances } from './Instances'

/** Height of the lantern above the foot of the lamp, in metres. */
const LANTERN = 3.5
/** Size of the glow around a lantern, and radius of its light on the street. */
const HALO = 2.2
const POOL = 2.6
const LIGHT = 'vec3(1.0, 0.62, 0.27)'

/** The lamps burn: their glass gives light. */
export function lightGlass(material) {
  material.emissive.set('#ffb055')
  material.emissiveIntensity = 5
}

const createLight = options =>
  new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    ...options
  })

/**
 * The glow around the lanterns and the light under them. They are pictures of light, because a real light
 * for each lamp would make every material of the city slow.
 */
export function LampLight({ places }) {
  const lanterns = useMemo(
    () =>
      new Float32Array(
        places.flatMap(([u, v, , , raised = 0]) => {
          const [x, z] = bend(u, v)
          return [x, heightAt(u, v) + raised + LANTERN, z]
        })
      ),
    [places]
  )
  const halo = useMemo(
    () =>
      createLight({
        uniforms: { uPixelsPerUnit: shared.uPixelsPerUnit },
        vertexShader: `
          uniform float uPixelsPerUnit;
          varying float vHaze;
          void main() {
            vec4 place = modelViewMatrix * vec4(position, 1.0);
            // In front of the lantern, or its frame would cut the glow
            place.z += 0.3;
            vHaze = exp(place.z * 0.012);
            gl_Position = projectionMatrix * place;
            gl_PointSize = ${HALO.toFixed(1)} * uPixelsPerUnit / max(-place.z, 0.5);
          }
        `,
        fragmentShader: `
          varying float vHaze;
          void main() {
            float near = max(0.0, 1.0 - 2.0 * length(gl_PointCoord - 0.5));
            gl_FragColor = vec4(${LIGHT} * (0.4 * near * near + 0.9 * pow(near, 6.0)) * vHaze, 1.0);
            #include <tonemapping_fragment>
            #include <encodings_fragment>
          }
        `
      }),
    []
  )
  const [pool, poolMaterial] = useMemo(
    () => [
      new CircleGeometry(POOL, 32).rotateX(-Math.PI / 2),
      createLight({
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        vertexShader: `
          varying vec2 vPlace;
          varying float vHaze;
          void main() {
            vPlace = position.xz / ${POOL.toFixed(1)};
            vec4 place = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
            vHaze = exp(place.z * 0.012);
            gl_Position = projectionMatrix * place;
          }
        `,
        fragmentShader: `
          varying vec2 vPlace;
          varying float vHaze;
          void main() {
            float near = max(0.0, 1.0 - length(vPlace));
            gl_FragColor = vec4(${LIGHT} * 0.3 * near * near * (3.0 - 2.0 * near) * vHaze, 1.0);
            #include <tonemapping_fragment>
            #include <encodings_fragment>
          }
        `
      })
    ],
    []
  )

  return (
    <>
      <points material={halo} frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[lanterns, 3]} />
        </bufferGeometry>
      </points>
      <Instances
        places={places}
        geometry={pool}
        material={poolMaterial}
        lift={0.03}
        castShadow={false}
        receiveShadow={false}
      />
    </>
  )
}
