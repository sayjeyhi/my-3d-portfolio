import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  Color,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  PlaneGeometry,
  RepeatWrapping,
  Vector3
} from 'three'
import { Water as MirrorWater } from 'three/examples/jsm/objects/Water.js'
import { frame, getCity, WATER_Y } from '../ride/map'
import { bike } from '../ride/journey'
import { SUN } from '../ride/daylight'
import { skyLight } from './lightMap'
import { createRandom } from './random'

const [SUN_COLOR, WATER_COLOR] = ['#8a8577', '#1f3a2e'].map(hex => new Color(hex))
/** Colour of the sky in the water without a mirror image. */
const SKY = [30, 36, 37]

/** Normal map of small waves that repeats without a seam. */
function createWaves() {
  const size = 256
  const random = createRandom(17)
  const waves = Array.from({ length: 46 }, () => {
    const [x, y] = [Math.round(random.between(-13, 13)), Math.round(random.between(-13, 13))]
    return [x, y, random.between(0, 6.3), 0.5 / (1.5 + Math.hypot(x, y))]
  })
  const data = new Uint8Array(size * size * 4)
  for (let i = 0; i < size * size; i++) {
    const [x, y] = [(i % size) / size, Math.floor(i / size) / size]
    let [dx, dy] = [0, 0]
    for (const [fx, fy, phase, height] of waves) {
      const slope = Math.cos((fx * x + fy * y) * Math.PI * 2 + phase) * height
      dx += slope * fx
      dy += slope * fy
    }
    const length = Math.hypot(dx * 0.35, dy * 0.35, 1)
    data.set(
      [128 - (127 * dx * 0.35) / length, 128 - (127 * dy * 0.35) / length, 127 + 127 / length, 255],
      i * 4
    )
  }
  const texture = new DataTexture(data, size, size)
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

/** From this distance to the closest canal the mirror image is worth its time, in metres. */
const MIRROR_REACH = 60
const isCloseToWater = () =>
  getCity().quays.some(([x, z]) => Math.hypot(x - bike.x, z - bike.z) < MIRROR_REACH)

/** The canals. They show a mirror image of the houses, or only the colour of the sky when `mirror` is off. */
export function Water({ mirror }) {
  const water = useMemo(() => {
    const [width, height] = frame.half.map(value => 2 * (value + frame.margin))
    const plane = new PlaneGeometry(width, height)
    const mesh = new MirrorWater(plane, {
      textureWidth: 1024,
      textureHeight: 512,
      waterNormals: createWaves(),
      sunDirection: new Vector3(...SUN),
      sunColor: SUN_COLOR,
      waterColor: WATER_COLOR,
      distortionScale: 0.4,
      fog: true
    })
    mesh.rotation.set(-Math.PI / 2, 0, -frame.turn)
    mesh.position.set(frame.center[0], WATER_Y, frame.center[1])
    mesh.material.uniforms.size.value = 9
    const render = mesh.onBeforeRender
    const eye = new Vector3()
    const { mirrorSampler } = mesh.material.uniforms
    const mirrorImage = mirrorSampler.value
    const sky = new DataTexture(new Uint8Array([...SKY, 255]), 1, 1)
    sky.needsUpdate = true
    // The first mirror image prepares the materials. In the middle of the dive that would stop the picture.
    let isPrepared = false
    mesh.onBeforeRender = (gl, scene, camera) => {
      // A slow computer, or a camera high above the city, gets the colour of the sky
      const isLow = eye.setFromMatrixPosition(camera.matrixWorld).y < 60
      const isMirror = mesh.userData.mirror && (!isPrepared || (isLow && mesh.userData.isClose))
      mirrorSampler.value = isMirror ? mirrorImage : sky
      // The water has its own shader, so the light of the day comes in here
      const { x, y, z } = skyLight
      const day = [x, y, z]
      const { sunColor, waterColor } = mesh.material.uniforms
      for (const [uniform, color] of [
        [sunColor, SUN_COLOR],
        [waterColor, WATER_COLOR]
      ])
        uniform.value.setRGB(color.r * x, color.g * y, color.b * z)
      if (!isMirror) {
        SKY.forEach((value, i) => (sky.image.data[i] = value * Math.sqrt(day[i])))
        sky.needsUpdate = true
      }
      if (isMirror) {
        render(gl, scene, camera)
        isPrepared = true
      }
    }
    mesh.material.fragmentShader = mesh.material.fragmentShader
      .replace('vec3( 0.1 ) +', 'vec3( 0.01 ) +')
      // The shader of three.js leaves out the change to screen colours
      .replace('#include <fog_fragment>', '#include <encodings_fragment>\n#include <fog_fragment>')
      .replace('vec3( 1.5, 1.0, 1.5 )', 'vec3( 0.45, 1.0, 0.45 )')
    return mesh
  }, [])
  useEffect(() => {
    water.userData.mirror = mirror
  }, [mirror])
  const wait = useRef(0)
  useFrame((_, delta) => {
    wait.current -= delta
    if (wait.current < 0) {
      water.userData.isClose = isCloseToWater()
      wait.current = 0.5
    }
    water.material.uniforms.time.value += Math.min(delta, 0.1) * 0.35
  })
  return <primitive object={water} />
}
