/**
 * Parts for the famous buildings: walls with windows, cornices, roofs, towers, clocks and statues. `t` are the tools of
 * `createMesher`: x goes to the right along a front, y goes up, and z comes to the viewer. All numbers are in metres.
 */
const GLASS = ['#1c2429', '#222b30', '#2b2a27', '#171c20']
const DEPTH = 0.28

/** Outline of the top of a window from the right to the left, [x, y]. A pointed arch has two circles. */
function archOf([left, right, , top], arch, steps = 5) {
  const half = (right - left) / 2
  const middle = left + half
  const points = []
  if (arch === 'round')
    for (let i = 0; i <= steps * 2; i++) {
      const angle = (i / steps / 2) * Math.PI
      points.push([middle + half * Math.cos(angle), top + half * Math.sin(angle)])
    }
  else {
    // The middle of each circle is at the other side of the window, so the arch is 1.73 times as high as `half`
    const side = Array.from({ length: steps + 1 }, (_, i) => {
      const angle = ((i / steps) * Math.PI) / 3
      return [left + 2 * half * Math.cos(angle), top + 2 * half * Math.sin(angle)]
    })
    points.push(
      ...side,
      ...[...side]
        .reverse()
        .map(([x, y]) => [2 * middle - x, y])
        .slice(1)
    )
  }
  return points
}
/** Height of the arch above the straight part of a window. */
export const archHeight = (width, arch) =>
  arch === 'round' ? width / 2 : arch === 'pointed' ? width * 0.866 : 0

/**
 * One part of a wall with an opening. `area` is [x0, x1, y0, y1], and `hole` is [left, right, low, top], where `top` is the
 * start of the arch. `look` has: wall, color, trim, frame, lights (panes next to each other), rows (heights of the
 * bars, 0 to 1), arch, glass.
 */
export function windowBay(t, area, hole, look, luck = 0) {
  const [x0, x1, y0, y1] = area
  const [left, right, low, top] = hole
  const { wall = 'brick', color, trim, frame = '#e8e2d4', lights = 2, rows = [0.65], arch } = look
  t.panel(wall, [x0, left, y0, y1], 0, color)
  t.panel(wall, [right, x1, y0, y1], 0, color)
  t.panel(wall, [left, right, y0, low], 0, color)
  const glass = look.glass ?? GLASS[Math.floor(luck * 97) % GLASS.length]
  const deep = -(look.deep ?? DEPTH)
  t.panel('glass', [left, right, low, top], deep, glass)
  const inside = trim ?? color
  const reveal = trim ? 'stone' : wall
  t.quad(
    reveal,
    [
      [left, low, 0],
      [left, low, deep],
      [left, top, deep],
      [left, top, 0]
    ],
    inside
  )
  t.quad(
    reveal,
    [
      [right, low, deep],
      [right, low, 0],
      [right, top, 0],
      [right, top, deep]
    ],
    inside
  )
  t.quad(
    reveal,
    [
      [left, low, 0],
      [right, low, 0],
      [right, low, deep],
      [left, low, deep]
    ],
    inside
  )
  if (arch) {
    const points = archOf(hole, arch)
    t.face(
      wall,
      [[left, y1], [left, top], ...[...points].reverse().slice(1, -1), [right, top], [right, y1]],
      0,
      color
    )
    t.face('glass', points, deep, glass)
    points.slice(1).forEach(([bx, by], i) => {
      const [ax, ay] = points[i]
      t.quad(
        reveal,
        [
          [ax, ay, deep],
          [ax, ay, 0],
          [bx, by, 0],
          [bx, by, deep]
        ],
        inside
      )
      if (!trim) return
      // Stones along the arch
      const grow = ([x, y]) => {
        const [dx, dy] = [x - (left + right) / 2, y - top]
        const far = Math.hypot(dx, dy) || 1
        return [x + (dx / far) * 0.24, y + (dy / far) * 0.24]
      }
      const [outA, outB] = [grow([ax, ay]), grow([bx, by])]
      t.quad(
        'stone',
        [
          [ax, ay, 0.05],
          [...outA, 0.05],
          [...outB, 0.05],
          [bx, by, 0.05]
        ],
        trim
      )
    })
  } else {
    t.panel(wall, [left, right, top, y1], 0, color)
    t.quad(
      reveal,
      [
        [left, top, deep],
        [right, top, deep],
        [right, top, 0],
        [left, top, 0]
      ],
      inside
    )
    if (trim) t.box('stone', [left - 0.24, top, 0], [right + 0.24, top + 0.3, 0.06], trim, 'f')
  }
  if (trim) {
    t.panel('stone', [left - 0.2, left, low, top], 0.04, trim)
    t.panel('stone', [right, right + 0.2, low, top], 0.04, trim)
    t.box('stone', [left - 0.24, low - 0.16, 0], [right + 0.24, low, 0.1], trim, 'fb')
  }
  // The frame and its bars
  const near = deep + 0.05
  const high = arch ? top + archHeight(right - left, arch) * 0.72 : top
  const bar = (right - left) / lights
  for (let i = 0; i <= lights; i++) {
    const x = left + bar * i
    const isSide = i === 0 || i === lights
    const wide = look.bar ?? (isSide ? 0.07 : 0.05)
    t.panel(
      'paint',
      [Math.max(left, x - wide), Math.min(right, x + wide), low, isSide ? top : high],
      near,
      frame
    )
  }
  for (const at of [0, ...rows, 1]) {
    const y = low + (top - low) * at
    t.panel('paint', [left, right, Math.max(low, y - 0.05), Math.min(top, y + 0.05)], near, frame)
  }
}

