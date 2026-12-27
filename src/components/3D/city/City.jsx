import { memo, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { MeshStandardMaterial } from 'three'
import { buildStreetBike } from '../Bicycle'
import { journey } from '../ride/journey'
import { Boats } from './Boats'
import { Instances } from './Instances'
import { useCityMaterials } from './materials'
import { People } from './People'
import { Props } from './Props'
import { Skyline } from './Skyline'
import { buildBlocks, placeObjects } from './streets'
import { Trams } from './Tram'
import { Trees } from './Trees'
import { Water } from './Water'

const BIKE_COLORS = ['#ffffff', '#c98a7a', '#9db6c9', '#b8c9a0', '#e0c98a', '#8f8f93']

export const City = memo(function City({ mirror }) {
  const materials = useCityMaterials()
  const blocks = useMemo(buildBlocks, [])
  const places = useMemo(placeObjects, [])
  const [bike, bikeMaterial] = useMemo(
    () => [
      buildStreetBike(),
      new MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.3 })
    ],
    []
  )
  // From space only the globe is visible. The change happens behind clouds.
  const group = useRef()
  useFrame(() => {
    group.current.visible = journey.altitude === 0
  })

  return (
    <group ref={group}>
      {blocks.flatMap((parts, i) =>
        Object.entries(parts).map(([name, geometry]) => (
          <mesh
            key={`${i}${name}`}
            geometry={geometry}
            material={materials[name]}
            castShadow
            receiveShadow
          />
        ))
      )}
      <Water mirror={mirror} />
      <Skyline />
      <Trees places={places.trees} />
      <Props places={places} />
      <Instances
        places={places.bikes}
        geometry={bike}
        material={bikeMaterial}
        tints={BIKE_COLORS}
      />
      <Boats />
      <Trams />
      <People />
    </group>
  )
})
