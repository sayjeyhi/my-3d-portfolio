/**
 * Makes the furniture and the plants of the office from models of Poly Haven (all CC0):
 * `npm i --no-save meshoptimizer && node scripts/bake-office.mjs <folder>`. The folder has one folder for each name in
 * SOURCES of bake-office.page.js, with the 1k glTF of that model as `model.gltf` and the files that belong to it.
 * The work happens in a browser, because it can read the pictures and write WebP.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, normalize } from 'node:path'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const [folder] = process.argv.slice(2)
if (!folder) throw new Error('Usage: node scripts/bake-office.mjs <folder with the models>')
const OUT = 'public/models/office'

// Its own cache, so a development server that runs at the same time keeps its files
const cacheDir = join(tmpdir(), 'bake-office')
const server = await createServer({ cacheDir, server: { port: 5294 }, logLevel: 'error' })
await server.listen()
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  page.on('pageerror', error => console.log(error.message))
  page.on('console', message => console.log(message.text()))
  await page.route('**/empty.html', route =>
    route.fulfill({ contentType: 'text/html', body: '<p>' })
  )
  await page.route('**/source/**', route => {
    const path = normalize(decodeURIComponent(new URL(route.request().url()).pathname))
    return route.fulfill({ body: readFileSync(join(folder, path.replace(/^\/source\//, ''))) })
  })
  await page.goto('http://localhost:5294/empty.html')
  await page.addScriptTag({ url: '/scripts/bake-office.page.js', type: 'module' })
  await page.waitForFunction(() => window.bakeOffice)
  mkdirSync(OUT, { recursive: true })
  const files = await page.evaluate(() => window.bakeOffice())
  for (const [name, data] of Object.entries(files)) {
    const bytes = Buffer.from(data, 'base64')
    writeFileSync(join(OUT, name), bytes)
    console.log(name, Math.round(bytes.length / 1000), 'kB')
  }
} finally {
  await browser.close()
  await server.close()
}
