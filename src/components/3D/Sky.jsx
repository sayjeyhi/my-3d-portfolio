import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useEnvironment, useTexture } from '@react-three/drei'
import { BackSide, FogExp2, Object3D, sRGBEncoding, Vector3 } from 'three'
import { createMaterial } from './material'
import { journey, shared } from './ride/journey'

/** Direction to the sun. The photo of the sky is turned so that its sun is at the same place. */
export const SUN = new Vector3(-0.37, 0.743, 0.557).normalize()
const HAZE = '#aeb9c6'
// Half of the size of the area with shadows, in metres
const AREA = 42

/** Photographed sky with its light, the sun, and the haze. */
export function Sky({ quality }) {
  const { scene } = useThree()
  const sun = useRef()
  const dome = useRef()
  const veil = useRef()
  const photo = useTexture('/textures/sky.jpg')
  const light = useEnvironment({ files: '/textures/sky_1k.hdr' })
  const uniforms = useMemo(() => {
    photo.encoding = sRGBEncoding
    photo.needsUpdate = true
    return { uPhoto: { value: photo }, uAltitude: { value: 0 }, uTime: shared.uTime }
  }, [photo])

  const cloud = useMemo(() => ({ uAmount: { value: 0 } }), [])

  useLayoutEffect(() => {
    scene.fog = new FogExp2(HAZE, 0.005)
    scene.environment = light
    return () => {
      scene.fog = null
      scene.environment = null
    }
  }, [scene, light])

  const [forward, center] = useMemo(() => [new Vector3(), new Vector3()], [])
  useFrame(({ camera }) => {
    uniforms.uAltitude.value = journey.altitude
    dome.current.position.copy(camera.position)
    dome.current.scale.setScalar(camera.far * 0.9)
    // Haze lies on the ground. A camera above it looks through less of it.
    scene.fog.density = 0.0052 / (1 + Math.max(0, camera.position.y - 6) / 14)
    // White clouds hide the change from the globe to the city
    cloud.uAmount.value = journey.cloud
    veil.current.visible = journey.cloud > 0.001

    // The shadows go with the camera. Steps of one texel keep their edges still.
    camera.getWorldDirection(forward)
    const texel = (2 * AREA) / sun.current.shadow.mapSize.x
    center
      .copy(camera.position)
      .addScaledVector(forward, AREA * 0.62)
      .setY(0)
    if (camera.position.y > 60) center.set(0, 0, 0)
    center.x = Math.round(center.x / texel) * texel
    center.z = Math.round(center.z / texel) * texel
    sun.current.target.position.copy(center)
    sun.current.position.copy(center).addScaledVector(SUN, 90)
    sun.current.target.updateMatrixWorld()
  })

  return (
    <>
      <mesh ref={dome} renderOrder={-1000} frustumCulled={false}>
        <sphereGeometry args={[1, 48, 32]} />
        <shaderMaterial
          side={BackSide}
          depthTest={false}
          depthWrite={false}
          uniforms={uniforms}
          vertexShader={`
            varying vec3 vRay;
            void main() {
              vRay = position;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
          `}
          fragmentShader={`
            varying vec3 vRay;
            uniform sampler2D uPhoto;
            uniform float uAltitude, uTime;
            float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5); }
            void main() {
              vec3 ray = normalize(vRay);
              // The photo is only good above the horizon
              float height = max(ray.y, 0.004);
              vec2 uv = vec2(atan(ray.z, ray.x) * 0.1591549 + 0.5, asin(height) * 0.3183099 + 0.5);
              vec3 color = texture2D(uPhoto, uv, -8.0).rgb * 1.45;
              color = mix(vec3(0.422, 0.485, 0.565), color, smoothstep(-0.01, 0.16, ray.y));
              vec3 cell = floor(ray * 210.0);
              float star = step(0.9965, hash(cell)) * smoothstep(0.5, 0.1, length(fract(ray * 210.0) - 0.5));
              vec3 space = vec3(0.006, 0.012, 0.035) + star * (0.5 + 0.5 * hash(cell + 3.0));
              gl_FragColor = vec4(mix(color, space, smoothstep(0.0, 0.5, uAltitude)), 1.0);
              #include <encodings_fragment>
            }
          `}
        />
      </mesh>
      <mesh ref={veil} renderOrder={1000} frustumCulled={false}>
        <planeGeometry args={[2, 2]} />
        <shaderMaterial
          transparent
          depthTest={false}
          depthWrite={false}
          uniforms={cloud}
          vertexShader="void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }"
          fragmentShader="uniform float uAmount; void main() { gl_FragColor = vec4(0.93, 0.95, 0.97, uAmount); }"
        />
      </mesh>
      <directionalLight
        key={quality}
        ref={sun}
        castShadow={quality > 0}
        color="#fff1d8"
        intensity={3.1}
        shadow-mapSize={quality > 1 ? [3072, 3072] : [1536, 1536]}
        shadow-bias={-0.0003}
        shadow-normalBias={0.04}
      >
        <orthographicCamera attach="shadow-camera" args={[-AREA, AREA, AREA, -AREA, 1, 190]} />
      </directionalLight>
    </>
  )
}
useTexture.preload('/textures/sky.jpg')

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

/** Round clouds above the globe. `places` are [x, y, z, size]. */
export function Clouds({ places }) {
  const mesh = useRef()
  const material = useMemo(() => createMaterial({ color: '#ffffff', fog: false, roughness: 1 }), [])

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
