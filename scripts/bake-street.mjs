/**
 * Makes the cars and the pigeon of the street from models of Sketchfab (all CC BY 4.0, the authors are in the README):
 * `npm i --no-save meshoptimizer && node scripts/bake-street.mjs <folder>`. The folder has one GLB file for each name
 * in SOURCES. The work happens in a browser, because it can read the pictures and write WebP. See bake-street.page.js.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { createServer } from 'vite'

/** Name of the file, and the number of the model on sketchfab.com/3d-models. */
const SOURCES = {
  hatch: '055ff8a21b8d4d279debca089e2fafcd',
  sedan: '7fd6e15785fa4aa9bfd6e31eb7c97ba6',
  suv: '2866efdfa943484391ef8313768e074d',
  smart: '25c6874d173a4f6ca63e150bbd505686',
  van: 'f69de1315bb049c8946d57f6006acd73',
  pigeon: '869b3e61e59f415a870fb1c63d2e7e1c'
}
const [folder] = process.argv.slice(2)
if (!folder)
  throw new Error(
    `Usage: node scripts/bake-street.mjs <folder with ${Object.keys(SOURCES).join('.glb, ')}.glb>`
  )
const OUT = 'public/models/street'

// Its own cache, so a development server that runs at the same time keeps its files
const cacheDir = join(tmpdir(), 'bake-street')
const server = await createServer({ cacheDir, server: { port: 5293 }, logLevel: 'error' })
await server.listen()
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  page.on('pageerror', error => console.log(error.message))
  page.on('console', message => console.log(message.text()))
  await page.route('**/empty.html', route =>
    route.fulfill({ contentType: 'text/html', body: '<p>' })
  )
  await page.route('**/source/*.glb', route =>
    route.fulfill({ body: readFileSync(join(folder, route.request().url().split('/').pop())) })
  )
  await page.goto('http://localhost:5293/empty.html')
  await page.addScriptTag({ url: '/scripts/bake-street.page.js', type: 'module' })
  await page.waitForFunction(() => window.bakeStreet)
  mkdirSync(OUT, { recursive: true })
  const files = await page.evaluate(() => window.bakeStreet())
  for (const [name, data] of Object.entries(files)) {
    const bytes = Buffer.from(data, 'base64')
    writeFileSync(join(OUT, name), bytes)
    console.log(name, Math.round(bytes.length / 1000), 'kB')
  }
} finally {
  await browser.close()
  await server.close()
}
