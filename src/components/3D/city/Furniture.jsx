import { useMemo } from 'react'
import { CanvasTexture, MeshStandardMaterial, sRGBEncoding } from 'three'
import { Instances } from './Instances'
import { useCityMaterials } from './materials'
import { createMesher } from './mesher'

const GREY = '#5f6468'

/** Pictures of the signs next to each other in one texture. */
const PICTURES = {
  parking(context) {
    context.fillStyle = '#1c4fa0'
    context.fillRect(0, 0, 128, 128)
    context.strokeStyle = '#ffffff'
    context.lineWidth = 5
    context.strokeRect(6, 6, 116, 116)
    context.fillStyle = '#ffffff'
    context.font = '700 92px Arial, sans-serif'
    context.fillText('P', 64, 98)
  },
  noParking(context) {
    context.fillStyle = '#b3201c'
    context.beginPath()
    context.arc(64, 64, 63, 0, 7)
    context.fill()
    context.fillStyle = '#1c4fa0'
    context.beginPath()
    context.arc(64, 64, 49, 0, 7)
    context.fill()
    context.strokeStyle = '#b3201c'
    context.lineWidth = 13
    context.beginPath()
    context.moveTo(28, 28)
    context.lineTo(100, 100)
    context.stroke()
  },
  bikes(context) {
    context.fillStyle = '#1c4fa0'
    context.beginPath()
    context.arc(64, 64, 63, 0, 7)
    context.fill()
    context.strokeStyle = '#ffffff'
    context.lineWidth = 5
    for (const x of [38, 90]) {
      context.beginPath()
      context.arc(x, 76, 18, 0, 7)
      context.stroke()
    }
    context.beginPath()
    context.moveTo(38, 76)
    context.lineTo(52, 48)
    context.lineTo(80, 48)
    context.lineTo(62, 76)
    context.lineTo(52, 48)
    context.moveTo(90, 76)
    context.lineTo(78, 40)
    context.lineTo(88, 38)
    context.stroke()
  },
  menu(context) {
    context.fillStyle = '#20231f'
    context.fillRect(0, 0, 128, 128)
    context.fillStyle = '#f1ead8'
    context.font = 'italic 700 21px Georgia, serif'
    context.fillText('Vandaag', 64, 25)
    context.font = '600 12px Georgia, serif'
    const lines = [
      'koffie   2,80',
      'appeltaart   4,50',
      'tosti kaas   5,00',
      'verse muntthee   3,20'
    ]
    lines.forEach((line, i) => {
      context.fillStyle = i === 1 ? '#f0b95a' : '#e6dfce'
      context.fillText(line, 64, 50 + i * 18)
    })
    context.strokeStyle = '#d98a6a'
    context.lineWidth = 2
    context.beginPath()
    context.moveTo(30, 33)
    context.bezierCurveTo(50, 29, 80, 37, 98, 32)
    context.stroke()
  },
  stickers(context) {
    context.fillStyle = '#4d5a50'
    context.fillRect(0, 0, 128, 128)
    const colors = ['#e8c33a', '#d9d4c8', '#c2452d', '#2f7fb5', '#17191b', '#d98cb0']
    colors.forEach((color, i) => {
      context.save()
      context.translate(22 + ((i * 41) % 90), 26 + ((i * 53) % 84))
      context.rotate(Math.sin(i * 7) * 0.5)
      context.fillStyle = color
      context.fillRect(-13, -9, 26, 18)
      context.fillStyle = i % 2 ? '#111' : '#eee'
      context.font = '700 9px Arial, sans-serif'
      context.fillText(['XXX', 'FIETS', 'ADAM', 'NEE', 'KOFFIE', '020'][i], 0, 4)
      context.restore()
    })
    context.strokeStyle = '#d6dde0'
    context.lineWidth = 4
    context.beginPath()
    context.moveTo(14, 100)
    context.bezierCurveTo(30, 60, 44, 120, 60, 84)
    context.bezierCurveTo(74, 58, 84, 118, 112, 78)
    context.stroke()
  }
}
const NAMES = Object.keys(PICTURES)

function createPicture() {
  const canvas = document.createElement('canvas')
  ;[canvas.width, canvas.height] = [128 * NAMES.length, 128]
  const context = canvas.getContext('2d')
  context.textAlign = 'center'
  NAMES.forEach((name, i) => {
    context.save()
    context.translate(i * 128, 0)
    PICTURES[name](context)
    context.restore()
  })
  const texture = new CanvasTexture(canvas)
  texture.encoding = sRGBEncoding
  texture.anisotropy = 8
  return texture
}

/** Picture that faces +z, or the back of it. `z` can be a function of the height. */
function addPicture({ quad }, name, [x0, x1, y0, y1], z, isBack = false) {
  const i = NAMES.indexOf(name)
  const [low, high] = typeof z === 'function' ? [z(y0), z(y1)] : [z, z]
  const [left, right] = [i / NAMES.length, (i + 1) / NAMES.length]
  const [a, b] = isBack ? [x1, x0] : [x0, x1]
  quad(
    'picture',
    [
      [a, y0, low],
      [b, y0, low],
      [b, y1, high],
      [a, y1, high]
    ],
    '#ffffff',
    [
      [left, 0],
      [right, 0],
      [right, 1],
      [left, 1]
    ]
  )
}

