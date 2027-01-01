// Fails when the first load grows over its budget. Run it after the build: node scripts/check-size.mjs [dist]
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'

const dist = process.argv[2] ?? 'dist'
const list = (folder, pattern) =>
  readdirSync(join(dist, folder))
    .filter(name => pattern.test(name))
    .map(name => join(dist, folder, name))
const gzip = files => files.reduce((sum, file) => sum + gzipSync(readFileSync(file)).length, 0)
const raw = files => files.reduce((sum, file) => sum + statSync(file).size, 0)

const shell = list('assets', /^index-.*\.(js|css)$/)
const ride = list('assets', /^Ride-.*\.js$/)
// The files that the ride loads
const assets = [
  ...list('assets', /^globe-.*\.webp$/),
  join(dist, 'models/avatar.glb'),
  join(dist, 'models/planet.glb'),
  join(dist, 'models/tulip.glb'),
  join(dist, 'models/office-final.glb'),
  join(dist, 'animations/avatar.json'),
  join(dist, 'textures/sky.hdr'),
  ...list('models/street', /\.(glb|bin|webp)$/),
  ...list('models/people', /\.(bin|webp)$/),
  ...list('models/office', /\.(bin|webp)$/),
  ...list('textures', /\.webp$/)
]
const sounds = [
  ...list('audio', /^(tram|traffic|car)\.mp3$/),
  ...['en', 'nl', 'fa', 'phone'].flatMap(name => list(`audio/talks/${name}`, /\.mp3$/))
]

// The streets and the houses of the real city, and the signs of its shops, from scripts/bake-*.mjs
const city = list('city', /\.(dat|json|webp)$/)

const kB = bytes => Math.round(bytes / 1000)
const budgets = [
  ['First page, gzip', shell, gzip(shell), 115],
  ['Ride code, gzip', ride, gzip(ride), 400],
  ['Models, textures and animations', assets, raw(assets), 17_100],
  ['City map', city, raw(city), 2_700],
  // The voices load when the bike comes close to the people, and the traffic after the first key or click
  ['Voices and traffic', sounds, raw(sounds), 24_000]
]
for (const [name, files, size, limit] of budgets) {
  const isGood = files.length > 0 && kB(size) <= limit
  console.log(`${isGood ? 'ok  ' : 'FAIL'} ${name}: ${kB(size)} kB of ${limit} kB`)
  if (!isGood) process.exitCode = 1
}

// Every file in these folders must be one that the ride loads
const files = folder =>
  readdirSync(folder, { withFileTypes: true }).flatMap(entry =>
    entry.isDirectory() ? files(join(folder, entry.name)) : join(folder, entry.name)
  )
const unused = ['models', 'textures', 'animations', 'city']
  .flatMap(folder => files(join(dist, folder)))
  .filter(file => ![...assets, ...city].includes(file) && !file.endsWith('.DS_Store'))
console.log(
  `${unused.length ? 'FAIL' : 'ok  '} Files that the ride does not load: ${unused.length}`
)
if (unused.length) {
  console.log(unused.map(file => `     ${file}`).join('\n'))
  process.exitCode = 1
}
