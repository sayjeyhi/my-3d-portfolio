import { useEffect, useRef } from 'react'

/**
 * A photo of a person as a real relief: a grid of corners that the depth map lifts to the viewer, in front of the
 * same photo without the person. The scene is seen through a squircle, and the head comes out of it at the top.
 */
const GRID = 128
/** Size of the depth for the light, in pixels. So small that teeth and hair make no hard light. */
const RELIEF = 96
/** Size of the pictures that the browser makes from the photo, in pixels. */
const SIZE = 512
/** Below this depth, 0 to 255, is the background. */
const LEAST_DEPTH = 34
/** Turn of the relief when the pointer is at the side of the window, in radians. */
const [YAW, PITCH] = [0.2, 0.12]
/** Turn of the whole picture, in degrees. */
const TILT = 6

const COMMON = `
precision highp float;
uniform vec2 turn;
const float EYE = 4.2;
// Half of the part of the scene that the canvas shows
const float VIEW = 1.25;
vec4 project(vec3 at) {
  float cy = cos(turn.x), sy = sin(turn.x), cx = cos(turn.y), sx = sin(turn.y);
  at.y += 0.25;
  at = vec3(at.x * cy + at.z * sy, at.y, at.z * cy - at.x * sy);
  at = vec3(at.x, at.y * cx - at.z * sx, at.z * cx + at.y * sx);
  at.y -= 0.25;
  float w = (EYE - at.z) / EYE;
  return vec4(at.xy / VIEW, -at.z * 0.3 * w, w);
}
// Below 0 inside of the squircle, in the space of the canvas
float frame(vec2 at) {
  at = abs((at * VIEW - vec2(0.0, -0.1)) / 0.92);
  return pow(pow(at.x, 4.6) + pow(at.y, 4.6), 1.0 / 4.6) - 1.0;
}`

/** `corner` is [u, v, depth]. */
const PERSON_VERTEX = `${COMMON}
attribute vec3 corner;
varying vec2 uv;
varying vec2 screen;
void main() {
  uv = corner.xy;
  // The person is a little larger than in the photo, from the lower edge on
  vec2 place = vec2(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0);
  place = vec2(place.x, place.y + 1.0) * 1.14 - vec2(0.0, 1.14);
  gl_Position = project(vec3(place, (corner.z - 0.5) * 0.3));
  screen = gl_Position.xy / gl_Position.w;
}`
const PERSON_FRAGMENT = `${COMMON}
varying vec2 uv;
varying vec2 screen;
uniform sampler2D photo;
uniform sampler2D depth;
uniform sampler2D relief;
uniform vec2 light;
float at(float x, float y) { return texture2D(relief, uv + vec2(x, y) * 0.012).r; }
void main() {
  float shape = smoothstep(0.1, 0.24, texture2D(depth, uv).r);
  // Only the upper half comes out of the frame
  float inside = max(1.0 - smoothstep(-0.008, 0.008, frame(screen)), smoothstep(0.0, 0.06, screen.y));
  float alpha = shape * inside;
  if (alpha < 0.02) discard;
  vec3 normal = normalize(vec3(at(-1.0, 0.0) - at(1.0, 0.0), at(0.0, 1.0) - at(0.0, -1.0), 0.2));
  vec3 sun = normalize(vec3(light.x, light.y + 0.35, 0.9));
  float shade = mix(0.78, 1.14, clamp(dot(normal, sun), 0.0, 1.0));
  gl_FragColor = vec4(texture2D(photo, uv).rgb * shade * alpha, alpha);
}`

