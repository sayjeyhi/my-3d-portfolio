import { useEffect, useMemo } from 'react'
import { Matrix4 } from 'three'
import { Instances } from './Instances'
import { heightAt } from '../ride/map'
import { createFloodlights } from './floodlights'
import { COLORS, setLights } from './lights'
import { preloadModel, useModel } from '../useModel'

/** Poly Haven models: [list of places, folder, size]. */
const MODELS = [
  ['lamps', 'street_lamp_01', 1.05],
  ['benches', 'painted_wooden_bench', 1.15],
  ['planters', 'planter_box_01', 1],
  ['plants', 'potted_plant_02', 1],
  ['tables', 'outdoor_table_chair_set_01', 1],
  ['carts', 'CoffeeCart_01', 1.1],
  ['barrels', 'wine_barrel_01', 1]
]
const url = name => `/models/street/${name}.glb`

/** Height of the lantern of a street lamp above its foot, in metres. */
const LANTERN = 3.5

/** The street lamps burn: their glass gives light. */
function lightGlass(material) {
  material.emissive.set('#ffb055')
  material.emissiveIntensity = 5
}

export function Props({ places }) {
  useEffect(
    () =>
      setLights(
        'streets',
        places.lamps.map(([x, z, , , raised = 0]) => [
          ...[x, heightAt(x, z) + raised + LANTERN, z, COLORS.lantern, 9.5, 1.5],
          { halo: 2.2, day: 0.14 }
        ])
      ),
    [places]
  )
  useEffect(() => setLights('buildings', createFloodlights()), [])
  return (
    <>
      {MODELS.map(([list, name, size]) => (
        <Model key={name} url={url(name)} places={places[list]} size={size} />
      ))}
    </>
  )
}

function Model({ url, places, size }) {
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
  return parts.map((part, i) => <Instances key={i} places={places} {...part} />)
}
MODELS.forEach(([, name]) => preloadModel(url(name)))
