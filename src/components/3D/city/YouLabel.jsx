import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { CanvasTexture, SpriteMaterial } from 'three'
import { bike, journey } from '../ride/journey'
import { hero } from '../ride/visit'

/** Metres above the feet of the visitor on foot, and above the ground on the bike. */
const [FOOT_HEIGHT, BIKE_HEIGHT] = [2.05, 2.45]
/** Height of the label on the screen, as a share of it. */
const SIZE = 0.05

function createTexture(text) {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 96
  const context = canvas.getContext('2d')
  context.fillStyle = 'rgba(15, 18, 28, 0.78)'
  context.beginPath()
  context.roundRect(8, 8, 240, 80, 40)
  context.fill()
  context.strokeStyle = 'rgba(255, 255, 255, 0.85)'
  context.lineWidth = 4
  context.stroke()
  context.fillStyle = '#ffffff'
  context.font = '700 46px system-ui, sans-serif'
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.fillText(text, 128, 50)
  return new CanvasTexture(canvas)
}

/** A small label "You" above the visitor on the street, so the visitor finds the own figure among the crowd. */
export function YouLabel({ text = 'You' }) {
  const sprite = useRef()
  const material = useMemo(() => {
    const map = createTexture(text)
    return new SpriteMaterial({ map, depthTest: false, transparent: true, sizeAttenuation: false })
  }, [text])
  useEffect(() => () => (material.map.dispose(), material.dispose()), [material])
  useFrame(() => {
    const { current } = sprite
    if (!current) return
    const isRiding = journey.phase === 'ride'
    const isShown = journey.phase === 'street' || (isRiding && !journey.isFirstPerson)
    current.visible = isShown
    if (!isShown) return
    if (isRiding) current.position.set(bike.x, bike.y + BIKE_HEIGHT, bike.z)
    else current.position.set(hero.x, hero.y + FOOT_HEIGHT, hero.z)
    current.scale.set(SIZE * 2.67, SIZE, 1)
  })
  return <sprite ref={sprite} material={material} renderOrder={20} visible={false} />
}
