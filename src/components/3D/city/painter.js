import { frame, getCity } from '../ride/map'

/** Streets in the order of painting: the wide ones cover the narrow ones. */
const ORDER = [
  'footway',
  'path',
  'service',
  'pedestrian',
  'living_street',
  'residential',
  'unclassified',
  'busway',
  'tertiary_link',
  'tertiary',
  'secondary',
  'primary',
  'cycleway'
]

/**
 * Canvas over the frame and `margin` metres around it, or over another `half` of its sides. It has `scale` pixels for a
 * metre, and the pen uses metres of the world.
 */
export function createMap(scale, margin, half = frame.half.map(value => value + margin)) {
  const canvas = document.createElement('canvas')
  const [a, b] = half
  canvas.width = Math.round(a * 2 * scale)
  canvas.height = Math.round(b * 2 * scale)
  const pen = canvas.getContext('2d')
  const [x, z] = frame.center
  const [cos, sin] = [Math.cos(frame.turn), Math.sin(frame.turn)]
  pen.setTransform(
    ...[scale * cos, -scale * sin, scale * sin, scale * cos],
    ...[scale * (a - x * cos - z * sin), scale * (b + x * sin - z * cos)]
  )
  pen.lineCap = pen.lineJoin = 'round'
  return [canvas, pen]
}

function trace(pen, rings) {
  pen.beginPath()
  for (const ring of rings)
    for (let i = 0; i < ring.length; i += 2) pen[i ? 'lineTo' : 'moveTo'](ring[i], ring[i + 1])
}
export function fill(pen, shapes, color) {
  pen.fillStyle = color
  for (const rings of shapes) {
    trace(pen, rings)
    pen.fill('evenodd')
  }
}
export function stroke(pen, points, color, width) {
  pen.strokeStyle = color
  pen.lineWidth = width
  trace(pen, [points])
  pen.stroke()
}
export const fillAll = (pen, color) => {
  pen.fillStyle = color
  pen.fillRect(-3000, -3000, 6000, 6000)
}

/** Paints all streets. `colors` has a colour for a kind of street, and `street` for the other kinds. */
export function paintStreets(pen, colors) {
  const { ways } = getCity()
  for (const kind of ORDER)
    for (const way of ways)
      if (way.kind === kind) {
        const color = colors[kind] ?? colors.street
        if (way.area) fill(pen, [[way.points]], color)
        else stroke(pen, way.points, color, way.width)
      }
}
/** The bridges, also the ones that the map only has as a line. */
export function paintBridges(pen, color) {
  const { bridges, ways } = getCity()
  fill(pen, bridges, color)
  for (const { bridge, area, points, width = 3 } of ways)
    if (bridge && !area) stroke(pen, points, color, width + 2)
}
export const tramLines = () => getCity().ways.filter(({ kind }) => kind === 'tram')