const BACK_VERTEX = `${COMMON}
attribute vec3 corner;
varying vec2 uv;
varying vec2 screen;
void main() {
  uv = corner.xy;
  vec2 place = vec2(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0);
  gl_Position = project(vec3(place * 2.1, -1.3));
  screen = gl_Position.xy / gl_Position.w;
}`
const BACK_FRAGMENT = `${COMMON}
varying vec2 uv;
varying vec2 screen;
uniform sampler2D back;
uniform sampler2D shadow;
uniform vec2 light;
void main() {
  float alpha = 1.0 - smoothstep(-0.008, 0.008, frame(screen));
  // The shadow of the person falls away from the light
  vec2 place = (screen * VIEW + vec2(0.0, 1.14)) / 1.14 - vec2(0.0, 1.0);
  float dark = texture2D(shadow, vec2(place.x, -place.y) * 0.5 + 0.5 + light * vec2(0.07, -0.05)).r;
  // The edge of the opening is dark, so the room looks deep
  float edge = smoothstep(-0.22, 0.0, frame(screen));
  vec3 color = texture2D(back, uv).rgb * (1.0 - 0.5 * dark) * (1.0 - 0.35 * edge);
  gl_FragColor = vec4(color * alpha, alpha);
}`

const loadImage = src =>
  new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = reject
    image.src = src
  })

const createPicture = (size, draw) => {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const context = canvas.getContext('2d', { willReadFrequently: true })
  context.imageSmoothingQuality = 'high'
  draw(context)
  return canvas
}

/** Fills the transparent parts of a picture with the colours around them. */
const fill = (picture, size, blur = 0) =>
  createPicture(size, context => {
    const steps = []
    for (let small = 2; small < size; small *= 2) steps.push(small)
    // From very soft to sharp: each step covers the softer one where it knows the colour
    for (const small of steps) {
      const step = createPicture(small, own => own.drawImage(picture, 0, 0, small, small))
      for (let i = 0; i < 3; i++) context.drawImage(step, 0, 0, size, size)
    }
    context.filter = blur ? `blur(${blur}px)` : 'none'
    context.drawImage(picture, 0, 0, size, size)
  })

/**
 * The photo without the person, the soft shape of the person, the depth of each corner of the grid, and the soft
 * depth for the light, which has no step at the edge of the person.
 */
function prepare(photo, map) {
  const { data } = createPicture(SIZE, own => own.drawImage(map, 0, 0, SIZE, SIZE))
    .getContext('2d')
    .getImageData(0, 0, SIZE, SIZE)
  /** A picture without the person, or only with the person. */
  const cut = (source, isPerson) =>
    createPicture(SIZE, context => {
      context.drawImage(source, 0, 0, SIZE, SIZE)
      const pixels = context.getImageData(0, 0, SIZE, SIZE)
      for (let i = 0; i < data.length; i += 4)
        if (data[i] > (isPerson ? LEAST_DEPTH : 6) !== isPerson) pixels.data[i + 3] = 0
      context.putImageData(pixels, 0, 0)
    })
  const person = cut(map, true)
  const depths = fill(person, GRID + 1)
    .getContext('2d')
    .getImageData(0, 0, GRID + 1, GRID + 1).data
  const corners = new Float32Array((GRID + 1) ** 2 * 3)
  for (let i = 0; i < (GRID + 1) ** 2; i++)
    corners.set(
      [(i % (GRID + 1)) / GRID, Math.floor(i / (GRID + 1)) / GRID, depths[i * 4] / 255],
      i * 3
    )
  return {
    corners,
    relief: fill(person, RELIEF),
    back: fill(cut(photo, false), SIZE / 2, 2),
    shadow: createPicture(64, context => {
      context.fillRect(0, 0, 64, 64)
      context.filter = 'blur(3px) grayscale(1) brightness(3)'
      context.drawImage(map, 0, 0, 64, 64)
    })
  }
}

/** Two triangles for each square of the grid. */
function createIndex() {
  const index = new Uint16Array(GRID * GRID * 6)
  for (let i = 0; i < GRID * GRID; i++) {
    const at = i + Math.floor(i / GRID)
    const below = at + GRID + 1
    index.set([at, below, at + 1, at + 1, below, below + 1], i * 6)
  }
  return index
}