/** A row of windows: `floor` has height, count, size [width, height], sill, and the look of `windowBay`. */
export function windowRow(t, x0, x1, y, floor, random) {
  const { count, size, sill = 0.9, height } = floor
  const wide = (x1 - x0) / count
  for (let i = 0; i < count; i++) {
    const from = x0 + wide * i
    const left = from + (wide - size[0]) / 2
    windowBay(
      t,
      [from, from + wide, y, y + height],
      [left, left + size[0], y + sill, y + sill + size[1]],
      floor,
      random.next()
    )
  }
}

/** Boards of stone along a front, one above the other: [height, how far it comes out]. Returns the top. */
export function cornice(t, x0, x1, y, steps, color, back = 0) {
  for (const [height, out] of steps) {
    t.box('stone', [x0 - out, y, back], [x1 + out, y + height, out], color, 'f')
    y += height
  }
  return y
}

/** A flat column on a wall, with a foot and a capital. */
export function pilaster(t, x, [low, high], width, out, color, top = color) {
  const half = width / 2
  t.box('stone', [x - half, low + 0.35, 0], [x + half, high - 1, out], color, 'ftb')
  t.box('stone', [x - half - 0.08, low, 0], [x + half + 0.08, low + 0.35, out + 0.08], color, 'fb')
  // Leaves of the capital, wider to the top
  t.box(
    'stone',
    [x - half - 0.03, high - 1, 0],
    [x + half + 0.03, high - 0.55, out + 0.05],
    top,
    'f'
  )
  t.box(
    'stone',
    [x - half - 0.12, high - 0.55, 0],
    [x + half + 0.12, high - 0.14, out + 0.14],
    top,
    'f'
  )
  t.box('stone', [x - half - 0.2, high - 0.14, 0], [x + half + 0.2, high, out + 0.2], color, 'f')
}

/** Four sloped sides from the rectangle `low` to `high`: [x0, x1, z0, z1, y]. Without a flat top when `high` is a line. */
export function slopes(t, low, high, material, color) {
  const cornersOf = ([x0, x1, z0, z1, y]) => [
    [x0, y, z1],
    [x1, y, z1],
    [x1, y, z0],
    [x0, y, z0]
  ]
  const [a, b] = [cornersOf(low), cornersOf(high)]
  for (let i = 0; i < 4; i++) {
    const n = (i + 1) % 4
    t.quad(material, [a[i], a[n], b[n], b[i]], color)
  }
  if (high[1] - high[0] > 0.05 && high[3] - high[2] > 0.05) t.quad(material, b, color)
}

/** A turned shape with flat sides around x, z. `profile` is a list of [radius, y] from low to high. */
export function lathe(t, x, z, sides, profile, material, color, start = Math.PI / sides) {
  const at = (radius, y, k) => {
    const angle = start + (k / sides) * Math.PI * 2
    return [x + Math.sin(angle) * radius, y, z + Math.cos(angle) * radius]
  }
  const isRound = sides > 10
  profile.slice(1).forEach(([r1, y1], i) => {
    const [r0, y0] = profile[i]
    const long = Math.hypot(r1 - r0, y1 - y0) || 1
    for (let k = 0; k < sides; k++) {
      const corners = [at(r0, y0, k), at(r0, y0, k + 1), at(r1, y1, k + 1), at(r1, y1, k)]
      const normals = isRound
        ? [k, k + 1, k + 1, k].map(n => {
            const angle = start + (n / sides) * Math.PI * 2
            const flat = (y1 - y0) / long
            return [Math.sin(angle) * flat, (r0 - r1) / long, Math.cos(angle) * flat]
          })
        : undefined
      t.quad(material, corners, color, undefined, normals)
    }
  })
}

