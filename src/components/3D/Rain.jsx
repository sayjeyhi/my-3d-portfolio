import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { BufferGeometry, Color, Float32BufferAttribute, ShaderMaterial, Vector3 } from 'three'
import { createRandom } from './city/random'
import { HOME_WIDTH } from './ride/map'
import { bike, journey, shared } from './ride/journey'
import { skyLight } from './city/lightMap'

const DROPS = 3200
/** Size in metres of the box of rain around the camera. A drop that leaves it comes back on the other side. */
const BOX = [22, 12, 22]
const SPEED = 11

/** Each drop has 4 equal corners with its place in the box. The shader makes a thin line of them. */
function buildDrops() {
  const random = createRandom(17)
  const [places, corners, index] = [[], [], []]
  for (let i = 0; i < DROPS; i++) {
    const place = [random.next(), random.next(), random.next()]
    // The last number decides from which strength of the rain on the drop falls
    const share = random.next()
    for (const [side, end] of [
      [-1, 0],
      [1, 0],
      [1, 1],
      [-1, 1]
    ]) {
      places.push(...place)
      corners.push(side, end, share)
    }
    index.push(...[0, 1, 2, 0, 2, 3].map(k => i * 4 + k))
  }
  const geometry = new BufferGeometry().setIndex(index)
  geometry.setAttribute('position', new Float32BufferAttribute(places, 3))
  geometry.setAttribute('aCorner', new Float32BufferAttribute(corners, 3))
  return geometry
}

const createRain = () =>
  new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: shared.uTime,
      uRain: shared.uRain,
      uColor: { value: new Color('#c9d3dc') },
      uSkyLight: { value: skyLight },
      uShown: { value: 1 },
      /** Way of a drop for one metre down, as the rider sees it. */
      uFall: { value: new Vector3() }
    },
    vertexShader: `
      attribute vec3 aCorner;
      uniform float uTime, uRain;
      uniform vec3 uFall;
      varying float vLight;
      void main() {
        const vec3 BOX = vec3(${BOX.map(size => size.toFixed(1)).join()});
        vec3 start = position * BOX;
        start.y -= uTime * ${SPEED.toFixed(1)} * (0.85 + 0.3 * fract(position.x * 37.0));
        vec3 drop = mod(start - cameraPosition, BOX) - BOX * 0.5 + cameraPosition;
        // No rain in the house with the office
        bool isInHouse = drop.z < 0.2 && drop.z > -14.0 && abs(drop.x) < ${(HOME_WIDTH / 2).toFixed(
          1
        )};
        if (isInHouse || aCorner.z > uRain) {
          gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
          return;
        }
        vec3 along = normalize(uFall);
        vec3 side = normalize(cross(along, cameraPosition - drop));
        float away = distance(drop, cameraPosition);
        // A drop that is far away is still as wide as a part of a pixel
        drop += along * aCorner.y * 0.34 + side * aCorner.x * max(0.0022, away * 0.0007);
        vLight = smoothstep(0.5, 1.8, away) * smoothstep(11.0, 7.0, away) * (0.35 + 0.65 * aCorner.y);
        gl_Position = projectionMatrix * viewMatrix * vec4(drop, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 uColor;
      uniform vec4 uSkyLight;
      uniform float uShown;
      varying float vLight;
      void main() {
        gl_FragColor = vec4(uColor * max(uSkyLight.rgb, vec3(0.3)), 0.46 * vLight * uShown);
        #include <tonemapping_fragment>
        #include <encodings_fragment>
      }`
  })

/** Rain around the camera. It falls in a slope towards a fast rider. */
export function Rain() {
  const mesh = useRef()
  const drops = useMemo(buildDrops, [])
  const material = useMemo(createRain, [])
  useFrame(() => {
    // Sharp drops in front of a blurred street flicker, so the rain fades while a panel is open
    const shown = 1 - journey.blur.corners
    material.uniforms.uShown.value = shown
    mesh.current.visible = shared.uRain.value > 0.01 && shown > 0 && journey.phase !== 'dive'
    if (!mesh.current.visible) return
    const speed = journey.phase === 'ride' ? bike.speed / SPEED : 0
    material.uniforms.uFall.value.set(
      0.1 - Math.sin(bike.heading) * speed,
      -1,
      0.05 - Math.cos(bike.heading) * speed
    )
  })
  return (
    <mesh ref={mesh} geometry={drops} material={material} frustumCulled={false} renderOrder={5} />
  )
}
