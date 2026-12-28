import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  CanvasTexture,
  Color,
  ExtrudeGeometry,
  InstancedBufferAttribute,
  MathUtils,
  Object3D,
  Shape,
  sRGBEncoding,
  Vector2,
  Vector3
} from 'three'
import { bike, journey, shared } from './ride/journey'
import { angleAt, bend, heightAt, isFree, routeTo, STOPS, stopAt, unbend, wrap } from './ride/map'

/** Seconds without a move before the directions appear. */
const WAIT = 3
/** Thickness of an arrow in metres. */
const THICKNESS = 0.08
/** Metres of the way that have arrows, and metres between two arrows. */
const LENGTH = 46
const GAP = 1.5
const PER_STOP = Math.floor(LENGTH / GAP)
const NAMES = Object.keys(STOPS)
const [WIDTH, HEIGHT] = [768, 176]
const BOARD = [1.5, (1.5 * HEIGHT) / WIDTH]

/** Arrow head above the street that points to +z. */
function createArrow() {
  const outline = new Shape(
    [
      [0, 0.42],
      [0.36, -0.06],
      [0.36, -0.36],
      [0, 0.1],
      [-0.36, -0.36],
      [-0.36, -0.06]
    ].map(point => new Vector2(...point))
  )
  const geometry = new ExtrudeGeometry(outline, { depth: THICKNESS, bevelEnabled: false })
  geometry.rotateX(Math.PI / 2).translate(0, THICKNESS, 0)
  geometry.setAttribute(
    'aShow',
    new InstancedBufferAttribute(new Float32Array(NAMES.length * PER_STOP), 1)
  )
  return geometry
}

/** Points on the way, one for each arrow: [u, v, direction]. `side` keeps the three ways apart. */
function placeArrows(route, side) {
  const places = []
  let next = 2.6
  let passed = 0
  for (let i = 1; i < route.length; i++) {
    const [[u0, v0], [u1, v1]] = [route[i - 1], route[i]]
    const length = Math.hypot(u1 - u0, v1 - v0)
    const [du, dv] = [(u1 - u0) / length, (v1 - v0) / length]
    for (; next < passed + length && places.length < PER_STOP; next += GAP) {
      const t = next - passed
      places.push([u0 + du * t + dv * side, v0 + dv * t - du * side, Math.atan2(du, dv)])
    }
    passed += length
  }
  return places
}

const lengthOf = route =>
  route.slice(1).reduce((sum, [u, v], i) => sum + Math.hypot(u - route[i][0], v - route[i][1]), 0)

/** Board with an arrow, the name of the stop and the distance. `turn` is 0 for straight ahead. */
function drawBoard(context, { label, color }, turn, distance) {
  context.clearRect(0, 0, WIDTH, HEIGHT)
  context.fillStyle = color
  context.beginPath()
  context.roundRect(4, 4, WIDTH - 8, HEIGHT - 8, 34)
  context.fill()
  context.lineWidth = 8
  context.strokeStyle = '#ffffff'
  context.beginPath()
  context.roundRect(14, 14, WIDTH - 28, HEIGHT - 28, 26)
  context.stroke()
  context.save()
  context.translate(100, HEIGHT / 2)
  context.rotate(turn)
  context.lineWidth = 20
  context.lineCap = context.lineJoin = 'round'
  context.beginPath()
  context.moveTo(0, 44)
  context.lineTo(0, -40)
  context.moveTo(-36, -6)
  context.lineTo(0, -44)
  context.lineTo(36, -6)
  context.stroke()
  context.restore()
  context.fillStyle = '#ffffff'
  context.textBaseline = 'middle'
  context.font = '700 76px Inter, Arial, sans-serif'
  context.fillText(label, 180, HEIGHT / 2 + 4)
  context.textAlign = 'right'
  context.font = '500 58px Inter, Arial, sans-serif'
  context.fillText(`${Math.round(distance)} m`, WIDTH - 46, HEIGHT / 2 + 4)
  context.textAlign = 'left'
}

const dummy = new Object3D()
const forward = new Vector3()

/**
 * Directions for a visitor who stands still: a signpost in front of the bike and arrows on the street to each stop.
 * They come out of the ground after three seconds and go away when the bike moves.
 */