/** Somebody of stone or bronze, `height` metres high. */
export function statue(t, x, y, z, height, color, hasArms = false) {
  const s = height / 2
  lathe(
    t,
    ...[x, z, 7],
    [
      [0.34, 0],
      [0.3, 0.5],
      [0.22, 1],
      [0.3, 1.45],
      [0.1, 1.62],
      [0.13, 1.72],
      [0.14, 1.86],
      [0, 2]
    ].map(([r, h]) => [r * s, y + h * s]),
    ...['stone', color]
  )
  if (!hasArms) return
  t.pipe(
    'stone',
    [
      [x - 0.2 * s, y + 1.4 * s, z],
      [x - 0.75 * s, y + 1.65 * s, z + 0.1],
      [x - 0.95 * s, y + 2.1 * s, z + 0.1]
    ],
    0.07 * s,
    color,
    5
  )
  t.pipe(
    'stone',
    [
      [x + 0.2 * s, y + 1.4 * s, z],
      [x + 0.7 * s, y + 1.3 * s, z + 0.1],
      [x + 0.9 * s, y + 1.75 * s, z + 0.1]
    ],
    0.07 * s,
    color,
    5
  )
}

const circle = (x, y, radius, sides = 28) =>
  Array.from({ length: sides }, (_, i) => {
    const angle = (i / sides) * Math.PI * 2
    return [x + Math.cos(angle) * radius, y + Math.sin(angle) * radius]
  })

/** A clock on a wall. `hands` are angles from 12 o'clock. The dial for the wind of the station has one hand. */
export function clock(t, x, y, z, radius, colors, hands) {
  const [rim, face, mark] = colors
  t.face('stone', circle(x, y, radius), z, rim)
  t.face('stone', circle(x, y, radius * 0.88), z + 0.03, face)
  t.face('stone', circle(x, y, radius * 0.42), z + 0.05, rim)
  t.face('stone', circle(x, y, radius * 0.36), z + 0.07, face)
  const stroke = (angle, from, to, wide, color, out) => {
    const [sin, cos] = [Math.sin(angle), Math.cos(angle)]
    const at = (along, aside) => [
      x + sin * along + cos * aside,
      y + cos * along - sin * aside,
      z + out
    ]
    t.quad('stone', [at(from, -wide), at(from, wide), at(to, wide), at(to, -wide)].reverse(), color)
  }
  for (let i = 0; i < 12; i++)
    stroke(
      (i / 12) * Math.PI * 2,
      radius * 0.6,
      radius * 0.82,
      radius * (i % 3 ? 0.03 : 0.055),
      mark,
      0.05
    )
  hands.forEach((angle, i) =>
    stroke(angle, -radius * 0.12, radius * (i ? 0.5 : 0.78), radius * 0.045, mark, 0.1)
  )
}

/** A small window in a roof with its own gable. */
export function dormer(t, x, y, z, width, height, deep, colors) {
  const [wall, roof, trim] = colors
  const half = width / 2
  t.box('stone', [x - half, y, z - deep], [x + half, y + height, z], wall, 'fb')
  t.panel(
    'glass',
    [x - half + 0.12, x + half - 0.12, y + 0.15, y + height - 0.05],
    z + 0.02,
    '#1c2429'
  )
  t.panel('paint', [x - 0.03, x + 0.03, y + 0.15, y + height - 0.05], z + 0.04, trim)
  const [top, out] = [y + height + half * 1.1, 0.14]
  t.face(
    'stone',
    [
      [x - half, y + height],
      [x + half, y + height],
      [x, top]
    ],
    z + 0.02,
    wall
  )
  t.quad(
    'roof',
    [
      [x - half - out, y + height - 0.1, z + out],
      [x, top + 0.1, z + out],
      [x, top + 0.1, z - deep],
      [x - half - out, y + height - 0.1, z - deep]
    ].reverse(),
    roof
  )
  t.quad(
    'roof',
    [
      [x + half + out, y + height - 0.1, z + out],
      [x + half + out, y + height - 0.1, z - deep],
      [x, top + 0.1, z - deep],
      [x, top + 0.1, z + out]
    ],
    roof
  )
}

/** Thin posts with a rail along a roof. */
export function cresting(t, x0, x1, y, z, height, color, step = 0.5) {
  const count = Math.max(1, Math.round(Math.abs(x1 - x0) / step))
  t.box('metal', [x0, y + height * 0.55, z - 0.02], [x1, y + height * 0.65, z + 0.02], color, 'lr')
  for (let i = 0; i <= count; i++) {
    const x = x0 + ((x1 - x0) * i) / count
    const high = y + height * (i % 2 ? 0.75 : 1)
    t.box('metal', [x - 0.03, y, z - 0.03], [x + 0.03, high, z + 0.03], color, 'b')
  }
}
