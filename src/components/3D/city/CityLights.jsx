import { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import {
  AdditiveBlending,
  Camera,
  Color,
  CustomBlending,
  AddEquation,
  DynamicDrawUsage,
  InstancedBufferGeometry,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  Mesh,
  OneFactor,
  PlaneGeometry,
  Scene,
  ShaderMaterial
} from 'three'
import { journey, shared } from '../ride/journey'
import { lights, SIZE, writeLight } from './lights'
import { LIGHT_POINTS, lightArea, lightTarget } from './lightMap'

/** Most lights at one time, metres that the bike moves before the list is made again, and how far a glow is seen. */
const MOST = 6000
const STEP = 12
const SIGHT = 320
/** Size of the picture of the lights in metres when the camera is on the street. From the air it is larger. */
const AREA = 192

const ATTRIBUTES = `
  attribute vec4 aPlace, aColor, aWay;
  uniform float uNight;`

function createGeometry(buffer) {
  const geometry = new InstancedBufferGeometry()
  const quad = new PlaneGeometry(2, 2)
  geometry.index = quad.index
  geometry.setAttribute('position', quad.attributes.position)
  for (const [i, name] of ['aPlace', 'aColor', 'aWay'].entries())
    geometry.setAttribute(name, new InterleavedBufferAttribute(buffer, 4, i * 4))
  return geometry
}

/** One soft spot for each light, seen from above. */
const createSpots = () =>
  new ShaderMaterial({
    ...{ depthTest: false, depthWrite: false, toneMapped: false },
    ...{ blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor },
    blendDst: OneFactor,
    uniforms: { uArea: { value: lightArea }, uNight: shared.uNight },
    vertexShader: `${ATTRIBUTES}
      uniform vec4 uArea;
      varying vec2 vPlace;
      varying vec3 vColor, vWay;
      varying float vHeight;
      void main() {
        vPlace = position.xy;
        vColor = aColor.rgb * mix(aWay.w, 1.0, uNight);
        vWay = aWay.xyz;
        vHeight = aPlace.y;
        vec2 place = aPlace.xz + position.xy * aColor.w;
        gl_Position = vec4((place - uArea.xy) * uArea.z * 2.0, 0.0, 1.0);
      }`,
    fragmentShader: `
      varying vec2 vPlace;
      varying vec3 vColor, vWay;
      varying float vHeight;
      void main() {
        float far = dot(vPlace, vPlace);
        if (far > 1.0) discard;
        float light = (1.0 - far) * (1.0 - far) / (1.0 + 7.0 * far);
        if (dot(vWay.xy, vWay.xy) > 0.5) {
          float along = dot(vPlace / max(sqrt(far), 0.02), vWay.xy);
          light *= mix(smoothstep(vWay.z - 0.25, mix(vWay.z, 1.0, 0.6), along), 1.0, 0.5 * smoothstep(0.01, 0.0, far));
        }
        vec3 color = vColor * light;
        gl_FragColor = vec4(color, dot(color, vec3(0.3, 0.59, 0.11)) * vHeight);
      }`
  })

/** The glow around the lamps, always turned to the camera. */
const createGlow = () =>
  new ShaderMaterial({
    ...{ transparent: true, depthWrite: false, blending: AdditiveBlending },
    uniforms: { uNight: shared.uNight },
    vertexShader: `${ATTRIBUTES}
      varying vec2 vPlace;
      varying vec3 vColor;
      void main() {
        vPlace = position.xy;
        vec4 place = viewMatrix * vec4(aPlace.xyz, 1.0);
        float away = max(-place.z, 0.1);
        // The light of a car is bright only for somebody in front of it
        vec3 back = normalize(cameraPosition - aPlace.xyz);
        float seen = dot(aWay.xy, aWay.xy) > 0.5 ? smoothstep(0.0, 0.55, dot(back.xz, aWay.xy)) : 1.0;
        float strength = max(aColor.r, max(aColor.g, aColor.b));
        vColor = aColor.rgb / max(strength, 0.001) * seen * mix(0.25 + aWay.w, 1.0, uNight) * exp(-away * 0.0055);
        // In front of the lantern, or its frame would cut the glow. Far away it stays some pixels large.
        place.z += min(0.3, away * 0.3);
        place.xy += position.xy * max(aPlace.w, away * 0.0045) * step(0.001, aPlace.w) * mix(0.75, 1.0, uNight);
        gl_Position = projectionMatrix * place;
      }`,
    fragmentShader: `
      varying vec2 vPlace;
      varying vec3 vColor;
      void main() {
        float near = max(0.0, 1.0 - length(vPlace));
        gl_FragColor = vec4(vColor * (0.42 * near * near + 1.7 * pow(near, 7.0)), 1.0);
        #include <tonemapping_fragment>
        #include <encodings_fragment>
      }`
  })

/**
 * Draws all lamps of `lights.js` near the bike into the picture of `lightMap.js`, and a glow around each. It must come
 * after the parts of the city that move.
 */
export function CityLights() {
  const { gl } = useThree()
  const state = useMemo(() => {
    const buffer = new InstancedInterleavedBuffer(new Float32Array(MOST * SIZE), SIZE)
    buffer.setUsage(DynamicDrawUsage)
    const geometry = createGeometry(buffer)
    const spots = new Mesh(geometry, createSpots())
    spots.frustumCulled = false
    const scene = new Scene()
    scene.add(spots)
    return {
      ...{ buffer, geometry, scene, camera: new Camera(), glow: createGlow(), count: 0 },
      ...{ x: Infinity, z: 0, version: -1, clear: new Color() }
    }
  }, [])
  useEffect(
    () => () => {
      state.geometry.dispose()
      state.glow.dispose()
      state.scene.children[0].material.dispose()
    },
    [state]
  )

  /** The lights that stay at their place, and are near enough to see. */
  function collect({ x, z }) {
    const { array } = state.buffer
    let count = 0
    for (const list of lights.fixed.values())
      for (const light of list)
        if (count < MOST - 600 && Math.hypot(light[0] - x, light[2] - z) < SIGHT)
          writeLight(array, count++, light)
    Object.assign(state, { x, z, count, version: lights.version })
  }

  useFrame(({ camera }) => {
    const { focus } = journey
    const { array } = state.buffer
    if (state.version !== lights.version || Math.hypot(state.x - focus.x, state.z - focus.z) > STEP)
      collect(focus)
    let { count } = state
    const add = light => {
      if (count < MOST) writeLight(array, count++, light)
    }
    for (const each of lights.moving.values()) each(add)
    state.geometry.instanceCount = count
    state.buffer.updateRange.count = count * SIZE
    state.buffer.needsUpdate = true

    const size = AREA * 2 ** Math.min(2, Math.max(0, Math.round(Math.log2(camera.position.y / 45))))
    // Steps of one point keep the edges of the light still
    const point = size / LIGHT_POINTS
    lightArea.set(
      Math.round(focus.x / point) * point,
      Math.round(focus.z / point) * point,
      1 / size,
      0
    )
    const [before, alpha] = [gl.getRenderTarget(), gl.getClearAlpha()]
    gl.getClearColor(state.clear)
    gl.setClearColor(0, 0)
    gl.setRenderTarget(lightTarget)
    gl.render(state.scene, state.camera)
    gl.setRenderTarget(before)
    gl.setClearColor(state.clear, alpha)
  })

  return (
    <mesh geometry={state.geometry} material={state.glow} frustumCulled={false} renderOrder={5} />
  )
}
