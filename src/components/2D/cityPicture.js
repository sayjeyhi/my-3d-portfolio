import { isTouchDevice } from '@/loading'
import { frame, getCity, isFree, isWalkable } from '@/components/3D/ride/map'
import {
  createMap,
  fill,
  fillAll,
  paintBridges,
  paintStreets,
  stroke,
  tramLines
} from '@/components/3D/city/painter'

const SCALE = isTouchDevice ? 2 : 3
const COLORS = {
  ground: '#dcd8cf',
  water: '#7fb2d1',
  building: '#b9a797',
  street: '#ffffff',
  footway: '#ece8df',
  path: '#ece8df',
  cycleway: '#e9b8ae'
}
/** Pixels for a metre and colours of the city around the ride. */
const AROUND_SCALE = 1.5
const AROUND = {
  ground: '#d6cbc0',
  water: '#a9cadd',
  park: '#c3d0a8',
  street: '#f4f0ea',
  track: '#b3a89d'
}

/** Colour of the dashes on a street where the ride does not go, and their size and distance in metres. */
const CLOSED = '#e0322b'
const [DASH_LENGTH, DASH_WIDTH, DASH_GAP] = [7.5, 2.6, 8]
/** Metres around the ride that the picture shows with all details. */
const SHARP = 12

/** Red dashes over the streets behind the fences. */
function paintClosed(pen) {
  const done = []
  const isNearRide = (x, z) =>
    [0, 1, 2, 3, 4, 5, 6, 7].some(k =>
      [2, 4].some(away =>
        isFree(x + Math.sin((k * Math.PI) / 4) * away, z + Math.cos((k * Math.PI) / 4) * away)
      )
    )
  pen.strokeStyle = CLOSED
  pen.lineWidth = DASH_WIDTH
  pen.lineCap = 'butt'
  pen.beginPath()
  const addDashes = (ax, az, bx, bz) => {
    const length = Math.hypot(bx - ax, bz - az)
    const [dx, dz] = [(bx - ax) / length, (bz - az) / length]
    for (let at = 0; at < length; at += 1) {
      const [x, z] = [ax + dx * at, az + dz * at]
      if (!isWalkable(x, z) || isFree(x, z) || isNearRide(x, z)) continue
      if (done.some(([otherX, otherZ]) => Math.hypot(otherX - x, otherZ - z) < DASH_GAP)) continue
      done.push([x, z])
      const [sideX, sideZ] = [(-dz * DASH_LENGTH) / 2, (dx * DASH_LENGTH) / 2]
      pen.moveTo(x - sideX, z - sideZ)
      pen.lineTo(x + sideX, z + sideZ)
    }
  }
  for (const { kind, area, points } of getCity().ways)
    if (kind !== 'tram' && !area)
      for (let i = 0; i + 3 < points.length; i += 2) addDashes(...points.slice(i, i + 4))
  pen.stroke()
  pen.lineCap = 'round'
}

/** Makes the four sides of a picture transparent: from full at `from` metres inside of its edge to nothing at `to`. */
function fadeSides(canvas, from, to) {
  const pen = canvas.getContext('2d')
  const { width, height } = canvas
  pen.setTransform(1, 0, 0, 1, 0, 0)
  pen.globalCompositeOperation = 'destination-in'
  for (const [size, end] of [
    [width, [width, 0]],
    [height, [0, height]]
  ]) {
    const shade = pen.createLinearGradient(0, 0, ...end)
    const [solid, clear] = [from, to].map(metres => (metres * SCALE) / size)
    for (const [place, alpha] of [
      [clear, 0],
      [solid, 1],
      [1 - solid, 1],
      [1 - clear, 0]
    ])
      shade.addColorStop(place, `rgba(0, 0, 0, ${alpha})`)
    pen.fillStyle = shade
    pen.fillRect(0, 0, width, height)
  }
  pen.globalCompositeOperation = 'source-over'
}

/** The wide city: only its water, parks, tracks and main streets, in light colours. */
function paintAround() {
  const { half, water, parks, tracks, streets } = getCity().around
  const [canvas, pen] = createMap(AROUND_SCALE, 0, half)
  fillAll(pen, AROUND.ground)
  fill(pen, parks, AROUND.park)
  fill(pen, water, AROUND.water)
  for (const points of tracks) stroke(pen, points, AROUND.track, 1.6)
  for (const points of streets) stroke(pen, points, AROUND.street, 7)
  return { canvas, half }
}

