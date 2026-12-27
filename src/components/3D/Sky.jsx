import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Color, Fog, MathUtils, Object3D, Vector3 } from 'three'
import { ASSENDELFT_MATRIX, FLIGHT, isInAssendelft, journey, sample, shared } from './timeline'
import { createToonMaterial } from './toon'

const isSmallScreen = window.innerWidth < 1024

// Position of the sun, relative to Assendelft
const HOME_SUN = [9.5, 12, 7]
const HOME = new Vector3().setFromMatrixPosition(ASSENDELFT_MATRIX)

/** Spring daylight: backdrop, sun and clouds. */
export function Sky() {
  const { scene } = useThree()
  const sun = useRef()
  const sunOffset = useMemo(() => [], [])
  const uniforms = useMemo(
    () => ({
      uTop: { value: new Color('#58b4e5') },
      uBottom: { value: new Color('#e6f6f6') },
      uSpaceTop: { value: new Color('#2b3f9e') },
      uSpaceBottom: { value: new Color('#5f9fe6') },
      uAltitude: { value: 0 },
      uAspect: { value: 1 },
      uTime: shared.uTime,
      // The gradient follows the tilt of the camera
      uTilt: { value: 0 }
    }),
    []
  )
  const fogColors = useMemo(() => [new Color('#cfeaf3'), new Color('#8cc4ee')], [])

  useLayoutEffect(() => {
    scene.fog = new Fog('#cfeaf3', 24, 95)
    return () => {
      scene.fog = null
    }
  }, [scene])

  useFrame(({ camera, size }) => {
    const { altitude, distance, page } = journey
    uniforms.uAltitude.value = altitude
    uniforms.uAspect.value = size.width / size.height
    // The haze moves away with the camera
    scene.fog.near = 24 + distance * 1.3
    scene.fog.far = 95 + distance * 3
    scene.fog.color.lerpColors(fogColors[0], fogColors[1], altitude)

    uniforms.uTilt.value = -camera.matrixWorld.elements[9]
    // Only a small area has shadows: the town in Assendelft, the avatar in Amsterdam
    const isHome = isInAssendelft(page)
    const area = isHome ? 13 : 7
    const { camera: view } = sun.current.shadow
    if (view.right !== area) {
      Object.assign(view, { left: -area, right: area, top: area, bottom: -area })
      view.updateProjectionMatrix()
    }
    const target = sun.current.target.position
    isHome ? target.copy(HOME) : target.fromArray(journey.position)
    // The light turns while the camera is high
    const turn = MathUtils.smoothstep(page, FLIGHT.top - 0.4, FLIGHT.top + 0.6)
    sample('sun', page, sunOffset)
    sunOffset.forEach((value, i) => {
      sunOffset[i] = MathUtils.lerp(HOME_SUN[i], value, turn)
    })
    sun.current.position.fromArray(sunOffset).add(target)
    sun.current.target.updateMatrixWorld()
  })

  return (
    <>
      <mesh renderOrder={-1000} frustumCulled={false}>
        <planeGeometry args={[2, 2]} />
        <shaderMaterial
          depthTest={false}
          depthWrite={false}
          toneMapped={false}
          uniforms={uniforms}
          vertexShader={`
            varying vec2 vUv;
            void main() {
              vUv = uv;
              gl_Position = vec4(position.xy, 1.0, 1.0);
            }
          `}
          fragmentShader={`
            varying vec2 vUv;
            uniform vec3 uTop, uBottom;
            uniform vec3 uSpaceTop, uSpaceBottom;
            uniform float uTilt, uAltitude, uAspect, uTime;
            // Small stars with four points on a loose grid
            float stars(vec2 p) {
              vec2 cell = floor(p);
              vec2 random = fract(sin(vec2(dot(cell, vec2(127.1, 311.7)), dot(cell, vec2(269.5, 183.3)))) * 43758.5);
              vec2 d = abs(fract(p) - 0.2 - 0.6 * random);
              float size = 0.05 + 0.09 * random.x * random.y;
              float shape = 1.0 - smoothstep(size * 0.55, size * 0.75, sqrt(d.x) * sqrt(d.y) * 2.2 + max(d.x, d.y) * 0.5);
              return shape * step(0.45, random.y) * (0.6 + 0.4 * sin(uTime * 1.5 + random.x * 40.0));
            }
            void main() {
              float height = clamp(vUv.y * 0.75 + 0.25 + uTilt * 0.6, 0.0, 1.0);
              vec3 color = mix(uBottom, uTop, smoothstep(0.0, 0.95, height));
              vec3 space = mix(uSpaceBottom, uSpaceTop, smoothstep(0.7, 1.05, vUv.y));
              space += 0.8 * stars(vec2(vUv.x * uAspect, vUv.y) * 11.0);
              color = mix(color, space, uAltitude);
              color += (fract(sin(dot(gl_FragCoord.xy, vec2(12.98, 78.23))) * 43758.5) - 0.5) / 255.0;
              gl_FragColor = vec4(color, 1.0);
              #include <encodings_fragment>
            }
          `}
        />
      </mesh>

      <hemisphereLight args={['#e3f2ff', '#cdbfae', 0.62]} />
      <directionalLight
        ref={sun}
        castShadow
        color="#fff0d2"
        intensity={0.5}
        shadow-mapSize={isSmallScreen ? [1024, 1024] : [2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      >
        <orthographicCamera attach="shadow-camera" args={[-7, 7, 7, -7, 0.5, 40]} />
      </directionalLight>

      <Clouds places={CLOUDS} />
    </>
  )
}

// Cloud centres [x, y, z, size] above Amsterdam
const CLOUDS = [
  [-13, 33, -9, 1.5],
  [1, 31, -8, 1.2],
  [-12, 27, -4, 1.1],
  [-3, 24.5, -7, 1.4],
  [-17, 20, -3, 1.3],
  [-1.5, 18, -4, 1],
  [-21, 14.5, 6, 1.4],
  [-3, 13, -8, 1.2],
  [-15, 10, -9, 1.6],
  [-24, 11, 6, 1.6],
  [-30, 9.5, -5, 2],
  [-32, 12, 14, 2.2]
]
// Balls of one cloud: [x, y, z, radius]
const PUFFS = [
  [0, 0, 0, 1],
  [1.05, -0.18, 0.1, 0.72],
  [-1.1, -0.2, 0, 0.78],
  [0.45, 0.42, -0.2, 0.66],
  [-0.5, 0.36, 0.15, 0.6],
  [1.8, -0.34, 0, 0.42],
  [-1.85, -0.36, 0.1, 0.45]
]

export function Clouds({ places }) {
  const mesh = useRef()
  const material = useMemo(() => createToonMaterial({ color: '#ffffff', fog: false }), [])

  useLayoutEffect(() => {
    const dummy = new Object3D()
    places.forEach(([x, y, z, size], cloud) => {
      PUFFS.forEach(([px, py, pz, radius], puff) => {
        const side = cloud % 2 ? -1 : 1
        dummy.position.set(x + px * size * side, y + py * size, z + pz * size)
        dummy.scale.set(radius * size, radius * size * 0.72, radius * size)
        dummy.updateMatrix()
        mesh.current.setMatrixAt(cloud * PUFFS.length + puff, dummy.matrix)
      })
    })
    mesh.current.instanceMatrix.needsUpdate = true
  }, [places])

  useFrame(() => {
    mesh.current.position.x = Math.sin(shared.uTime.value * 0.08) * 0.8
  })

  return (
    <instancedMesh
      ref={mesh}
      args={[undefined, undefined, places.length * PUFFS.length]}
      material={material}
      frustumCulled={false}
    >
      <sphereGeometry args={[1, 20, 14]} />
    </instancedMesh>
  )
}
