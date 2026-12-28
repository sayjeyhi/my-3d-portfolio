import { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import {
  DepthTexture,
  HalfFloatType,
  LinearFilter,
  Mesh,
  NearestFilter,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  UnsignedInt248Type,
  DepthStencilFormat,
  Vector2,
  WebGLRenderTarget
} from 'three'

/** Seconds in which the look of a photo comes in after the dive. */
const FADE_SECONDS = 1.2
/** Size of the picture of the glow, as a share of the screen. */
const GLOW_SHARE = 0.25

const VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }`

const DEPTH = `
  uniform sampler2D uDepth;
  uniform float uNear, uFar;
  /** Distance in metres along the view. */
  float distanceAt(vec2 uv) {
    float z = texture2D(uDepth, uv).x;
    return uNear * uFar / (uFar - z * (uFar - uNear));
  }`

/** Dark corners: how much of the space around a point is filled by things that are close. */
const SHADE = `
  varying vec2 vUv;
  uniform vec2 uTexel, uView;
  ${DEPTH}
  vec3 placeAt(vec2 uv) {
    // The middle of the point of the depth picture. Between two points a flat street would look like stairs
    // This picture is half as large, so its points lie between four of them: the 0.25 always takes the same one
    uv = (floor(uv / uTexel + 0.25) + 0.5) * uTexel;
    float z = distanceAt(uv);
    return vec3((uv * 2.0 - 1.0) * uView * z, -z);
  }
  void main() {
    vec3 p = placeAt(vUv);
    float distance = -p.z;
    if (distance > 70.0) { gl_FragColor = vec4(1.0); return; }
    // The side with the smaller step belongs to the same surface
    vec3 right = placeAt(vUv + vec2(uTexel.x, 0.0)) - p, left = p - placeAt(vUv - vec2(uTexel.x, 0.0));
    vec3 up = placeAt(vUv + vec2(0.0, uTexel.y)) - p, down = p - placeAt(vUv - vec2(0.0, uTexel.y));
    vec3 normal = normalize(cross(
      abs(right.z) < abs(left.z) ? right : left,
      abs(up.z) < abs(down.z) ? up : down
    ));
    float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832;
    const int COUNT = 14;
    // Larger corners far away, where small ones have no pixels
    float reach = mix(0.55, 1.6, smoothstep(2.0, 30.0, distance));
    float filled = 0.0;
    for (int i = 0; i < COUNT; i++) {
      float share = (float(i) + 0.5) / float(COUNT);
      float angle = turn + float(i) * 2.39996;
      vec2 offset = vec2(cos(angle), sin(angle)) * reach * share / (uView * distance * 2.0);
      offset *= min(1.0, 0.16 / max(length(offset), 1e-5));
      vec3 way = placeAt(vUv + offset) - p;
      float gap = length(way);
      filled += max(0.0, dot(way / max(gap, 1e-4), normal) - 0.17) * smoothstep(reach * 1.3, reach * 0.25, gap);
    }
    float open = 1.0 - 2.1 * filled / float(COUNT);
    gl_FragColor = vec4(mix(clamp(open, 0.0, 1.0), 1.0, smoothstep(35.0, 70.0, distance)));
  }`

/** Bright parts, made smooth in one direction for each pass. */
const GLOW = `
  varying vec2 vUv;
  uniform sampler2D uSource;
  uniform vec2 uStep;
  uniform float uLimit;
  void main() {
    vec3 sum = vec3(0.0);
    float weights = 0.0;
    for (int i = -6; i <= 6; i++) {
      float weight = exp(-float(i * i) / 14.0);
      vec3 color = min(texture2D(uSource, vUv + uStep * float(i)).rgb, vec3(12.0));
      float light = max(color.r, max(color.g, color.b));
      sum += weight * color * (uLimit > 0.0 ? smoothstep(uLimit, uLimit * 2.5, light) : 1.0);
      weights += weight;
    }
    gl_FragColor = vec4(sum / weights, 1.0);
  }`

const FINISH = `
  varying vec2 vUv;
  uniform sampler2D uColor, uShade, uGlow;
  uniform vec2 uTexel, uShadeTexel;
  uniform float uExposure, uLook, uHasShade, uTime;
  ${DEPTH}
  // The same curve as ACESFilmicToneMapping of three.js
  vec3 film(vec3 color) {
    const mat3 INPUT = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
    const mat3 OUTPUT = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
    color = INPUT * (color * uExposure / 0.6);
    vec3 a = color * (color + 0.0245786) - 0.000090537;
    vec3 b = color * (0.983729 * color + 0.4329510) + 0.238081;
    return clamp(OUTPUT * (a / b), 0.0, 1.0);
  }
  /** The shade is half as large as the picture. Only points at the same distance count, so edges stay sharp. */
  float shadeAt(float distance) {
    float sum = 0.0, weights = 0.0;
    for (int x = -2; x <= 2; x++)
      for (int y = -2; y <= 2; y++) {
        vec2 uv = vUv + vec2(x, y) * uShadeTexel;
        float weight = 1.0 / (0.02 + abs(distanceAt(uv) - distance) / distance * 12.0);
        sum += weight * texture2D(uShade, uv).r;
        weights += weight;
      }
    return sum / weights;
  }
  void main() {
    vec3 color = texture2D(uColor, vUv).rgb;
    vec3 around = 0.25 * (
      texture2D(uColor, vUv + vec2(uTexel.x, 0.0)).rgb + texture2D(uColor, vUv - vec2(uTexel.x, 0.0)).rgb +
      texture2D(uColor, vUv + vec2(0.0, uTexel.y)).rgb + texture2D(uColor, vUv - vec2(0.0, uTexel.y)).rgb
    );
    vec3 sharp = max(color + clamp(color - around, -0.12, 0.12) * 0.25, 0.0);
    color = mix(color, sharp, uLook);
    if (uHasShade > 0.5) {
      float shade = mix(1.0, shadeAt(distanceAt(vUv)), uLook);
      // Light that the walls give back makes dark corners warm, not grey
      color *= mix(vec3(shade), vec3(1.0), (1.0 - shade) * vec3(0.16, 0.09, 0.05));
    }
    color += texture2D(uGlow, vUv).rgb * 0.11 * uLook;
    color = film(color);

    // Look of a photo on a clear autumn day: deeper darks, quiet colours, cool shade and warm light
    float light = dot(color, vec3(0.2126, 0.7152, 0.0722));
    vec3 look = mix(vec3(light), color, 0.78);
    look *= mix(vec3(1.0, 1.0, 1.0), vec3(1.03, 1.0, 0.955), smoothstep(0.05, 0.7, light));
    look = mix(look, look * look * (3.0 - 2.0 * look), 0.04);
    vec2 corner = vUv - 0.5;
    look *= 1.0 - 0.42 * dot(corner, corner);
    color = mix(color, look, uLook);
    color = mix(color * 12.92, 1.055 * pow(max(color, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, color));
    // A little noise hides steps in the sky
    float grain = fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 91.7, vec2(12.9898, 78.233))) * 43758.5453);
    gl_FragColor = vec4(color + (grain - 0.5) * 0.012 * uLook, 1.0);
  }`

function createPasses(samples, hasShade) {
  const size = new Vector2()
  const target = (options = {}) =>
    new WebGLRenderTarget(4, 4, {
      type: HalfFloatType,
      minFilter: LinearFilter,
      magFilter: LinearFilter,
      depthBuffer: false,
      ...options
    })
  const depth = new DepthTexture(4, 4, UnsignedInt248Type)
  depth.format = DepthStencilFormat
  depth.minFilter = depth.magFilter = NearestFilter
  const main = target({ samples, depthBuffer: true, depthTexture: depth, stencilBuffer: true })
  const [shade, wide, glow] = [target(), target(), target()]

  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const scene = new Scene()
  const screen = new Mesh(new PlaneGeometry(2, 2))
  screen.frustumCulled = false
  scene.add(screen)
  const common = {
    uDepth: { value: depth },
    uNear: { value: 0.05 },
    uFar: { value: 700 },
    uTexel: { value: new Vector2() }
  }
  const material = (fragmentShader, uniforms) =>
    new ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader,
      uniforms: { ...common, ...uniforms },
      depthTest: false,
      depthWrite: false,
      toneMapped: false
    })
  const shadeMaterial = material(SHADE, { uView: { value: new Vector2() } })
  const glowMaterial = material(GLOW, {
    uSource: { value: null },
    uStep: { value: new Vector2() },
    uLimit: { value: 0 }
  })
  const finish = material(FINISH, {
    uColor: { value: main.texture },
    uShade: { value: shade.texture },
    uGlow: { value: glow.texture },
    uShadeTexel: { value: new Vector2() },
    uExposure: { value: 1 },
    uLook: { value: 0 },
    uHasShade: { value: hasShade ? 1 : 0 },
    uTime: { value: 0 }
  })
  const draw = (gl, pass, output) => {
    screen.material = pass
    gl.setRenderTarget(output)
    gl.render(scene, camera)
  }
  const resize = gl => {
    const { x, y } = gl.getDrawingBufferSize(new Vector2())
    if (size.x === x && size.y === y) return
    size.set(x, y)
    main.setSize(x, y)
    shade.setSize(Math.ceil(x / 2), Math.ceil(y / 2))
    for (const part of [wide, glow])
      part.setSize(Math.ceil(x * GLOW_SHARE), Math.ceil(y * GLOW_SHARE))
    common.uTexel.value.set(1 / x, 1 / y)
    finish.uniforms.uShadeTexel.value.set(2 / x, 2 / y)
  }

  return {
    look: finish.uniforms.uLook,
    render(gl, world, eye, time) {
      resize(gl)
      gl.setRenderTarget(main)
      gl.render(world, eye)
      common.uNear.value = eye.near
      common.uFar.value = eye.far
      if (hasShade) {
        const high = Math.tan((eye.fov * Math.PI) / 360)
        shadeMaterial.uniforms.uView.value.set(high * eye.aspect, high)
        draw(gl, shadeMaterial, shade)
      }
      const { uSource, uStep, uLimit } = glowMaterial.uniforms
      uSource.value = main.texture
      uLimit.value = 1.3
      uStep.value.set(2 / wide.width, 0)
      draw(gl, glowMaterial, wide)
      uSource.value = wide.texture
      uLimit.value = 0
      uStep.value.set(0, 2 / wide.height)
      draw(gl, glowMaterial, glow)
      finish.uniforms.uExposure.value = gl.toneMappingExposure
      finish.uniforms.uTime.value = time
      draw(gl, finish, null)
    },
    dispose() {
      for (const part of [main, shade, wide, glow, depth, shadeMaterial, glowMaterial, finish])
        part.dispose()
      screen.geometry.dispose()
    }
  }
}

/**
 * Draws the city like a photo: dark corners, a glow around bright parts, and the colours of a film.
 * Not for the dive, that has its own effects, and not for the lowest quality.
 */
export function Picture({ quality }) {
  const { gl } = useThree()
  const passes = useMemo(() => createPasses(quality > 1 ? 4 : 2, quality > 1), [quality])
  useEffect(() => () => passes.dispose(), [passes])
  // A priority above 0 takes the drawing over from react-three-fiber until this part unmounts
  useFrame(({ scene, camera, clock }, delta) => {
    passes.look.value = Math.min(1, passes.look.value + delta / FADE_SECONDS)
    passes.render(gl, scene, camera, clock.elapsedTime)
  }, 1)
  return null
}
