import { useEffect, useRef } from 'react'
import { TULIPS } from '@/components/3D/ride/game'
import { bike, goToPlace, goToStop, whereabouts } from '@/components/3D/ride/journey'
import { frame, getCity, LANDMARKS, placeNear, STOPS } from '@/components/3D/ride/map'
import { Dialog } from './Dialog'
import { drawBikeSign, drawCity, drawDot, drawStar, drawVisitor, keepApart } from './cityPicture'

const INK = '#1c2125'
/** Pixels of the canvas for a metre. */
const SCALE = 2
/** Smallest distance in pixels between the visitor, the office and the bike. */
const SIGN_GAP = 54

function drawText(pen, text, x, y, color, size) {
  pen.font = `700 ${size}px system-ui, sans-serif`
  pen.textBaseline = 'middle'
  pen.lineJoin = 'round'
  pen.lineWidth = size / 4
  pen.strokeStyle = '#fff'
  pen.strokeText(text, x, y)
  pen.fillStyle = color
  pen.fillText(text, x, y)
}

/** The two places at the ends of the main street, with a larger name. */
const MAIN = { 'Central Station': 'Central Station', Dam: 'Dam square' }

/** Name of a famous place in two lines, so it covers less of the streets. */
function drawLandmark(pen, name, [x, y]) {
  const isMain = name in MAIN
  const [size, line] = isMain ? [60, 62] : [30, 32]
  const words = (MAIN[name] ?? name).split(' ')
  const last = words.pop()
  pen.textAlign = 'center'
  const lines = words.length ? [words.join(' '), last] : [last]
  lines.forEach((text, i) =>
    drawText(pen, text, x, y + (i - (lines.length - 1) / 2) * line, INK, size)
  )
}

/** The name of a place next to its sign: at the left side, or at the right side. */
function drawName(pen, name, [x, y], color, isRight) {
  pen.textAlign = isRight ? 'left' : 'right'
  drawText(pen, name, x + (isRight ? 25 : -25), y, color, 38)
}

/** The wide map, with Central Station at the top. A click brings the bike to the closest street. */
export function CityMap({ tulips, onClose }) {
  const canvas = useRef()
  const { half } = getCity().around
  useEffect(() => {
    const pen = canvas.current.getContext('2d')
    const toPixel = (x, z) => frame.toFrame(x, z).map((value, i) => (value + half[i]) * SCALE)
    pen.save()
    pen.scale(SCALE, SCALE)
    pen.translate(...half)
    pen.rotate(-frame.turn)
    pen.translate(...frame.center.map(value => -value))
    drawCity(pen)
    pen.restore()
    TULIPS.forEach(
      ([x, z], i) => !tulips.includes(i) && drawDot(pen, ...toPixel(x, z), 9, '#e0457b', 3)
    )
    for (const { name, x, z } of LANDMARKS) drawLandmark(pen, name, toPixel(x, z))
    // A narrow window cuts the picture, so the name of a shop at the left side goes to the middle
    for (const { label, front, color } of Object.values(STOPS)) {
      const place = toPixel(front[0], front[1])
      drawDot(pen, ...place, 15, color, 5)
      drawName(pen, label, place, color, frame.toFrame(front[0], front[1])[0] < -200)
    }
    const { x, z, heading, isOnFoot } = whereabouts()
    const office = toPixel(0, 0)
    const here = keepApart(toPixel(x, z), office, SIGN_GAP)
    drawStar(pen, ...office, 24)
    // The visitor and the bike are often next to the office, so its name is above the star
    pen.textAlign = 'center'
    drawText(pen, 'My office', office[0], office[1] - 50, INK, 38)
    if (isOnFoot) {
      const parked = keepApart(toPixel(bike.x, bike.z), office, SIGN_GAP)
      drawBikeSign(pen, ...keepApart(parked, here, SIGN_GAP), 24)
    }
    pen.save()
    pen.translate(...here)
    pen.rotate(Math.PI - heading - frame.turn)
    drawVisitor(pen, 28)
    pen.restore()
  }, [tulips, half])

  const travel = event => {
    const { left, top, width, height } = canvas.current.getBoundingClientRect()
    // The picture covers its box, so a narrow window shows only its middle
    const metres = Math.min((half[0] * 2) / width, (half[1] * 2) / height)
    const place = placeNear(
      ...frame.fromFrame(
        (event.clientX - left - width / 2) * metres,
        (event.clientY - top - height / 2) * metres
      )
    )
    if (!place) return
    goToPlace(place)
    onClose()
  }

  return (
    <Dialog
      title="Amsterdam"
      text="The real streets around Central Station and the Dam. Click a place to go there."
      onClose={onClose}
      picture={
        <canvas
          ref={canvas}
          width={half[0] * 2 * SCALE}
          height={half[1] * 2 * SCALE}
          onClick={travel}
          role="img"
          aria-label="Map of the streets, the office, the bike, the shops and the tulips that are left"
          className="block h-auto min-h-[52vh] w-full cursor-pointer rounded-lg object-cover md:max-h-[86vh] md:min-h-0 md:w-auto md:max-w-full md:rounded-none"
        />
      }
    >
      <div className="mt-4 flex flex-wrap justify-center gap-2 md:absolute md:bottom-4 md:left-4 md:mt-0 md:flex-col">
        {Object.entries(STOPS).map(([name, { label, color }]) => (
          <button
            key={name}
            type="button"
            onClick={() => {
              goToStop(name)
              onClose()
            }}
            className="skip-squircle flex items-center gap-2 rounded-xl border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-900 md:border-transparent md:shadow-md"
          >
            <span
              aria-hidden="true"
              className="h-3 w-3 rounded-full"
              style={{ background: color }}
            />
            {label}
          </button>
        ))}
      </div>
      <p className="mt-4 text-center text-xs text-gray-600 md:absolute md:bottom-4 md:right-4 md:mt-0 md:w-44 md:rounded-lg lg:w-64 md:bg-white/90 md:px-3 md:py-2 md:text-left">
        Streets ©{' '}
        <a
          className="underline"
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noreferrer"
        >
          OpenStreetMap contributors
        </a>
        . Buildings:{' '}
        <a
          className="underline"
          href="https://3dbag.nl/en/copyright"
          target="_blank"
          rel="noreferrer"
        >
          3DBAG
        </a>{' '}
        by 3D geoinformation research group and 3DGI, CC BY 4.0, simplified.
        <br />
        Shops on Damrak and Dam: OpenStreetMap, logos from{' '}
        <a
          className="underline"
          href="https://commons.wikimedia.org"
          target="_blank"
          rel="noreferrer"
        >
          Wikimedia Commons
        </a>
        . Names and logos are trademarks of their owners. This site has no connection with them.
      </p>
    </Dialog>
  )
}