const BUILDERS = {
  /** Machine where a driver pays. */
  meters(tools) {
    const { box, pipe } = tools
    box('metal', [-0.17, 0, -0.13], [0.17, 1.42, 0.13], '#3d4347')
    box('metal', [-0.2, 1.42, -0.16], [0.2, 1.47, 0.16], '#23272a')
    box('paint', [-0.12, 1.12, 0.13], [0.12, 1.32, 0.137], '#0f1719')
    box('metal', [-0.1, 0.92, 0.13], [0.1, 1.05, 0.14], '#8f969a')
    pipe(
      'metal',
      [
        [0, 1.47, 0],
        [0, 2.05, 0]
      ],
      0.025,
      GREY,
      8
    )
    addPicture(tools, 'parking', [-0.17, 0.17, 1.72, 2.06], 0.03)
    addPicture(tools, 'parking', [-0.17, 0.17, 1.72, 2.06], -0.03, true)
  },
  signs(tools) {
    const { pipe } = tools
    pipe(
      'metal',
      [
        [0, 0, 0],
        [0, 2.75, 0]
      ],
      0.03,
      GREY,
      10
    )
    addPicture(tools, 'noParking', [-0.24, 0.24, 2.22, 2.7], 0.04)
    addPicture(tools, 'bikes', [-0.24, 0.24, 1.7, 2.18], 0.04)
    pipe(
      'metal',
      [
        [0, 2.46, 0.03],
        [0, 2.46, 0.036]
      ],
      [0.24, 0.24],
      '#7d8386',
      24
    )
  },
  bins(tools) {
    const { box, pipe } = tools
    pipe(
      'metal',
      [
        [0, 0.03, 0],
        [0, 0.95, 0]
      ],
      [0.235, 0.255],
      '#2c3a33',
      18
    )
    pipe(
      'metal',
      [
        [0, 0.95, 0],
        [0, 1.0, 0],
        [0, 1.06, 0]
      ],
      [0.27, 0.27, 0.12],
      '#1e2823',
      18
    )
    box('paint', [-0.15, 0.72, 0.225], [0.15, 0.85, 0.262], '#070808')
    addPicture(tools, 'stickers', [-0.13, 0.13, 0.36, 0.62], 0.262)
  },
  /** Board with two sides, like the letter A. */
  frames(tools) {
    for (const turn of [0, Math.PI]) {
      const side = tools.at(0, 0, 0, turn)
      const lean = y => 0.24 - 0.2 * y
      const bar = (x0, y0, x1, y1) =>
        side.pipe(
          'paint',
          [
            [x0, y0, lean(y0)],
            [x1, y1, lean(y1)]
          ],
          0.019,
          '#6d4a2a',
          6
        )
      for (const x of [-0.29, 0.29]) bar(x, 0, x, 1.02)
      bar(-0.29, 1.0, 0.29, 1.0)
      bar(-0.29, 0.2, 0.29, 0.2)
      addPicture(side, 'menu', [-0.28, 0.28, 0.21, 0.99], y => lean(y) + 0.006)
    }
  },
  /** Grey box with the switches of the street lights. */
  boxes(tools) {
    const { box } = tools
    box('paint', [-0.5, 0, -0.2], [0.5, 1.16, 0.2], '#4d5a50')
    box('paint', [-0.53, 1.16, -0.23], [0.53, 1.21, 0.23], '#3a453d')
    box('paint', [-0.004, 0.05, 0.2], [0.004, 1.1, 0.203], '#1b211d')
    box('metal', [0.05, 0.6, 0.2], [0.08, 0.72, 0.225], '#8f969a')
    addPicture(tools, 'stickers', [-0.47, -0.03, 0.4, 1.02], 0.204)
    addPicture(tools, 'stickers', [-0.4, 0.45, 0.2, 1.05], -0.204, true)
  }
}

/** Things that every street has. `places` are lists [u, v, turn, size] for each kind. */
export function Furniture({ places }) {
  const city = useCityMaterials()
  const models = useMemo(
    () =>
      Object.entries(BUILDERS).map(([name, build]) => {
        const mesher = createMesher()
        build(mesher.world)
        return [name, mesher.build()]
      }),
    []
  )
  // Without the dirt of the walls: a copy has its own place in the world
  const materials = useMemo(
    () => ({
      metal: city.metal,
      paint: new MeshStandardMaterial({ vertexColors: true, roughness: 0.6, envMapIntensity: 1.3 }),
      picture: new MeshStandardMaterial({
        map: createPicture(),
        alphaTest: 0.5,
        roughness: 0.55,
        envMapIntensity: 1.3
      })
    }),
    []
  )
  return models.flatMap(([name, parts]) =>
    Object.entries(parts).map(([material, geometry]) => (
      <Instances
        key={name + material}
        places={places[name]}
        geometry={geometry}
        material={materials[material]}
      />
    ))
  )
}
