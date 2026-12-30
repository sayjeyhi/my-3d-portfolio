import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useLoader, useThree } from '@react-three/fiber'
import { useTexture } from '@react-three/drei/core/useTexture'
import {
  BackSide,
  Color,
  EquirectangularReflectionMapping,
  FloatType,
  FogExp2,
  MathUtils,
  Object3D,
  ShaderChunk,
  sRGBEncoding,
  Vector3
} from 'three'
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js'
import { createMaterial } from './material'
import { journey, shared } from './ride/journey'

/** Direction to the sun. The photo of the sky is turned so that its sun is at the same place. */
export const SUN = new Vector3(-0.37, 0.743, 0.557).normalize()
const HAZE = new Color('#8297b0')
// Far houses keep a part of their own colour. In full haze they are white shapes before a blue sky.
ShaderChunk.fog_fragment = ShaderChunk.fog_fragment.replace(
  'gl_FragColor.rgb = mix(',
  'fogFactor = min(fogFactor, 0.5);\n\tgl_FragColor.rgb = mix('
)
/** Part of the light that the haze takes, for each metre. The houses at the end of a street keep their colour. */
const DENSITY = 0.0042
/** The haze, and the full sky, in a shower. */
const RAIN_HAZE = new Color('#99a2ac')
const SUNLIGHT = 2.35
// Half of the size of the area with shadows, in metres
const AREA = 42

const LIGHT = '/textures/sky.hdr'
const EXPOSURE = 1.12
// Inside of the office, as in Home.jsx. The sky light does not know about walls, so it is dimmed in here.
const ROOM = { left: -2.5, right: 2.5, back: -4.34, front: -0.3, top: 3.05 }
const INDOOR = { sky: 0.5, exposure: 1.02 }

/** 0 outside, 1 in the room. It rises over the last metre and a half before the room. */
function roomAmount({ x, y, z }) {
  const gap = Math.hypot(
    Math.max(ROOM.left - x, 0, x - ROOM.right),
    Math.max(y - ROOM.top, 0),
    Math.max(ROOM.back - z, 0, z - ROOM.front)
  )
  return 1 - MathUtils.smoothstep(gap, 0, 1.5)
}

/** Sets the strength of the sky light on every material that uses it. */
function dimSky(scene, amount) {
  scene.traverse(({ material }) => {
    for (const item of [material].flat()) {
      if (!item || item.envMapIntensity === undefined) continue
      item.userData.skyLight ??= item.envMapIntensity
      item.envMapIntensity = item.userData.skyLight * MathUtils.lerp(1, INDOOR.sky, amount)
    }
  })
}
const setUpLight = loader => loader.setDataType(FloatType)
/** Share of the colour of the sky that the light keeps. Streets get much light back from the walls, so shade is not blue. */
const SKY_HUE = 0.45

function soften(light) {
  if (light.mapping === EquirectangularReflectionMapping) return
  light.mapping = EquirectangularReflectionMapping
  const { data } = light.image
  for (let i = 0; i < data.length; i += 4) {
    const grey = data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11
    for (let k = 0; k < 3; k++) data[i + k] = grey + (data[i + k] - grey) * SKY_HUE
  }
  light.needsUpdate = true
}

