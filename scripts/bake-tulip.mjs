/**
 * Makes the tulip of the game from an FBX file with one mesh and one picture:
 * `npm i --no-save meshoptimizer && node scripts/bake-tulip.mjs <file.fbx>`.
 * The work happens in a browser, because it can read the picture. See bake-tulip.page.js.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const [file] = process.argv.slice(2)
if (!file) throw new Error('Usage: node scripts/bake-tulip.mjs <file.fbx>')
const OUT = 'public/models/tulip.glb'

// Its own cache, so a development server that runs at the same time keeps its files
const cacheDir = join(tmpdir(), 'bake-tulip')
const server = await createServer({ cacheDir, server: { port: 5292 }, logLevel: 'error' })
await server.listen()
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  page.on('pageerror', error => console.log(error.message))
  await page.route('**/empty.html', route =>
    route.fulfill({ contentType: 'text/html', body: '<p>' })
  )
  await page.route('**/source.fbx', route => route.fulfill({ body: readFileSync(file) }))
  await page.goto('http://localhost:5292/empty.html')
  await page.addScriptTag({ url: '/scripts/bake-tulip.page.js', type: 'module' })
  await page.waitForFunction(() => window.bakeTulip)
  const { data, report } = await page.evaluate(() => window.bakeTulip('/source.fbx'))
  const bytes = Buffer.from(data, 'base64')
  writeFileSync(OUT, bytes)
  console.log(report.join('\n'))
  console.log(OUT, Math.round(bytes.length / 1000), 'kB')
} finally {
  await browser.close()
  await server.close()
}
