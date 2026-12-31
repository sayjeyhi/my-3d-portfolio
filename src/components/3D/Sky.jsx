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
  RepeatWrapping,
  ShaderChunk,
  sRGBEncoding,
  Vector2,
  Vector3
} from 'three'
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js'
import { skyLight } from './city/lightMap'
import { createMaterial } from './material'
import { daylightAt, moveHour, NOON } from './ride/daylight'
import { journey, shared } from './ride/journey'
import { settings } from './ride/settings'
import { ROOM } from './room'

// Far houses keep a part of their own colour. In full haze they are white shapes before a blue sky.
ShaderChunk.fog_fragment = ShaderChunk.fog_fragment.replace(
  'gl_FragColor.rgb = mix(',
  'fogFactor = min(fogFactor, 0.5);\n\tgl_FragColor.rgb = mix('
)
/** Part of the light that the haze takes, for each metre. The houses at the end of a street keep their colour. */
const DENSITY = 0.0042
/** The haze in a shower, with the light of the day in it. */
const RAIN_HAZE = new Color('#99a2ac')
// Half of the size of the area with shadows, in metres
const AREA = 42

const LIGHT = '/textures/sky.hdr'
/** The eye in the office. */
const INDOOR_EXPOSURE = 1.02

/** 0 outside, 1 in the room. It rises over the last metre and a half before the room. */
function roomAmount({ x, y, z }) {
  const gap = Math.hypot(
    Math.max(ROOM.left - x, 0, x - ROOM.right),
    Math.max(y - ROOM.top, 0),
    Math.max(ROOM.back - z, 0, z - ROOM.front)
  )
  return 1 - MathUtils.smoothstep(gap, 0, 1.5)
}