/** Photographed sky with its light, the sun, and the haze. */
export function Sky({ quality }) {
  const { scene } = useThree()
  const sun = useRef()
  const dome = useRef()
  const indoor = useRef({ amount: 0, applied: 0 })
  const photo = useTexture('/textures/sky.webp')
  const light = useLoader(RGBELoader, LIGHT, setUpLight)
  useMemo(() => soften(light), [light])
  const uniforms = useMemo(() => {
    photo.encoding = sRGBEncoding
    photo.needsUpdate = true
    return {
      uPhoto: { value: photo },
      uAltitude: { value: 0 },
      uTime: shared.uTime,
      uRain: shared.uRain
    }
  }, [photo])

  useLayoutEffect(() => {
    scene.fog = new FogExp2(HAZE, DENSITY)
    scene.environment = light
    return () => {
      scene.fog = null
      scene.environment = null
    }
  }, [scene, light])

  const [forward, center] = useMemo(() => [new Vector3(), new Vector3()], [])
  useFrame(({ camera, gl }, delta) => {
    // The room darkens and brightens the eye over about a second, so the change is not sudden
    const room = indoor.current
    room.amount = MathUtils.damp(room.amount, roomAmount(camera.position), 3, delta)
    if (
      Math.abs(room.amount - room.applied) > 0.01 ||
      (room.amount === 0) !== (room.applied === 0)
    ) {
      if (room.amount < 0.005) room.amount = 0
      room.applied = room.amount
      dimSky(scene, room.amount)
    }
    gl.toneMappingExposure = MathUtils.lerp(EXPOSURE, EXPOSURE * INDOOR.exposure, room.amount)
    uniforms.uAltitude.value = journey.altitude
    dome.current.position.copy(camera.position)
    dome.current.scale.setScalar(camera.far * 0.9)
    // Haze lies on the ground. A camera above it looks through less of it.
    const rain = shared.uRain.value
    scene.fog.density = (DENSITY * (1 + 0.7 * rain)) / (1 + Math.max(0, camera.position.y - 6) / 14)
    scene.fog.color.lerpColors(HAZE, RAIN_HAZE, rain)
    // Clouds in front of the sun
    sun.current.intensity = SUNLIGHT * (1 - 0.8 * rain)
    // The shadows go with the camera. Steps of one texel keep their edges still.
    camera.getWorldDirection(forward)
    // From the air the shadows cover a larger area
    const wide = 2 ** Math.round(MathUtils.clamp(Math.log2(camera.position.y / 45), 0, 3))
    const { camera: view, mapSize } = sun.current.shadow
    if (view.right !== AREA * wide) {
      Object.assign(view, { left: -AREA * wide, right: AREA * wide, top: AREA * wide })
      Object.assign(view, { bottom: -AREA * wide, far: 190 * wide })
      view.updateProjectionMatrix()
    }
    const texel = (2 * AREA * wide) / mapSize.x
    center
      .copy(camera.position)
      .addScaledVector(forward, AREA * 0.62)
      .setY(0)
    if (camera.position.y > 60) center.set(journey.focus.x, 0, journey.focus.z)
    center.x = Math.round(center.x / texel) * texel
    center.z = Math.round(center.z / texel) * texel
    sun.current.target.position.copy(center)
    sun.current.position.copy(center).addScaledVector(SUN, 90 * wide)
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
            uniform float uAltitude, uTime, uRain;
            float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5); }
            void main() {
              vec3 ray = normalize(vRay);
              // The photo is only good above the horizon
              float height = max(ray.y, 0.004);
              vec2 uv = vec2(atan(ray.z, ray.x) * 0.1591549 + 0.5, asin(height) * 0.3183099 + 0.5);
              vec3 color = texture2D(uPhoto, uv, -8.0).rgb * 1.45;
              color = mix(vec3(0.223, 0.309, 0.434), color, smoothstep(-0.01, 0.16, ray.y));
              color = mix(color, vec3(0.32, 0.365, 0.415) * (1.0 + 0.25 * max(ray.y, 0.0)), 0.93 * uRain);
              vec3 cell = floor(ray * 210.0);
              float star = step(0.9965, hash(cell)) * smoothstep(0.5, 0.1, length(fract(ray * 210.0) - 0.5));
              vec3 space = vec3(0.006, 0.012, 0.035) + star * (0.5 + 0.5 * hash(cell + 3.0));
              gl_FragColor = vec4(mix(color, space, smoothstep(0.0, 0.5, uAltitude)), 1.0);
              #include <encodings_fragment>
            }
          `}
        />
      </mesh>
      <directionalLight
        key={quality}
        ref={sun}
        castShadow={quality > 0}
        color="#fff1d8"
        intensity={SUNLIGHT}
        shadow-mapSize={quality > 1 ? [3072, 3072] : [1536, 1536]}
        shadow-bias={-0.0003}
        shadow-normalBias={0.04}
      >
        <orthographicCamera attach="shadow-camera" args={[-AREA, AREA, AREA, -AREA, 1, 190]} />
      </directionalLight>
    </>
  )
}
useTexture.preload('/textures/sky.webp')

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
