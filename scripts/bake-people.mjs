/**
 * Makes the people of the city from the Microsoft Rocketbox avatars (MIT licence):
 * `npm i --no-save meshoptimizer && node scripts/bake-people.mjs <folder with the FBX and TGA files>`.
 * An avatar and its textures are saved as `<avatar>__<file>`. The work happens in a browser, because it
 * can read TGA files and write WebP. See bake-people.page.js.
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const [folder] = process.argv.slice(2)
if (!folder) throw new Error('Usage: node scripts/bake-people.mjs <folder>')
const OUT = 'public/models/people'
const AT_ONCE = 3

const server = await createServer({ server: { port: 5291 }, logLevel: 'error' })
await server.listen()
const browser = await chromium.launch()
const files = readdirSync(folder)
const avatars = [
  ...new Set(files.filter(name => name.includes('__')).map(name => name.split('__')[0]))
]
mkdirSync(OUT, { recursive: true })

async function run(jobs) {
  const page = await browser.newPage()
  page.on('pageerror', error => console.log(error.message))
  await page.route('**/source/*', route =>
    route.fulfill({ body: readFileSync(join(folder, route.request().url().split('/').pop())) })
  )
  await page.route('**/empty.html', route =>
    route.fulfill({ contentType: 'text/html', body: '<p>' })
  )
  await page.goto('http://localhost:5291/empty.html')
  await page.addScriptTag({ url: '/scripts/bake-people.page.js', type: 'module' })
  await page.waitForFunction(() => window.bake)
  for (let job = jobs.shift(); job; job = jobs.shift()) {
    const results = await page.evaluate(
      ([kind, name, files]) => window.bake[kind](name, files),
      job
    )
    for (const [name, data] of Object.entries(results)) {
      const bytes = Buffer.from(data, 'base64')
      writeFileSync(join(OUT, name), bytes)
      console.log(name, Math.round(bytes.length / 1000), 'kB')
    }
  }
  await page.close()
}

const jobs = [
  ['clips', 'm', files],
  ['clips', 'f', files],
  ...avatars.map(name => ['avatar', name, files.filter(file => file.startsWith(`${name}__`))])
]
await Promise.all(Array.from({ length: AT_ONCE }, () => run(jobs)))
await browser.close()
await server.close()
