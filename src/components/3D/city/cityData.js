import { useLoader } from '@react-three/fiber'
import { FileLoader, Loader } from 'three'
import { readCity } from '../ride/map'
import { readAround } from './around'
import { readShops } from './realShops'

const URL = '/city/amsterdam.dat'
const AROUND = '/city/around.dat'
const SHOPS = '/city/shops.json'

/** Loads one file as the type, with the loading bar. */
const load = (manager, url, type) => new FileLoader(manager).setResponseType(type).loadAsync(url)

/** Loads the map and the real shops on it. The functions of `ride/map` work when it is there. */
class CityLoader extends Loader {
  load(url, onLoad, _, onError) {
    // The loading bar waits for the reading too
    this.manager.itemStart('city')
    const done = () => this.manager.itemEnd('city')
    Promise.all([load(this.manager, url, 'arraybuffer'), load(this.manager, SHOPS, 'json')])
      .then(([file, shops]) => (readShops(shops), readCity(file)))
      .then(city => (done(), onLoad(city)))
      .catch(error => (done(), onError(error)))
  }
}

/** The data of the city, see `getCity`. The component waits until it is there. */
export const useCity = () => useLoader(CityLoader, URL)
useLoader.preload(CityLoader, URL)

/** Loads the city around the ride. */
class AroundLoader extends Loader {
  load(url, onLoad, _, onError) {
    load(this.manager, url, 'arraybuffer').then(readAround).then(onLoad, onError)
  }
}

/** The data of the city around the ride, see `readAround`. The component waits until it is there. */
export const useAround = () => useLoader(AroundLoader, AROUND)
useLoader.preload(AroundLoader, AROUND)
