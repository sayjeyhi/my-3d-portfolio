import { memo, useEffect, useMemo } from 'react'
import { MeshStandardMaterial } from 'three'
import { buildStreetBike } from '../Bicycle'
import { fixObstacles } from '../ride/chase'
import { Boats } from './Boats'
import { Cars } from './Cars'
import { FarCity } from './FarCity'
import { Furniture } from './Furniture'
import { Instances } from './Instances'
import { Litter } from './Litter'
import { useCityMaterials } from './materials'
import { People } from './People'
import { Ducks, Pigeons } from './Birds'
import { Props } from './Props'
import { Shops } from './Shops'
import { Skyline } from './Skyline'
import { placeObjects } from './places'
import { buildBlocks } from './streets'
import { Trams } from './Tram'
import { Trees } from './Trees'
import { Water } from './Water'

const BIKE_COLORS = ['#ffffff', '#c98a7a', '#9db6c9', '#b8c9a0', '#e0c98a', '#8f8f93']

export const City = memo(function City({ mirror }) {
  const materials = useCityMaterials()
  const { blocks, doors } = useMemo(buildBlocks, [])
  const places = useMemo(() => placeObjects(doors), [doors])
  useEffect(() => fixObstacles(places), [places])
  const [bike, bikeMaterial] = useMemo(
    () => [
      buildStreetBike(),
      new MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.3 })
    ],
    []
  )

  return (
    <>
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
      <Shops />
      <Skyline />
      <FarCity />
      <Trees places={places.trees} />
      <Props places={places} />
      <Furniture places={places} />
      <Cars places={places.cars} />
      <Pigeons />
      <Ducks />
      <Litter trees={places.trees} />
      <Instances
        places={places.bikes}
        isOnSlope
        geometry={bike}
        material={bikeMaterial}
        tints={BIKE_COLORS}
      />
      <Boats />
      <Trams />
      <People taken={places.taken} talks={places.talks} />
    </>
  )
})
