import { useLoader } from '@react-three/fiber'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

const setUp = loader => loader.setMeshoptDecoder(MeshoptDecoder)

/** A GLB file with its `nodes` and `materials`. The decoder is in the bundle, so no other server is needed. */
export const useModel = url => useLoader(GLTFLoader, url, setUp)

export const preloadModel = url => useLoader.preload(GLTFLoader, url, setUp)