/** The part of the ride with all details. Its sides go over into the wide city. */
function paintRide() {
  const [canvas, pen] = createMap(SCALE, frame.margin)
  fillAll(pen, COLORS.ground)
  fill(pen, getCity().water, COLORS.water)
  paintBridges(pen, COLORS.ground)
  paintStreets(pen, COLORS)
  for (const { points } of tramLines()) {
    stroke(pen, points, '#9a9a9a', 1.75)
    stroke(pen, points, '#ffffff', 1.4)
  }
  fill(pen, getCity().footprints, COLORS.building)
  paintClosed(pen)
  fadeSides(canvas, frame.margin - SHARP, frame.margin - SHARP - 34)
  return { canvas, half: frame.half.map(value => value + frame.margin) }
}

let layers = null
/** Draws the city, when it is loaded. Both maps use it. The pen uses metres of the world. */
export function drawCity(pen) {
  if (!getCity()) return
  layers ??= [paintAround(), paintRide()]
  pen.save()
  pen.translate(...frame.center)
  pen.rotate(frame.turn)
  for (const { canvas, half } of layers)
    pen.drawImage(canvas, -half[0], -half[1], half[0] * 2, half[1] * 2)
  pen.restore()
}

/** A dot with a white edge. */
export function drawDot(pen, x, y, radius, color, edge) {
  pen.beginPath()
  pen.arc(x, y, radius, 0, Math.PI * 2)
  pen.fillStyle = color
  pen.fill()
  pen.lineWidth = edge
  pen.strokeStyle = '#fff'
  pen.stroke()
}

/** Moves a sign away from another one, to a distance of at least `gap`, so they do not cover each other. */
export function keepApart([x, y], [otherX, otherY], gap) {
  const [dx, dy] = [x - otherX, y - otherY]
  const away = Math.hypot(dx, dy)
  if (away >= gap) return [x, y]
  const [ux, uy] = away > 0.01 ? [dx / away, dy / away] : [0, 1]
  return [otherX + ux * gap, otherY + uy * gap]
}

/** The office: a gold star with its middle at (x, y). */
export function drawStar(pen, x, y, radius) {
  pen.beginPath()
  for (let i = 0; i < 10; i++) {
    const [turn, reach] = [(i * Math.PI) / 5, i % 2 ? radius * 0.45 : radius]
    pen.lineTo(x + Math.sin(turn) * reach, y - Math.cos(turn) * reach)
  }
  pen.closePath()
  pen.lineJoin = 'round'
  pen.lineWidth = radius / 2.2
  pen.strokeStyle = '#1c2125'
  pen.stroke()
  pen.fillStyle = '#ffc531'
  pen.fill()
}

/** The parked bike: a blue dot with two wheels and a frame. */
export function drawBikeSign(pen, x, y, radius) {
  drawDot(pen, x, y, radius, '#1f5fbf', radius / 6)
  const at = (dx, dy) => [x + dx * radius, y + dy * radius]
  pen.beginPath()
  for (const side of [-0.42, 0.42]) {
    const [wheelX, wheelY] = at(side, 0.2)
    pen.moveTo(wheelX + radius * 0.27, wheelY)
    pen.arc(wheelX, wheelY, radius * 0.27, 0, Math.PI * 2)
  }
  pen.moveTo(...at(-0.42, 0.2))
  for (const [dx, dy] of [
    [-0.18, -0.25],
    [0.25, -0.25],
    [0, 0.2],
    [-0.42, 0.2]
  ])
    pen.lineTo(...at(dx, dy))
  pen.moveTo(...at(0.42, 0.2))
  pen.lineTo(...at(0.2, -0.45))
  pen.lineTo(...at(0.4, -0.45))
  pen.lineWidth = radius / 9
  pen.lineCap = 'round'
  pen.stroke()
}

/** The visitor, on foot or on the bike: an arrow that points up. */
export function drawVisitor(pen, size) {
  pen.beginPath()
  for (const [x, y] of [
    [0, -1],
    [0.75, 0.85],
    [0, 0.45],
    [-0.75, 0.85]
  ])
    pen.lineTo(x * size, y * size)
  pen.closePath()
  pen.lineJoin = 'round'
  pen.lineWidth = size / 2.5
  pen.strokeStyle = '#fff'
  pen.stroke()
  pen.fillStyle = '#c4202b'
  pen.fill()
}

/** A way over the streets, as a list of [x, z] in metres of the world. */
export function drawRoute(pen, points, color) {
  pen.beginPath()
  for (const point of points) pen.lineTo(...point)
  pen.lineJoin = 'round'
  pen.lineCap = 'round'
  pen.lineWidth = 6
  pen.strokeStyle = '#fff'
  pen.stroke()
  pen.lineWidth = 3.6
  pen.strokeStyle = color
  pen.stroke()
}