function createProgram(gl, vertex, fragment) {
  const program = gl.createProgram()
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment]
  ]) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
  }
  // Both programs read the corners from the same place
  gl.bindAttribLocation(program, 0, 'corner')
  gl.linkProgram(program)
  return program
}

/** Returns draw(x, y), with the place of the pointer from -1 to 1. */
function createScene(gl, photo, map) {
  const { corners, relief, back, shadow } = prepare(photo, map)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, corners, gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0)
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, createIndex(), gl.STATIC_DRAW)

  const pictures = { photo, depth: map, relief, back, shadow }
  Object.values(pictures).forEach((picture, unit) => {
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  })
  const layers = [
    [BACK_VERTEX, BACK_FRAGMENT],
    [PERSON_VERTEX, PERSON_FRAGMENT]
  ].map(sources => {
    const program = createProgram(gl, ...sources)
    gl.useProgram(program)
    Object.keys(pictures).forEach((name, unit) =>
      gl.uniform1i(gl.getUniformLocation(program, name), unit)
    )
    return {
      program,
      turn: gl.getUniformLocation(program, 'turn'),
      light: gl.getUniformLocation(program, 'light')
    }
  })
  gl.enable(gl.DEPTH_TEST)
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)

  return (x, y) => {
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    for (const { program, turn, light } of layers) {
      gl.useProgram(program)
      gl.uniform2f(turn, x * YAW, y * PITCH)
      gl.uniform2f(light, x, -y)
      gl.drawElements(gl.TRIANGLES, GRID * GRID * 6, gl.UNSIGNED_SHORT, 0)
      // The person is always in front of the background
      gl.clear(gl.DEPTH_BUFFER_BIT)
    }
  }
}

const clamp = value => Math.min(1, Math.max(-1, value))

/** A photo that turns in 3D with the mouse, from its depth map. It draws only while `active`. */
export const DepthAvatar = ({ image, depth, active, className = '' }) => {
  const canvasRef = useRef(null)
  const drawRef = useRef(null)

  // Set up WebGL once
  useEffect(() => {
    const gl = canvasRef.current.getContext('webgl', { antialias: true })
    if (!gl) return
    let isGone = false
    Promise.all([loadImage(image), loadImage(depth)])
      .then(pictures => {
        if (isGone) return
        drawRef.current = createScene(gl, ...pictures)
        drawRef.current(0, 0)
      })
      // Without the pictures the menu still works
      .catch(() => {})
    return () => {
      isGone = true
      drawRef.current = null
    }
  }, [image, depth])

  // Turn with the pointer and sway a little on its own, only while the drawer is open
  useEffect(() => {
    if (!active) return
    const sway = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 0.4
    const target = { x: 0, y: 0 }
    const current = { x: 0, y: 0 }
    let frame

    const onPointerMove = event => {
      const { left, top, width, height } = canvasRef.current.getBoundingClientRect()
      target.x = clamp((event.clientX - left - width / 2) / (window.innerWidth * 0.4))
      target.y = clamp((event.clientY - top - height / 2) / (window.innerHeight * 0.5))
    }
    window.addEventListener('pointermove', onPointerMove)

    const tick = time => {
      const goalX = clamp(target.x + Math.sin(time / 1100) * sway)
      const goalY = clamp(target.y + Math.cos(time / 1500) * sway * 0.6)
      current.x += (goalX - current.x) * 0.08
      current.y += (goalY - current.y) * 0.08
      drawRef.current?.(current.x, current.y)
      canvasRef.current.style.transform = `perspective(700px) rotateY(${
        current.x * TILT
      }deg) rotateX(${-current.y * TILT}deg)`
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)

    return () => {
      window.removeEventListener('pointermove', onPointerMove)
      cancelAnimationFrame(frame)
    }
  }, [active])

  return (
    <div className={className}>
      <canvas
        ref={canvasRef}
        width={640}
        height={640}
        role="img"
        aria-label="Jafar Rezaei"
        className="h-full w-full drop-shadow-[0_14px_14px_rgba(0,0,0,0.35)]"
      />
    </div>
  )
}
