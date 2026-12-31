import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { BufferAttribute, BufferGeometry, Points, ShaderMaterial } from 'three'
import { heightAt } from '../ride/map'
import { journey, shared } from '../ride/journey'

/** Flies around each street lamp, and metres from the bike up to which they are drawn. */
const PER_LAMP = 12
const SIGHT = 70
/** Height of the lantern above the foot of the lamp, the same as in `Props.jsx`. */
const LANTERN = 3.5

const createFlies = lamps => {
  const centers = new Float32Array(lamps.length * PER_LAMP * 3)
  const seeds = new Float32Array(lamps.length * PER_LAMP * 4)
  let n = 0
  lamps.forEach(([x, z, , , raised = 0], lamp) => {
    const y = heightAt(x, z) + raised + LANTERN
    for (let k = 0; k < PER_LAMP; k++, n++) {
      centers.set([x, y, z], n * 3)
      // Pseudo random numbers that stay the same for the same lamp
      for (let s = 0; s < 4; s++)
        seeds[n * 4 + s] =
          (Math.sin((lamp * 12.9898 + k * 78.233 + s * 37.719) * 43758.5453) * 0.5 + 0.5) % 1
    }
  })
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(centers, 3))
  geometry.setAttribute('aSeed', new BufferAttribute(seeds, 4))
  return geometry
}

const createMaterial = () =>
  new ShaderMaterial({
    ...{ transparent: true, depthWrite: false },
    uniforms: {
      uNight: shared.uNight,
      uPixelsPerUnit: shared.uPixelsPerUnit,
      uFlies: { value: 0 },
      uFocus: { value: [0, 0] }
    },
    vertexShader: `
      attribute vec4 aSeed;
      uniform float uNight, uPixelsPerUnit, uFlies;
      uniform vec2 uFocus;
      varying float vShown, vDark;
      void main() {
        float t = uFlies;
        // Each fly flies a loose ball around the lantern with quick turns, never far from the light
        vec3 f = 1.5 + aSeed.xyz * 3.5;
        vec3 p = vec3(
          sin(t * f.x + aSeed.w * 40.0) + 0.5 * sin(t * f.x * 2.3 + aSeed.y * 20.0),
          sin(t * f.y + aSeed.x * 40.0) * 0.6 + 0.4 * sin(t * f.y * 2.9 + aSeed.z * 20.0),
          sin(t * f.z + aSeed.y * 40.0) + 0.5 * sin(t * f.z * 2.1 + aSeed.w * 20.0)
        );
        float radius = 0.3 + aSeed.w * 0.75;
        vec3 place = position + p * radius * 0.7;
        place.y += 0.1;
        vec4 view = viewMatrix * vec4(place, 1.0);
        float away = length(place.xz - uFocus);
        float near = 1.0 - smoothstep(${(SIGHT * 0.7).toFixed(1)}, ${SIGHT.toFixed(1)}, away);
        // In front of the bright glow a fly is a dark dot. Outside of it, the lamp lights the fly.
        float aside = length(view.xy - (viewMatrix * vec4(position, 1.0)).xy);
        vDark = 1.0 - smoothstep(0.45, 0.95, aside);
        // The wings make the dot flicker
        float flicker = 0.8 + 0.2 * sin(t * (30.0 + aSeed.x * 25.0) + aSeed.z * 50.0);
        vShown = near * flicker * smoothstep(0.35, 0.8, uNight);
        gl_Position = projectionMatrix * view;
        gl_PointSize = clamp(0.018 * uPixelsPerUnit / max(-view.z, 0.1), 0.8, 3.5);
      }`,
    fragmentShader: `
      varying float vShown, vDark;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        if (vShown < 0.01 || d > 1.0) discard;
        float soft = 1.0 - smoothstep(0.55, 1.0, d);
        vec3 color = mix(vec3(0.62, 0.48, 0.3), vec3(0.03, 0.02, 0.015), vDark);
        gl_FragColor = vec4(color, soft * vShown * mix(0.6, 0.95, vDark));
        #include <tonemapping_fragment>
        #include <encodings_fragment>
      }`
  })

/** Tiny flies that circle the lantern of each street lamp at night: dark in front of its glow, lit around it. */
export function Mosquitoes({ places }) {
  const geometry = useMemo(() => createFlies(places.lamps), [places])
  const material = useMemo(createMaterial, [])
  const points = useMemo(() => {
    const result = new Points(geometry, material)
    result.frustumCulled = false
    result.renderOrder = 6
    return result
  }, [geometry, material])
  useEffect(() => () => geometry.dispose(), [geometry])
  useEffect(() => () => material.dispose(), [material])
  useFrame((_, delta) => {
    const { uniforms } = material
    // Nothing moves for visitors who prefer reduced motion
    if (!shared.isStill) uniforms.uFlies.value += Math.min(delta, 0.1)
    uniforms.uFocus.value = [journey.focus.x, journey.focus.z]
    points.visible = shared.uNight.value > 0.35
  })
  return <primitive object={points} />
}
