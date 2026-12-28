import { Component, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createRoot, events, extend, unmountComponentAtNode } from '@react-three/fiber'
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  ColorManagement,
  CylinderGeometry,
  DirectionalLight,
  ExtrudeGeometry,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  OrthographicCamera,
  PlaneGeometry,
  PointLight,
  Points,
  RingGeometry,
  ShaderMaterial,
  ShapeGeometry,
  SkinnedMesh,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  TorusGeometry
} from 'three'

/**
 * The classes that the scene uses as elements, such as <mesh>. The `Canvas` of react-three-fiber
 * takes all of three.js into the bundle. A new kind of element must be added here.
 * It reads ColorManagement from this list too: without it all colours are too light.
 */
extend({
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  ColorManagement,
  CylinderGeometry,
  DirectionalLight,
  ExtrudeGeometry,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  OrthographicCamera,
  PlaneGeometry,
  PointLight,
  Points,
  RingGeometry,
  ShaderMaterial,
  ShapeGeometry,
  SkinnedMesh,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  TorusGeometry
})

/** Gives an error in the scene to the page, which shows a message. */
class Catch extends Component {
  state = { hasFailed: false }

  static getDerivedStateFromError() {
    return { hasFailed: true }
  }

  componentDidCatch(error) {
    this.props.onError(error)
  }

  render() {
    return this.state.hasFailed ? null : this.props.children
  }
}

/** Canvas that fills its parent. The other props go to the root of react-three-fiber. */
export function GameCanvas({ children, onCreated, ...options }) {
  const box = useRef()
  const canvas = useRef()
  const root = useRef()
  const [size, setSize] = useState()
  const [error, setError] = useState()
  if (error) throw error

  useLayoutEffect(() => {
    const measure = () => {
      const { width, height, top, left } = box.current.getBoundingClientRect()
      if (width > 0 && height > 0) setSize({ width, height, top, left })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(box.current)
    return () => observer.disconnect()
  }, [])

  useLayoutEffect(() => {
    if (!size) return
    root.current ??= createRoot(canvas.current)
    root.current
      .configure({
        ...options,
        events,
        size,
        onCreated(state) {
          state.events.connect(box.current)
          onCreated?.(state)
        }
      })
      .render(
        <Catch onError={setError}>
          <Suspense fallback={null}>{children}</Suspense>
        </Catch>
      )
  })

  useEffect(() => {
    const element = canvas.current
    return () => unmountComponentAtNode(element)
  }, [])

  return (
    <div ref={box} className="relative h-full w-full overflow-hidden">
      <canvas ref={canvas} className="block" />
    </div>
  )
}