const NOON_GLOW = daylightAt(NOON).glow
const setUpLight = loader => loader.setDataType(FloatType)
/** Share of the colour of the sky that the light keeps. Streets get much light back from the walls, so shade is not blue. */
const SKY_HUE = 0.45
/** How fast the light goes to the hour of the settings. */
const HOUR_PACE = 2.6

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
  const room = useRef(0)
  /** The hour that the visitor sees now. */
  const hour = useRef(settings.hour)
  const photo = useTexture('/textures/sky.webp')
  const light = useLoader(RGBELoader, LIGHT, setUpLight)
  useMemo(() => soften(light), [light])
  const uniforms = useMemo(() => {
    photo.encoding = sRGBEncoding
    // The photo turns with the sun, so its seam moves into the picture. It must wrap around, not stop at the edge.
    photo.wrapS = RepeatWrapping
    photo.needsUpdate = true
    return {
      uPhoto: { value: photo },
      uAltitude: { value: 0 },
      uLow: { value: 0 },
      uHigh: { value: 1 },
      uNight: shared.uNight,
      uGlow: { value: new Vector2(0, 1) },
      uTurn: { value: 0 },
      uMoon: { value: new Vector3(...daylightAt(0).sun.direction).normalize() },
      uTime: shared.uTime,
      uRain: shared.uRain
    }
  }, [photo])

  useLayoutEffect(() => {
    scene.fog = new FogExp2(new Color(...daylightAt(NOON).haze), DENSITY)
    scene.environment = light
    return () => {
      scene.fog = null
      scene.environment = null
    }
  }, [scene, light])

  const [forward, center, way, rainHaze] = useMemo(
    () => [new Vector3(), new Vector3(), new Vector3(), new Color()],
    []
  )
  useFrame(({ camera, gl }, delta) => {
    // The globe is always in the light of the day, and the evening comes on the way down
    hour.current = moveHour(hour.current, settings.hour, 1 - Math.exp(-HOUR_PACE * delta))
    const light = daylightAt(journey.altitude > 0.4 ? NOON : hour.current)
    const rain = shared.uRain.value
    // The room darkens and brightens the eye over about a second, so the change is not sudden
    room.current = MathUtils.damp(room.current, roomAmount(camera.position), 3, delta)
    shared.uNight.value = light.night
    skyLight.set(...light.sky, light.night)
    gl.toneMappingExposure = light.exposure * MathUtils.lerp(1, INDOOR_EXPOSURE, room.current)
    uniforms.uAltitude.value = journey.altitude
    uniforms.uLow.value = light.low
    uniforms.uHigh.value = light.high
    uniforms.uGlow.value.set(...light.glow)
    uniforms.uTurn.value = Math.atan2(...light.glow) - Math.atan2(...NOON_GLOW)
    dome.current.position.copy(camera.position)
    dome.current.scale.setScalar(camera.far * 0.9)
    // Haze lies on the ground. A camera above it looks through less of it.
    scene.fog.density = (DENSITY * (1 + 0.7 * rain)) / (1 + Math.max(0, camera.position.y - 6) / 14)
    rainHaze.setRGB(...light.sky.map((value, i) => value * RAIN_HAZE.toArray()[i]))
    scene.fog.color.setRGB(...light.haze).lerp(rainHaze, rain)
    // Clouds in front of the sun
    sun.current.color.setRGB(...light.sun.color)
    sun.current.intensity = light.sun.strength * (1 - 0.8 * rain)
    way.set(...light.sun.direction).normalize()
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
    sun.current.position.copy(center).addScaledVector(way, 90 * wide)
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
            uniform float uAltitude, uTime, uRain, uLow, uHigh, uNight, uTurn;
            uniform vec2 uGlow;
            uniform vec3 uMoon;
            float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5); }
            void main() {
              vec3 ray = normalize(vRay);
              // The photo is only good above the horizon
              float height = max(ray.y, 0.004);
              // The photo turns with the sun
              vec2 uv = vec2((atan(ray.z, ray.x) + uTurn) * 0.1591549 + 0.5, asin(height) * 0.3183099 + 0.5);
              // Where the angle jumps from one side to the other, the slope of uv jumps too, and the texture would
              // pick its smallest copy there: a line. The slope of the shifted angle has no jump at that place.
              vec2 slope1 = vec2(dFdx(uv.x), dFdy(uv.x));
              vec2 slope2 = vec2(dFdx(fract(uv.x + 0.5)), dFdy(fract(uv.x + 0.5)));
              vec2 slope = dot(slope1, slope1) < dot(slope2, slope2) ? slope1 : slope2;
              vec2 across = vec2(slope.x, dFdx(uv.y)) * 0.0039;
              vec2 down = vec2(slope.y, dFdy(uv.y)) * 0.0039;
              vec3 color = textureGrad(uPhoto, uv, across, down).rgb * 1.45;
              color = mix(vec3(0.223, 0.309, 0.434), color, smoothstep(-0.01, 0.16, ray.y));
              vec3 cell = floor(ray * 210.0);
              float star = step(0.9965, hash(cell)) * smoothstep(0.5, 0.1, length(fract(ray * 210.0) - 0.5));
              if (uHigh < 0.999) {
                // White parts of the photo are clouds. They take the colours of the evening and of the night.
                float cloud = smoothstep(0.45, 0.95, min(color.r, color.b) / max(max(color.r, color.b), 0.01));
                float toSun = dot(normalize(ray.xz + 1e-5), uGlow) * 0.5 + 0.5;
                float flat2 = exp(-5.0 * max(ray.y, 0.0));
                vec3 warm = mix(vec3(0.42, 0.2, 0.2), vec3(1.5, 0.52, 0.13), pow(toSun, 3.0));
                vec3 low = mix(vec3(0.085, 0.12, 0.25), warm, flat2 * (0.35 + 0.65 * toSun));
                low += cloud * mix(vec3(0.16, 0.09, 0.11), vec3(0.75, 0.24, 0.1), toSun * toSun) * smoothstep(0.0, 0.2, ray.y);
                // The lamps of the city make the lowest part of the night sky warm
                vec3 dark = mix(vec3(0.0035, 0.0065, 0.017), vec3(0.03, 0.024, 0.024), exp(-7.0 * max(ray.y, 0.0)));
                dark += cloud * vec3(0.009, 0.0095, 0.013);
                dark += star * (1.0 - cloud) * (0.25 + 0.5 * hash(cell + 3.0)) * smoothstep(0.02, 0.3, ray.y);
                float moon = dot(ray, uMoon);
                dark += vec3(0.9, 0.93, 1.0) * (1.9 * smoothstep(0.99972, 0.99982, moon) * (0.75 + 0.25 * hash(floor(ray * 90.0))) + 0.07 * pow(max(moon, 0.0), 260.0));
                color = mix(mix(low, color, uHigh), dark, uNight);
              }
              float bright = mix(mix(0.6, 1.0, uHigh), 0.035, uNight);
              color = mix(color, vec3(0.32, 0.365, 0.415) * bright * (1.0 + 0.25 * max(ray.y, 0.0)), 0.93 * uRain);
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
