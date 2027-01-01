import { memo, useEffect, useMemo } from 'react'
import { fixObstacles } from '../ride/chase'
import { parkAll, useParking } from '../ride/parking'
import { Boats } from './Boats'
import { Buildings } from './Buildings'
import { Cars } from './Cars'
import { CityLights } from './CityLights'
import { useCity } from './cityData'
import { FarCity } from './FarCity'
import { Fronts } from './Fronts'
import { Landmarks } from './Landmarks'
import { Furniture } from './Furniture'
import { Ground } from './Ground'
import { Mosquitoes } from './Mosquitoes'
import { Litter } from './Litter'
import { Ducks, Pigeons } from './Birds'
import { ParkedBikes } from './ParkedBikes'
import { People } from './People'
import { Props } from './Props'
import { Quays } from './Quays'
import { Shops } from './Shops'
import { Skyline } from './Skyline'
import { Trams } from './Tram'
import { Trees } from './Trees'
import { Water } from './Water'
import { YouLabel } from './YouLabel'
import { Wires } from './Wires'

export const City = memo(function City({ mirror }) {
  const { places, talks } = useCity()
  useEffect(() => fixObstacles(places), [places])
  useMemo(() => parkAll(places), [places])
  const parked = useParking()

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
      <Cars places={parked.cars} />
      <Pigeons />
      <Ducks />
      <Litter trees={places.trees} />
      <ParkedBikes places={parked.bikes} />
      <Boats />
      <Trams />
      <Wires />
      <People talks={talks} />
      <YouLabel />
      <Mosquitoes places={places} />
      <CityLights />
    </>
  )
})
