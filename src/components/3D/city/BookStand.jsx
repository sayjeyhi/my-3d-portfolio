import { useEffect, useMemo } from 'react'
import { BoxGeometry, MeshStandardMaterial, sRGBEncoding, TextureLoader } from 'three'
import { BOOKS, SPINE } from '@/components/2D/Resume/bookList'
import { angleAt, bend } from '../ride/map'

/** Height of a book on the stand, in metres. Larger than life, so it can be seen from the bike. */
const BOOK = 0.62
const OAK = '#8a5a35'
const DARK_OAK = '#5b3a22'

/**
 * A box with the cover wrap of a book around it. The front looks to +z and the spine is at +x, as with a book
 * that is read from right to left. The other sides are pages.
 */
function createBook([width, thickness], height) {
  const geometry = new BoxGeometry(width * height, height, thickness * height)
  const { uv } = geometry.attributes
  // Faces of a box: +x, -x, +y, -y, +z, -z. Each has 4 corners, and u goes from 0 to 1 over it.
  const parts = { 0: SPINE, 4: [0, SPINE[0]], 5: [SPINE[1], 1] }
  for (const [face, [from, to]] of Object.entries(parts))
    for (let i = face * 4; i < face * 4 + 4; i++) uv.setX(i, from + uv.getX(i) * (to - from))
  return geometry
}

/** A wooden stand at the window of the books shop, with my books on it. `place` is [u, front v, turn]. */
export function BookStand({ place: [u, front, turn], x = 0 }) {
  const [wx, wz] = bend(u, front)
  const books = useMemo(
    () =>
      BOOKS.map(book => ({
        ...book,
        geometry: createBook(book.size, BOOK),
        cover: new MeshStandardMaterial({ color: '#ffffff', roughness: 0.55 })
      })),
    []
  )
  const pages = useMemo(() => new MeshStandardMaterial({ color: '#f1ead8', roughness: 0.9 }), [])

  // The covers load after the city, so they do not make the first load longer
  useEffect(() => {
    const loader = new TextureLoader()
    for (const book of books)
      loader.load(book.wrap, texture => {
        texture.encoding = sRGBEncoding
        texture.anisotropy = 8
        book.cover.map = texture
        book.cover.needsUpdate = true
      })
    return () => {
      for (const { geometry, cover } of books) {
        geometry.dispose()
        cover.map?.dispose()
        cover.dispose()
      }
    }
  }, [books])

  const width = 3.1
  return (
    <group position={[wx, 0.08, wz]} rotation-y={turn + angleAt(u)}>
      <group position-x={x}>
        {/* Low cabinet against the wall, with a sloping board behind the books */}
        <mesh position={[0, 0.27, 0.23]} castShadow receiveShadow>
          <boxGeometry args={[width, 0.54, 0.42]} />
          <meshStandardMaterial color={OAK} roughness={0.7} />
        </mesh>
        <mesh position={[0, 0.555, 0.23]} receiveShadow>
          <boxGeometry args={[width + 0.06, 0.03, 0.46]} />
          <meshStandardMaterial color={DARK_OAK} roughness={0.6} />
        </mesh>
        <mesh position={[0, 1.02, 0.1]} rotation-x={-0.2} castShadow receiveShadow>
          <boxGeometry args={[width, 0.92, 0.04]} />
          <meshStandardMaterial color={DARK_OAK} roughness={0.65} />
        </mesh>
        {/* A lip in front, so the books do not slide down */}
        <mesh position={[0, 0.6, 0.42]}>
          <boxGeometry args={[width, 0.06, 0.025]} />
          <meshStandardMaterial color={DARK_OAK} roughness={0.6} />
        </mesh>
        {books.map(({ title, geometry, cover }, i) => (
          <mesh
            key={title}
            geometry={geometry}
            material={[cover, pages, pages, pages, cover, cover]}
            position={[(i - 1) * 0.98, 0.57 + BOOK / 2, 0.3]}
            rotation={[-0.2, (i - 1) * -0.06, 0]}
            castShadow
          />
        ))}
      </group>
    </group>
  )
}
