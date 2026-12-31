import { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import {
  FramebufferTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  MathUtils,
  Matrix4,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3
} from 'three'
import { zoomAt } from './ride/flight'
import { journey, shared } from './ride/journey'
import { LANDMARKS } from './ride/map'
import { SUN } from './ride/daylight'

const { clamp, smoothstep } = MathUtils

const [STATION] = LANDMARKS
/** Heights of the layers of mist, in metres. All are above the roofs and below the start of the zoom. */
const MIST = [4200, 1700, 680, 270, 110]

/** Rises from 0 to 1 between `from` and `full`, and falls back to 0 between `fade` and `to`. */
const pulse = (value, from, full, fade, to) =>
  smoothstep(value, from, full) * (1 - smoothstep(value, fade, to))

/**
 * The air of the dive: layers of mist, and a blur that fades the corners away. On the ride the same blur is
 * around an open shop and behind a dialogue, as `journey.blur` says.
 * It copies the picture, and draws the copy with the effects. So the colours stay the same, and nothing
 * more is drawn while there is no effect. With `hasPicture` the scene is already on the screen.
 */
export function ScreenEffects({ quality, hasPicture }) {
  const { gl } = useThree()
  const screen = useMemo(() => createScreen(quality > 1 ? 24 : 12), [quality])
  const size = useMemo(() => new Vector2(), [])
  const corner = useMemo(() => new Vector2(), [])

  useEffect(() => () => screen.dispose(), [screen])

  // A priority above 0 takes the drawing over from react-three-fiber. `Picture` has 1, so it draws first
  useFrame(({ scene, camera }) => {
    const { blur } = journey
    const zoom = zoomAt(journey.dive)
    // The blur of the dive is gentle, so the clouds stay readable
    const corners = Math.max(pulse(zoom, 0.17, 0.5, 0.7, 1) * 0.5, blur.corners, blur.speed)
    if (!hasPicture) gl.render(scene, camera)
    if (corners === 0 && blur.dialogue === 0) return

    gl.getDrawingBufferSize(size)
    screen.resize(size)
    copyFrame(gl, corner, screen.uniforms.uFrame.value)
    screen.aim(camera, zoom)
    screen.uniforms.uBlur.value = corners
    screen.uniforms.uDialogue.value = blur.dialogue
    screen.uniforms.uMist.value = pulse(zoom, 0.42, 0.53, 0.88, 1)
    gl.render(screen.scene, screen.camera)
  }, 2)

  return null
}

/** Copies the picture and makes its smaller copies. Three.js reserves them, but does not fill them. */
function copyFrame(gl, corner, frame) {
  gl.copyFramebufferToTexture(corner, frame)
  const context = gl.getContext()
  gl.state.bindTexture(context.TEXTURE_2D, gl.properties.get(frame).__webglTexture)
  context.generateMipmap(context.TEXTURE_2D)
  gl.state.unbindTexture()
}

/** Full-screen picture that shows the copied frame with the effects. */
function createScreen(samples) {
  const uniforms = {
    uFrame: { value: null },
    uAspect: { value: 1 },
    uFocus: { value: new Vector2(0.5, 0.5) },
    uRay: { value: new Matrix4() },
    uEye: { value: new Vector3() },
    uTime: shared.uTime,
    uBlur: { value: 0 },
    uDialogue: { value: 0 },
    uMist: { value: 0 }
  }
  const material = new ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uFrame;
      uniform vec2 uFocus;
      uniform mat4 uRay;
      uniform vec3 uEye;
      uniform float uAspect, uTime, uBlur, uDialogue, uMist;
      varying vec2 vUv;

      float hash(vec2 p) {
        vec3 q = fract(vec3(p.xyx) * 0.1031);
        q += dot(q, q.yzx + 33.33);
        return fract((q.x + q.y) * q.z);
      }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      float cloud(vec2 p) {
        return noise(p) * 0.55 + noise(p * 2.1 + 5.2) * 0.29 + noise(p * 4.3 + 1.7) * 0.16;
      }

      /** Soft blur that also follows the zoom. The samples lie on a disc, so bright points make no lines. */
      vec3 softBlur(float edge) {
        // The bottom right corner, where the words of a dialogue are
        float words = uDialogue * smoothstep(0.85, 0.2, length((vec2(1.0, 0.0) - vUv) * vec2(uAspect, 1.35)));
        float amount = max(edge * uBlur, 0.75 * words);
        vec2 way = (uFocus - vUv) * 0.13 * edge * uBlur;
        float radius = 0.002 * uBlur + 0.03 * amount;
        if (radius == 0.0) return textureLod(uFrame, vUv, 0.0).rgb;
        float start = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        // Each sample reads a smaller copy of the frame that fills the gap to the next sample.
        // With less overlap, the few samples of a low quality draw stripes
        float gap = (radius + length(way) * 0.5) * float(textureSize(uFrame, 0).y) * ${(
          5.5 / Math.sqrt(samples)
        ).toFixed(3)};
        float level = log2(max(gap, 1.0));
        vec3 sum = vec3(0.0);
        for (int i = 0; i < ${samples}; i++) {
          float t = (float(i) + start) / ${samples}.0;
          float angle = float(i) * 2.399963 + start * 6.283185;
          vec2 disc = vec2(cos(angle) / uAspect, sin(angle)) * sqrt(t) * radius;
          // The order along the zoom differs from the order on the disc, so the two do not make a spiral
          vec3 color = textureLod(uFrame, vUv + disc + way * fract(t * 7.0 + 0.5 * start), level).rgb;
          sum += color * color;
        }
        // The mean of the squares is close to the mean of the real light
        return sqrt(sum / ${samples}.0);
      }

      /** Traces the line of sight through the flat layers of mist, from the lowest to the highest. */
      vec3 addMist(vec3 color, float edge) {
        vec3 ray = normalize((uRay * vec4(vUv * 2.0 - 1.0, 1.0, 1.0)).xyz);
        // The layers fade out before the horizon. The haze below has no edge, it covers the full picture.
        float down = smoothstep(0.05, 0.3, -ray.y);
        ray.y = min(ray.y, -0.05);
        float height;
        ${[...MIST]
          .reverse()
          .map(
            layer => `
        height = uEye.y / ${layer}.0;
        // A layer appears far below the camera, and gets thin just before the camera goes through it
        if (height > 1.0 && height < 4.5) {
          vec2 place = (uEye.xz + ray.xz * (${layer}.0 - uEye.y) / ray.y) / ${(
            layer * 0.42
          ).toFixed(1)} + ${layer % 97}.0;
          place += uTime * vec2(0.05, 0.03);
          float density = smoothstep(0.34, 0.7, cloud(place));
          float shade = cloud(place + vec2(${(SUN[0] * 0.5).toFixed(3)}, ${(SUN[2] * 0.5).toFixed(
            3
          )}));
          density *= down * smoothstep(1.0, 1.35, height) * (1.0 - smoothstep(2.6, 4.5, height));
          color = mix(color, mix(vec3(1.0, 0.98, 0.94), vec3(0.76, 0.83, 0.9), shade), density * mix(0.5, 0.97, edge) * uMist);
        }`
          )
          .join('')}
        // Thin haze between the layers
        return mix(color, vec3(0.86, 0.91, 0.95), (0.05 + 0.4 * edge * edge) * uMist);
      }

      void main() {
        vec2 side = (vUv - 0.5) * vec2(uAspect, 1.0) / length(vec2(uAspect, 1.0)) * 2.0;
        float edge = smoothstep(0.12, 0.9, length(side));
        vec3 color = softBlur(edge);
        if (uMist > 0.0) color = addMist(color, edge);
        gl_FragColor = vec4(color, 1.0);
      }
    `
  })
  const mesh = new Mesh(new PlaneGeometry(2, 2), material)
  mesh.frustumCulled = false
  const scene = new Scene()
  scene.add(mesh)

  const point = new Vector3()
  return {
    scene,
    camera: new OrthographicCamera(-1, 1, 1, -1, 0, 1),
    uniforms,
    resize({ x, y }) {
      const { image } = uniforms.uFrame.value ?? {}
      if (image?.width === x && image?.height === y) return
      uniforms.uFrame.value?.dispose()
      const frame = new FramebufferTexture(x, y, RGBAFormat)
      frame.magFilter = LinearFilter
      frame.minFilter = LinearMipmapLinearFilter
      uniforms.uFrame.value = frame
    },
    /** Finds the place that the zoom goes to on the screen. */
    aim(camera, zoom) {
      camera.updateMatrixWorld()
      uniforms.uAspect.value = camera.aspect
      uniforms.uEye.value.copy(camera.position)
      // Only the direction of the ray is needed, so the matrix has no place in it
      uniforms.uRay.value
        .extractRotation(camera.matrixWorld)
        .multiply(camera.projectionMatrixInverse)
      point.set(STATION.x, 0, STATION.z).project(camera)
      // Near the station the camera looks at its goal
      const near = 1 - smoothstep(zoom, 0.83, 0.97)
      uniforms.uFocus.value.set(
        0.5 + clamp(point.x, -0.6, 0.6) * 0.5 * near,
        0.5 + clamp(point.y, -0.6, 0.6) * 0.5 * near
      )
    },
    dispose() {
      uniforms.uFrame.value?.dispose()
      mesh.geometry.dispose()
      material.dispose()
    }
  }
}
