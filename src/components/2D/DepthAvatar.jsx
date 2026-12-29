import { useEffect, useRef } from 'react'

const VERTEX = `
attribute vec2 p;
varying vec2 uv;
void main() {
  uv = vec2(p.x, -p.y) * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}`

// Near pixels (bright in the depth map) move more than far ones, which gives the parallax.
const FRAGMENT = `
precision mediump float;
varying vec2 uv;
uniform sampler2D image;
uniform sampler2D depth;
uniform vec2 shift;
// A soft depth map keeps the sharp edges (ear, cap) from stretching into lines
float softDepth(vec2 at) {
  float sum = 0.0;
  for (int x = -2; x <= 2; x++) {
    for (int y = -2; y <= 2; y++) {
      sum += texture2D(depth, at + vec2(float(x), float(y)) * 0.006).r;
    }
  }
  return sum / 25.0 - 0.5;
}
void main() {
  vec2 zoomed = (uv - 0.5) / 1.12 + 0.5;
  // Read the depth where the pixel lands, twice, so the edges of near parts do not tear
  vec2 at = zoomed - shift * softDepth(zoomed);
  at = zoomed - shift * softDepth(at);
  gl_FragColor = texture2D(image, clamp(at, 0.0, 1.0));
}`

const loadImage = src =>
  new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = reject
    image.src = src
  })

const SQUIRCLE =
  'M100,200c43.8,0,68.2,0,84.1-15.9C200,168.2,200,143.8,200,100s0-68.2-15.9-84.1C168.2,0,143.8,0,100,0S31.8,0,15.9,15.9C0,31.8,0,56.2,0,100s0,68.2,15.9,84.1C31.8,200,56.2,200,100,200z'

/** A photo that moves in 3D with the mouse, using a depth map. It draws only while `active`. */
export const DepthAvatar = ({ image, depth, active, className = '' }) => {
  const canvasRef = useRef(null)
  const stateRef = useRef(null)

  // Set up WebGL once
  useEffect(() => {
    const canvas = canvasRef.current
    const gl = canvas.getContext('webgl', { antialias: true, premultipliedAlpha: false })
    if (!gl) return
    let cancelled = false

    const compile = (type, source) => {
      const shader = gl.createShader(type)
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      return shader
    }
    const program = gl.createProgram()
    gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX))
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT))
    gl.linkProgram(program)
    gl.useProgram(program)

    const buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    const position = gl.getAttribLocation(program, 'p')
    gl.enableVertexAttribArray(position)
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0)

    const makeTexture = (unit, source) => {
      const texture = gl.createTexture()
      gl.activeTexture(gl.TEXTURE0 + unit)
      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    }

    const shiftLocation = gl.getUniformLocation(program, 'shift')
    const draw = (x, y) => {
      gl.uniform2f(shiftLocation, x, y)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    }

    Promise.all([loadImage(image), loadImage(depth)]).then(([photo, map]) => {
      if (cancelled) return
      makeTexture(0, photo)
      makeTexture(1, map)
      gl.uniform1i(gl.getUniformLocation(program, 'image'), 0)
      gl.uniform1i(gl.getUniformLocation(program, 'depth'), 1)
      stateRef.current = { draw }
      draw(0, 0)
    })

    return () => {
      cancelled = true
      stateRef.current = null
    }
  }, [image, depth])

  // Move with the pointer and sway a little on its own, only while the drawer is open
  useEffect(() => {
    if (!active) return
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const target = { x: 0, y: 0 }
    const current = { x: 0, y: 0 }
    let frame

    const onPointerMove = event => {
      target.x = (event.clientX / window.innerWidth) * 2 - 1
      target.y = (event.clientY / window.innerHeight) * 2 - 1
    }
    window.addEventListener('pointermove', onPointerMove)

    const tick = time => {
      const sway = reduceMotion ? 0 : 0.25
      const goalX = target.x + Math.sin(time / 1400) * sway
      const goalY = target.y + Math.cos(time / 1800) * sway
      current.x += (goalX - current.x) * 0.08
      current.y += (goalY - current.y) * 0.08
      stateRef.current?.draw(current.x * 0.035, current.y * 0.035)
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)

    return () => {
      window.removeEventListener('pointermove', onPointerMove)
      cancelAnimationFrame(frame)
    }
  }, [active])

  return (
    <>
      <svg width="0" height="0" className="absolute" aria-hidden="true">
        <clipPath id="depth-avatar-clip" clipPathUnits="objectBoundingBox">
          <path d={SQUIRCLE} transform="scale(0.005)" />
        </clipPath>
      </svg>
      <canvas
        ref={canvasRef}
        width={512}
        height={512}
        role="img"
        aria-label="Jafar Rezaei"
        style={{ clipPath: 'url(#depth-avatar-clip)' }}
        className={className}
      />
    </>
  )
}
