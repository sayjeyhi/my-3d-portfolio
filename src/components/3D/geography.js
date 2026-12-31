import { MathUtils, Matrix4, Vector3 } from 'three'
import { NORTH as CITY_NORTH } from './ride/map.js'

/**
 * Toy planet. Amsterdam is on its top, at the origin.
 * Places near Amsterdam are pulled apart, so the Netherlands is large enough to see.
 */
export const PLANET_RADIUS = 1000
const CENTER = [4.9, 52.37]
const NORTH = new Vector3(-0.5, 0, -0.866)
const EAST = new Vector3(0.866, 0, -0.5)

/**
 * The planet in the world of the ride. `scale` is the metres for one of its units, `top` is the height of its top.
 * It is so large that the city covers only a part of Holland, and the borders are far away.
 * `turn` gives it the same north as the streets.
 */
const SCALE = 40
export const GLOBE = {
  scale: SCALE,
  radius: PLANET_RADIUS * SCALE,
  top: -12,
  turn: CITY_NORTH - Math.atan2(NORTH.x, NORTH.z)
}
/** Metres from the office to the end of the fields around the city. They replace the land of the planet there. */
export const FIELDS = 2500

/** Real angle to Amsterdam in degrees -> angle on the planet in degrees. */
const stretch = angle => 0.8 * angle + 24 * (1 - Math.exp(-angle / 4.2))

/** Distance to the east and to the north of Amsterdam, measured along the ground. */
export function toMap(longitude, latitude) {
  const { degToRad, radToDeg } = MathUtils
  const [lat, lat0, turn] = [latitude, CENTER[1], longitude - CENTER[0]].map(degToRad)
  const x = Math.cos(lat) * Math.sin(turn)
  const y = Math.cos(lat0) * Math.sin(lat) - Math.sin(lat0) * Math.cos(lat) * Math.cos(turn)
  const z = Math.sin(lat0) * Math.sin(lat) + Math.cos(lat0) * Math.cos(lat) * Math.cos(turn)
  const flat = Math.hypot(x, y) || 1
  const length = degToRad(stretch(radToDeg(Math.atan2(flat, z)))) * PLANET_RADIUS
  return [(x / flat) * length, (y / flat) * length]
}

/** Point on the planet for a place on the map. */
export function onPlanet([east, north], height = 0, out = new Vector3()) {
  const length = Math.hypot(east, north)
  const angle = length / PLANET_RADIUS
  const side = length ? Math.sin(angle) / length : 0
  return out
    .set(0, Math.cos(angle), 0)
    .addScaledVector(EAST, east * side)
    .addScaledVector(NORTH, north * side)
    .multiplyScalar(PLANET_RADIUS + height)
    .setY(out.y - PLANET_RADIUS)
}

/** Matrix that puts a model upright on the planet. Its x and z axes stay close to those of the world. */
export function standOnPlanet(place, height = 0) {
  const position = onPlanet(place, height)
  const up = position
    .clone()
    .setY(position.y + PLANET_RADIUS)
    .normalize()
  const x = new Vector3(1, 0, 0).addScaledVector(up, -up.x).normalize()
  const z = new Vector3().crossVectors(x, up)
  return new Matrix4().makeBasis(x, up, z).setPosition(position)
}
