import { useMemo } from 'react'
import { BufferGeometry, CanvasTexture, Float32BufferAttribute } from 'three'
import { isTouchDevice } from '@/loading'
import { frame, getCity, heightAt } from '../ride/map'
import { CELL, createCells } from '../ride/grid'
import { groundMap, useCityMaterials } from './materials'
import { createMap, fill, fillAll, paintBridges, paintStreets, stroke, tramLines } from './painter'

/** Pixels for a metre of the picture that says what the ground is. */
const SCALE = isTouchDevice ? 2 : 4
const [HALF_A, HALF_B] = frame.half.map(value => value + frame.margin)
/** Width of the bed of a tram track. */
const BED = 2.9

/**
 * Picture of the ground. Red is asphalt, green is a street of bricks, blue is a red lane for bikes, and black is
 * pavement. Water has an alpha of 0, and a bridge above it 0.6.
 */
function paintGround() {
  const { water } = getCity()
  const [canvas, pen] = createMap(SCALE, frame.margin)
  fillAll(pen, '#000')
  paintBridges(pen, '#0f0')
  const asphalt = '#f00'
  paintStreets(pen, {
    street: '#0f0',
    footway: '#000',
    path: '#000',
    cycleway: '#00f',
    primary: asphalt,
    secondary: asphalt,
    tertiary: asphalt,
    tertiary_link: asphalt,
    busway: asphalt
  })
  for (const { points } of tramLines()) stroke(pen, points, asphalt, BED)

  const [holes, holePen] = createMap(SCALE, frame.margin)
  fillAll(holePen, '#000')
  holePen.globalCompositeOperation = 'destination-out'
  fill(holePen, water, '#000')
  holePen.globalCompositeOperation = 'source-over'
  paintBridges(holePen, 'rgba(0, 0, 0, 0.6)')
  pen.setTransform(1, 0, 0, 1, 0, 0)
  pen.globalCompositeOperation = 'destination-in'
  pen.drawImage(holes, 0, 0)
  holes.width = holes.height = 0

  const texture = new CanvasTexture(canvas)
  texture.flipY = false
  texture.anisotropy = 8
  return texture
}

/** Corners of a triangle list to a geometry. Texture coordinates are in metres, as for all materials of the city. */
function toGeometry(points, isBridge) {
  const count = points.length / 3
  const uvs = Array.from({ length: count }, (_, i) => [points[i * 3], -points[i * 3 + 2]]).flat()
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3))
  geometry.setAttribute(
    'normal',
    new Float32BufferAttribute(
      points.map((_, i) => (i % 3 === 1 ? 1 : 0)),
      3
    )
  )
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2))
  geometry.setAttribute('aBridge', new Float32BufferAttribute(new Array(count).fill(isBridge), 1))
  return geometry
}

/** Two triangles between four corners [a, b] of the frame, from the left behind to the right in front. */
function addSquare(points, [a0, a1], [b0, b1], toHeight) {
  const corner = (a, b) => {
    const [x, z] = frame.fromFrame(a, b)
    return [x, toHeight(x, z), z]
  }
  const [p, q, r, s] = [corner(a0, b1), corner(a1, b1), corner(a1, b0), corner(a0, b0)]
  points.push(...p, ...q, ...r, ...p, ...r, ...s)
}

/** The flat ground lies a little lower than the slopes of the bridges. */
const LOW = -0.01
/** Size of the squares of the slopes, in cells. */
const STEP = 2

function buildGround() {
  const flat = []
  addSquare(flat, [-HALF_A, HALF_A], [-HALF_B, HALF_B], () => LOW)
  const { heights } = getCity()
  const { width, height } = createCells(frame)
  const slopes = []
  const isRaised = (i, j) =>
    [0, STEP].some(m => [0, STEP].some(n => heights[(j + n) * width + i + m] > 0))
  for (let j = 0; j < height - STEP; j += STEP)
    for (let i = 0; i < width - STEP; i += STEP)
      if (isRaised(i, j))
        addSquare(
          slopes,
          [i, i + STEP].map(value => value * CELL - HALF_A),
          [j, j + STEP].map(value => value * CELL - HALF_B),
          heightAt
        )
  return [toGeometry(flat, 0), toGeometry(slopes, 1)]
}

/** The streets, the pavements and the slopes of the bridges. Each material shows its own part of the picture. */
export function Ground() {
  const materials = useCityMaterials()
  const parts = useMemo(buildGround, [])
  useMemo(() => {
    groundMap.value = paintGround()
  }, [])
  return ['street', 'pavement', 'asphalt'].flatMap(name =>
    parts.map((geometry, i) => (
      <mesh key={`${name}${i}`} geometry={geometry} material={materials[name]} receiveShadow />
    ))
  )
}