export function Guide() {
  const arrows = useRef()
  const post = useRef()
  const boards = useRef([])
  const state = useMemo(() => ({ idle: 0, amount: 0, isShown: false, places: [] }), [])
  const uniforms = useMemo(() => ({ uAmount: { value: 0 }, uTime: shared.uTime }), [])
  const geometry = useMemo(createArrow, [])
  const labels = useMemo(
    () =>
      NAMES.map(() => {
        const canvas = document.createElement('canvas')
        canvas.width = WIDTH
        canvas.height = HEIGHT
        const texture = new CanvasTexture(canvas)
        texture.encoding = sRGBEncoding
        texture.anisotropy = 8
        return { context: canvas.getContext('2d'), texture }
      }),
    []
  )

  function show(camera) {
    const near = stopAt(bike.u, bike.v)
    const { aShow } = geometry.attributes
    const color = new Color()
    let row = 0
    NAMES.forEach((name, n) => {
      const isNear = name === near
      boards.current[n].visible = !isNear
      const route = routeTo(name, bike.u, bike.v)
      const places = isNear ? [] : placeArrows(route, (n - 1) * 0.85)
      for (let i = 0; i < PER_STOP; i++) {
        const index = n * PER_STOP + i
        const place = places[i]
        // Arrows that would lie in a wall or in the water are left out
        const isVisible = place && isFree(place[0], place[1])
        aShow.array[index] = isVisible ? i + 1 : 0
        if (isVisible) {
          const [u, v, turn] = place
          const [x, z] = bend(u, v)
          // On a bridge the arrows lie on the slope
          const [du, dv] = [Math.sin(turn) * 0.4, Math.cos(turn) * 0.4]
          const rise = heightAt(u + du, v + dv) - heightAt(u - du, v - dv)
          dummy.position.set(x, heightAt(u, v) + 0.06, z)
          dummy.rotation.set(-Math.atan2(rise, 0.8), turn + angleAt(u), 0, 'YXZ')
        } else dummy.position.set(0, -50, 0)
        dummy.updateMatrix()
        arrows.current.setMatrixAt(index, dummy.matrix)
        arrows.current.setColorAt(index, color.set(STOPS[name].color))
      }
      if (isNear) return
      const [[u0, v0], [u1, v1]] = route
      const turn = wrap(Math.atan2(u1 - u0, v1 - v0) - (bike.heading - angleAt(bike.u)))
      drawBoard(labels[n].context, STOPS[name], -turn, lengthOf(route))
      labels[n].texture.needsUpdate = true
      boards.current[n].position.y = 1.72 - row++ * (BOARD[1] + 0.05)
    })
    aShow.needsUpdate = true
    arrows.current.instanceMatrix.needsUpdate = true
    arrows.current.instanceColor.needsUpdate = true

    // The post stands where the visitor looks, a little to the left. At a wall it comes closer.
    camera.getWorldDirection(forward)
    const angle = Math.atan2(forward.x, forward.z) + 0.13
    let away = 4.6
    let [x, z] = [0, 0]
    do {
      ;[x, z] = [
        camera.position.x + Math.sin(angle) * away,
        camera.position.z + Math.cos(angle) * away
      ]
      away -= 0.3
    } while (away > 2.6 && !isFree(...unbend(x, z)))
    post.current.position.set(x, heightAt(...unbend(x, z)), z)
    post.current.rotation.y = Math.atan2(camera.position.x - x, camera.position.z - z)
  }

  useFrame(({ camera }, delta) => {
    const step = Math.min(delta, 0.1)
    const isWaiting =
      journey.phase === 'ride' &&
      !journey.isBlocked &&
      !journey.travel &&
      Math.abs(bike.speed) < 0.15
    state.idle = isWaiting ? state.idle + step : 0
    const isShown = state.idle > WAIT
    if (isShown && !state.isShown) show(camera)
    state.isShown = isShown
    state.amount = journey.travel
      ? 0
      : MathUtils.damp(state.amount, isShown ? 1 : 0, isShown ? 3.5 : 7, step)
    const { amount } = state
    uniforms.uAmount.value = amount
    arrows.current.visible = post.current.visible = amount > 0.01
    // The post grows a little too far and comes back
    post.current.scale.setScalar(Math.max(0.001, amount * (1 + 0.35 * Math.sin(amount * Math.PI))))
  })

  return (
    <>
      <instancedMesh
        ref={arrows}
        args={[geometry, undefined, NAMES.length * PER_STOP]}
        frustumCulled={false}
      >
        <shaderMaterial
          transparent
          uniforms={uniforms}
          vertexShader={`
            attribute float aShow;
            uniform float uAmount, uTime;
            varying vec3 vTint;
            varying float vAlpha;
            void main() {
              vTint = instanceColor;
              // A wave of light runs along the way
              float wave = pow(0.5 + 0.5 * cos(aShow * 0.55 - uTime * 5.0), 3.0);
              float isOut = smoothstep(aShow - 4.0, aShow, uAmount * ${(PER_STOP + 5).toFixed(1)});
              vAlpha = step(0.5, aShow) * isOut * (0.86 + 0.14 * wave) * smoothstep(${PER_STOP}.0, ${
                PER_STOP - 10
              }.0, aShow);
              vTint = mix(vTint, vec3(1.0), 0.22 * wave);
              // The sides are darker than the top
              vTint *= normal.y > 0.5 ? 1.0 : 0.55;
              vec3 p = position * (1.0 + 0.18 * wave);
              p.y += 0.05 * wave;
              gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0);
            }
          `}
          fragmentShader={`
            varying vec3 vTint;
            varying float vAlpha;
            void main() {
              if (vAlpha < 0.01) discard;
              gl_FragColor = vec4(vTint, vAlpha);
              #include <encodings_fragment>
            }
          `}
        />
      </instancedMesh>
      <group ref={post} visible={false}>
        <mesh position={[0, 0.98, -0.03]} castShadow>
          <cylinderGeometry args={[0.035, 0.045, 1.96, 12]} />
          <meshStandardMaterial color="#23282d" roughness={0.4} metalness={0.5} />
        </mesh>
        {labels.map(({ texture }, n) => (
          <mesh key={NAMES[n]} ref={item => (boards.current[n] = item)} position-z={0.05}>
            <planeGeometry args={BOARD} />
            <meshBasicMaterial map={texture} transparent toneMapped={false} />
          </mesh>
        ))}
      </group>
    </>
  )
}
