import { useLoader } from '@react-three/fiber'
import { FileLoader, Loader } from 'three'
import { readCity } from '../ride/map'

const URL = '/city/amsterdam.dat'

/** Loads the map. The functions of `ride/map` work when it is there. */
class CityLoader extends Loader {
  load(url, onLoad, onProgress, onError) {
    // The loading bar waits for the reading too
    this.manager.itemStart('city')
    const done = () => this.manager.itemEnd('city')
    new FileLoader(this.manager).setResponseType('arraybuffer').load(
      url,
      file =>
        readCity(file)
          .then(city => (done(), onLoad(city)))
          .catch(error => (done(), onError(error))),
      onProgress,
      error => (done(), onError(error))
    )
  }
}

/** The data of the city, see `getCity`. The component waits until it is there. */
export const useCity = () => useLoader(CityLoader, URL)
useLoader.preload(CityLoader, URL)
