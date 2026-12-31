import { CanvasTexture, sRGBEncoding } from 'three'
import { tilt } from './shapes'

/** Titles, colour of the cover, and colour of the letters. All books are invented. */
const TITLES = [
  ['Canals', '#1f3a52', '#e9d9a8'],
  ['Good Hooks', '#e8e2d2', '#20252b'],
  ['Low Land', '#7d2b25', '#f0dcae'],
  ['Shaders', '#17191d', '#7fd0c4'],
  ['Night Trains', '#2c4a3b', '#ecd9a2'],
  ['Small Functions', '#c98a2e', '#23180c'],
  ['Shiraz', '#26606b', '#f3e4bd'],
  ['The Long Rain', '#5b6670', '#f1f1ec'],
  ['Bicycles', '#b8482e', '#f7ead0'],
  ['Type & Grid', '#f1ece0', '#b3372c'],
  ['Undefined', '#26262b', '#e9b94e'],
  ['Dutch Light', '#d9c7a0', '#3a2a1c'],
  ['Saffron', '#a35a1c', '#fbeccb'],
  ['State Machines', '#33415e', '#e8ebf2'],
  ['Houses of Brick', '#6b2f2a', '#e6c98f'],
  ['Merge Conflict', '#ded8c8', '#2d5a4a']
]
const [WIDE, HIGH] = [64, 1024]
const PAGES = '#e6dcc4'

/** The backs of all books next to each other, as one picture. */
export function drawBooks() {
  const canvas = document.createElement('canvas')
  canvas.width = WIDE * TITLES.length
  canvas.height = HIGH
  const context = canvas.getContext('2d')
  TITLES.forEach(([title, cover, ink], i) => {
    context.fillStyle = cover
    context.fillRect(i * WIDE, 0, WIDE, HIGH)
    // Threads of the cloth
    for (let y = 0; y < HIGH; y += 3) {
      context.fillStyle = `rgba(${y % 2 ? '255,255,255' : '0,0,0'},${0.03 + 0.03 * ((y * 7) % 5)})`
      context.fillRect(i * WIDE, y, WIDE, 1)
    }
    context.fillStyle = ink
    const lines = [
      [70, 5],
      [84, 2],
      [860, 2],
      [872, 5]
    ].slice(i % 3 === 1 ? 2 : 0)
    if (i % 3 < 2) lines.forEach(([y, size]) => context.fillRect(i * WIDE, y, WIDE, size))
    else {
      context.globalAlpha = 0.85
      context.fillRect(i * WIDE, 120, WIDE, 560)
      context.globalAlpha = 1
      context.fillStyle = cover
    }
    context.save()
    context.translate((i + 0.5) * WIDE, 400)
    context.rotate(Math.PI / 2)
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.font = `${i % 2 ? '700 44px Inter, Arial, sans-serif' : '600 48px Georgia, serif'}`
    context.fillText(title, 0, 2, 520)
    context.restore()
    context.fillStyle = ink
    context.beginPath()
    context.arc((i + 0.5) * WIDE, 930, 11, 0, 7)
    context.fill()
  })
  const texture = new CanvasTexture(canvas)
  texture.encoding = sRGBEncoding
  texture.anisotropy = 8
  return texture
}

/**
 * A book that stands at the origin with its back to +z: the back is round, and the paper is a little smaller than the
 * cover. `number` picks the title.
 */
export function addBook(tools, number, [width, height, depth]) {
  const { quad } = tools
  const design = number % TITLES.length
  const [u0, u1] = [design + 0.03, design + 0.97].map(value => value / TITLES.length)
  // Books of one title have another age
  const light = 0.82 + 0.18 * ((number * 0.618) % 1)
  const color = [light, light, light * 0.98]
  const half = width / 2
  const bulge = Math.min(0.009, width * 0.22)
  const [back, cover] = [depth / 2 - bulge, 0.0022]
  const PARTS = 4
  const at = i => {
    const t = (i / PARTS) * 2 - 1
    return [t * half, back + bulge * (1 - t * t), t]
  }
  for (let i = 0; i < PARTS; i++) {
    const [[x0, z0, t0], [x1, z1, t1]] = [at(i), at(i + 1)]
    const [a, b] = [i, i + 1].map(n => u0 + ((u1 - u0) * n) / PARTS)
    quad(
      'books',
      [
        [x0, 0, z0],
        [x1, 0, z1],
        [x1, height, z1],
        [x0, height, z0]
      ],
      color,
      [
        [a, 0],
        [b, 0],
        [b, 1],
        [a, 1]
      ],
      [t0, t1, t1, t0].map(t => {
        const length = Math.hypot(t, 0.7)
        return [t / length, 0, 0.7 / length]
      })
    )
    // The head of the back, down to the paper
    quad(
      'books',
      [
        [x0, height, z0],
        [x1, height, z1],
        [x1, height, back - 0.004],
        [x0, height, back - 0.004]
      ],
      color,
      Array(4).fill([(u0 + u1) / 2, 0.02])
    )
  }
  // The two covers
  const plain = Array(4).fill([(u0 + u1) / 2, 0.02])
  for (const side of [-1, 1]) {
    const [out, inside] = [side * half, side * (half - cover)]
    const [x0, x1] = side > 0 ? [inside, out] : [out, inside]
    const end = -depth / 2
    const wall = x => [
      [x, 0, back],
      [x, 0, end],
      [x, height, end],
      [x, height, back]
    ]
    quad('books', side > 0 ? wall(out) : wall(out).reverse(), color, plain)
    quad('books', side > 0 ? wall(inside).reverse() : wall(inside), color, plain)
    quad(
      'books',
      [
        [x0, height, back],
        [x1, height, back],
        [x1, height, end],
        [x0, height, end]
      ],
      color,
      plain
    )
  }
  // Paper: from above, and the side that nobody reads
  const [x, high, low, end] = [half - cover, height - 0.004, 0.003, 0.004 - depth / 2]
  quad(
    'plaster',
    [
      [-x, high, back],
      [x, high, back],
      [x, high, end],
      [-x, high, end]
    ],
    PAGES
  )
  quad(
    'plaster',
    [
      [x, low, end],
      [-x, low, end],
      [-x, high, end],
      [x, high, end]
    ],
    PAGES
  )
}

/** A row of books on a board, from x = 0 to `length`. The last ones lean on their neighbours or lie down. */
export function addBookRow(tools, random, length, highest) {
  let x = 0
  const next = () => Math.floor(random.between(0, 997))
  while (true) {
    const width = random.between(0.02, 0.046)
    if (x + width > length - 0.09) break
    const height = highest * random.between(0.72, 0.97)
    const depth = random.between(0.15, 0.19)
    addBook(tools.at(x + width / 2, 0, depth / 2), next(), [width, height, depth])
    x += width + 0.0015
  }
  const [width, height] = [0.028, highest * 0.8]
  const lean = 0.2
  const place = tools.at(x + width / 2 + height * Math.sin(lean) + 0.004, width * 0.5 * lean, 0.085)
  if (x + 0.07 + height * Math.sin(lean) < length + 0.02)
    addBook(tilt(place, 'z', lean), next(), [width, height, 0.16])
}
