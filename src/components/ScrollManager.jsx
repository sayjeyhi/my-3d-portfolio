import { useScroll } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { gsap } from 'gsap'
import { useEffect, useRef } from 'react'
import { useAtom } from 'jotai'
import { currentSectionAtom } from '@/atoms/menu.js'

export const ScrollManager = props => {
  const [section, setSection] = useAtom(currentSectionAtom)

  const data = useScroll()
  const lastScroll = useRef(0)
  const isAnimating = useRef(false)

  data.fill.classList.add('top-0')
  data.fill.classList.add('absolute')

  useEffect(() => {
    const scrollTop = section * data.el.clientHeight
    // Do not hold the scroll at the start of the visit
    if (data.el.scrollTop === scrollTop) return
    gsap.to(data.el, {
      duration: Math.max(2.5, 0.5 + section),
      scrollTop,
      onStart: () => {
        isAnimating.current = true
      },
      onComplete: () => {
        isAnimating.current = false
      }
    })
  }, [section])

  useFrame(() => {
    if (isAnimating.current) {
      lastScroll.current = data.scroll.current
      return
    }

    const curSection = Math.floor(data.scroll.current * data.pages)
    if (data.scroll.current > lastScroll.current && curSection === 0) {
      setSection(1)
    }
    if (data.scroll.current < lastScroll.current && data.scroll.current < 1 / (data.pages - 1)) {
      setSection(0)
    }
    lastScroll.current = data.scroll.current
  })

  return null
}
