import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  Color,
  ExtrudeGeometry,
  InstancedBufferAttribute,
  MathUtils,
  Object3D,
  Shape,
  Vector2
} from 'three'
import { bike, journey, shared } from './ride/journey'
import { heightAt, isFree, routeTo, STOPS, stopAt } from './ride/map'

/** Seconds without a move before the directions appear. */
const WAIT = 3
/** Seconds that the arrows stay after the bike starts, so the visitor can follow them. */
const STAY = 2.5
/** Height of the arrows above the street. They look like paint on it. */
const FLOAT = 0.025
const THICKNESS = 0.012
/** Metres of the way that have arrows, and metres between two arrows. */
const LENGTH = 46
const GAP = 1.5
const PER_STOP = Math.floor(LENGTH / GAP)
const NAMES = Object.keys(STOPS)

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

/** Largest radius of a turn of the arrows, in metres. */
const CURVE = 5.5

/** The way with round turns: each corner becomes a soft curve, as a cyclist rides it. */
function roundCorners(route) {
  if (route.length < 3) return route
  const points = [route[0]]
  for (let i = 1; i < route.length - 1; i++) {
    const [before, corner, after] = [route[i - 1], route[i], route[i + 1]]
    const [inLength, outLength] = [
      Math.hypot(corner[0] - before[0], corner[1] - before[1]),
      Math.hypot(after[0] - corner[0], after[1] - corner[1])
    ]
    // Half of each side at most, so two turns never overlap
    const radius = Math.min(CURVE, inLength / 2, outLength / 2)
    const start = corner.map((value, k) => value + ((before[k] - value) * radius) / inLength)
    const end = corner.map((value, k) => value + ((after[k] - value) * radius) / outLength)
    for (let step = 0; step <= 12; step++) {
      const t = step / 12
      points.push(
        [0, 1].map(k => (1 - t) ** 2 * start[k] + 2 * (1 - t) * t * corner[k] + t * t * end[k])
      )
    }
  }
  points.push(route[route.length - 1])
  return points
}

/** Points on the way, one for each arrow: [x, z, direction]. `side` keeps the three ways apart. */
function placeArrows(route, side) {
  const way = roundCorners(route)
  const places = []
  let next = 2.6
  let passed = 0
  for (let i = 1; i < way.length; i++) {
    const [[x0, z0], [x1, z1]] = [way[i - 1], way[i]]
    const length = Math.hypot(x1 - x0, z1 - z0)
    if (length < 1e-6) continue
    const [dx, dz] = [(x1 - x0) / length, (z1 - z0) / length]
    for (; next < passed + length && places.length < PER_STOP; next += GAP) {
      const t = next - passed
      places.push([x0 + dx * t + dz * side, z0 + dz * t - dx * side, Math.atan2(dx, dz)])
    }
    passed += length
  }
  return places
}

const dummy = new Object3D()

/**
 * Directions for a visitor who stands still: arrows on the street to each stop.
 * They appear after three seconds, and go away a little after the bike moves.
 */
export function Guide() {
  const arrows = useRef()
  const state = useMemo(() => ({ idle: 0, arrows: 0, moving: 0, isShown: false }), [])
  const uniforms = useMemo(() => ({ uAmount: { value: 0 }, uTime: shared.uTime }), [])
  const geometry = useMemo(createArrow, [])

  function show() {
    const near = stopAt(bike.x, bike.z)
    const { aShow } = geometry.attributes
    const color = new Color()
    NAMES.forEach((name, n) => {
      const isNear = name === near
      const route = routeTo(name, bike.x, bike.z)
      const places = isNear ? [] : placeArrows(route, (n - (NAMES.length - 1) / 2) * 0.7)
      for (let i = 0; i < PER_STOP; i++) {
        const index = n * PER_STOP + i
        const place = places[i]
        // Arrows that would lie in a wall or in the water are left out
        const isVisible = place && isFree(place[0], place[1])
        aShow.array[index] = isVisible ? i + 1 : 0
        if (isVisible) {
          const [x, z, turn] = place
          // On a bridge the arrows lie on the slope
          const [dx, dz] = [Math.sin(turn) * 0.4, Math.cos(turn) * 0.4]
          const rise = heightAt(x + dx, z + dz) - heightAt(x - dx, z - dz)
          dummy.position.set(x, heightAt(x, z) + FLOAT, z)
          dummy.rotation.set(-Math.atan2(rise, 0.8), turn, 0, 'YXZ')
        } else dummy.position.set(0, -50, 0)
        dummy.updateMatrix()
        arrows.current.setMatrixAt(index, dummy.matrix)
        arrows.current.setColorAt(index, color.set(STOPS[name].color))
      }
    })
    aShow.needsUpdate = true
    arrows.current.instanceMatrix.needsUpdate = true
    arrows.current.instanceColor.needsUpdate = true
  }

  useFrame((_, delta) => {
    const step = Math.min(delta, 0.1)
    const isWaiting =
      journey.phase === 'ride' &&
      !journey.isBlocked &&
      !journey.travel &&
      Math.abs(bike.speed) < 0.15
    state.idle = isWaiting ? state.idle + step : 0
    const isShown = state.idle > WAIT
    if (isShown && !state.isShown) show()
    state.isShown = isShown
    state.moving = isShown ? 0 : state.moving + step
    if (journey.travel || journey.phase !== 'ride') state.arrows = 0
    else if (isShown || state.moving > STAY)
      state.arrows = MathUtils.damp(state.arrows, isShown ? 1 : 0, 3.5, step)
    uniforms.uAmount.value = state.arrows
    arrows.current.visible = state.arrows > 0.01
  })

  return (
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
              vAlpha = step(0.5, aShow) * isOut * (0.42 + 0.2 * wave) * smoothstep(${PER_STOP}.0, ${
                PER_STOP - 10
              }.0, aShow);
              vTint = mix(vTint, vec3(0.8), 0.45);
              // The sides are darker than the top
              vTint *= normal.y > 0.5 ? 1.0 : 0.55;
              vec3 p = position;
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
  )
}
