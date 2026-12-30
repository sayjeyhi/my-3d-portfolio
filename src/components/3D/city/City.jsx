import { memo, useEffect, useMemo } from 'react'
import { MeshStandardMaterial } from 'three'
import { buildStreetBike } from '../Bicycle'
import { fixObstacles } from '../ride/chase'
import { Boats } from './Boats'
import { Buildings } from './Buildings'
import { Cars } from './Cars'
import { useCity } from './cityData'
import { FarCity } from './FarCity'
import { Fronts } from './Fronts'
import { Landmarks } from './Landmarks'
import { Furniture } from './Furniture'
import { Ground } from './Ground'
import { Instances } from './Instances'
import { Litter } from './Litter'
import { Ducks, Pigeons } from './Birds'
import { People } from './People'
import { Props } from './Props'
import { Quays } from './Quays'
import { Shops } from './Shops'
import { Skyline } from './Skyline'
import { Trams } from './Tram'
import { Trees } from './Trees'
import { Water } from './Water'
import { Wires } from './Wires'

const BIKE_COLORS = ['#ffffff', '#c98a7a', '#9db6c9', '#b8c9a0', '#e0c98a', '#8f8f93']

export const City = memo(function City({ mirror }) {
  const { places, talks } = useCity()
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
      <Ground />
      <Buildings />
      <Landmarks />
      <Fronts />
      <Quays />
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
      <Wires />
      <People talks={talks} />
    </>
  )
})
