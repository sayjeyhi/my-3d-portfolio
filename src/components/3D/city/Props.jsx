import { useMemo } from 'react'
import { Matrix4 } from 'three'
import { Instances } from './Instances'
import { LampLight, lightGlass } from './LampLight'
import { preloadModel, useModel } from '../useModel'

/** Poly Haven models: [list of places, folder, size, height above the ground]. */
const MODELS = [
  ['lamps', 'street_lamp_01', 1.05, 0],
  ['benches', 'painted_wooden_bench', 1.15, 0.01],
  ['planters', 'planter_box_01', 1, 0.08],
  ['plants', 'potted_plant_02', 1, 0.08],
  ['tables', 'outdoor_table_chair_set_01', 1, 0.08],
  ['carts', 'CoffeeCart_01', 1.1, 0.08],
  ['barrels', 'wine_barrel_01', 1, 0.08]
]
const url = name => `/models/street/${name}.glb`

export function Props({ places }) {
  return (
    <>
      {MODELS.map(([list, name, size, lift]) => (
        <Model key={name} url={url(name)} places={places[list]} size={size} lift={lift} />
      ))}
      <LampLight places={places.lamps} />
    </>
  )
}

function Model({ url, places, size, lift }) {
  const { scene } = useModel(url)
  const parts = useMemo(() => {
    const found = []
    scene.updateMatrixWorld(true)
    scene.traverse(({ isMesh, geometry, material, matrixWorld }) => {
      if (isMesh) {
        if (material.name === 'street_lamp_01_glass') lightGlass(material)
        found.push({
          geometry,
          material,
          matrix: new Matrix4().makeScale(size, size, size).multiply(matrixWorld)
        })
      }
    })
    return found
  }, [scene])
  return parts.map((part, i) => <Instances key={i} places={places} lift={lift} {...part} />)
}
MODELS.forEach(([, name]) => preloadModel(url(name)))
