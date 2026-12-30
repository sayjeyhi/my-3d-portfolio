// Made by scripts/bake-city.mjs. Do not change it by hand.

/** The part of the city for the ride: a turned rectangle, in metres. The front door is at 0, 0. */
export const FRAME = {
  center: [255.603261687216, 42.35945948915736],
  turn: 1.4927987755982988,
  half: [305, 418.5],
  margin: 70
}

/** The shops with the content: where the bike arrives, the door, and the front [x, z, turn, width]. */
export const STOP_PLACES = {
  projects: {
    x: 243.53,
    z: 74.21,
    turn: -1.71,
    door: [237.06, 73.33],
    front: [237.184, 70.629, -0.044, 5.911]
  },
  talks: {
    x: 133.18,
    z: 2.95,
    turn: 1.27,
    door: [139.42, 4.87],
    front: [138.863, 7.51, 2.935, 6.762]
  },
  books: {
    x: 303.37,
    z: 200.26,
    turn: -1.79,
    door: [297, 198.84],
    front: [297.335, 196.165, -0.126, 6.389]
  },
  contact: {
    x: 106.16,
    z: -221.68,
    turn: 1.49,
    door: [112.67, -221.18],
    front: [112.71, -218.475, -3.127, 5.9]
  }
}

/** Places of the tulips, as [x, z]. */
export const TULIP_PLACES = [
  [15.75, 3.7],
  [272.17, -239.79],
  [160.11, -169.39],
  [45.22, -133.88],
  [-44.01, 58.91],
  [254.61, 10.34],
  [327.55, 79.22],
  [142.76, 127.95],
  [149.51, 180.04],
  [217.11, 224.66],
  [340.24, 305.81],
  [558.51, 103.94]
]

/** Names on the large map. */
export const LANDMARKS = [
  { name: 'Central Station', x: 636.2, z: 132 },
  { name: 'Royal Palace', x: -112.4, z: -14.1 },
  { name: 'Beurs van Berlage', x: 248.4, z: 110.1 },
  { name: 'Oude Kerk', x: 254.1, z: 260.1 },
  { name: 'Nieuwe Kerk', x: -22.6, z: -71.3 },
  { name: 'Dam', x: -51.9, z: 54.4 }
]
