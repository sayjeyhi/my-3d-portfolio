/**
 * Takes the picture of the globe that the page shows while the ride loads. It is the first view of the ride itself, so
 * run it again after a change of the city, the globe or that view.
 * Run: npm run dev, and then: node scripts/globe-picture.mjs <address of the dev server>
 */
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const address = process.argv[2] ?? 'http://localhost:5173/'
const browser = await chromium.launch({
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']
})
// The page shows the picture as high as the window, so it is wide enough for the widest windows
const page = await browser.newPage({
  viewport: { width: 1680, height: 720 },
  deviceScaleFactor: 2
})
await page.route('**/metasouls-widget*/**', route => route.abort())
await page.goto(address)
await page.waitForSelector('.arrival--ready', { state: 'attached', timeout: 120_000 })
await page.evaluate(() =>
  setInterval(() => Object.assign(window.ride.journey, { phase: 'dive', dive: 0 }), 4)
)
await page.addStyleTag({
  content: 'body * { visibility: hidden !important } canvas { visibility: visible !important }'
})
await page.waitForTimeout(3000)
const shot = await page.screenshot({ type: 'png' })
const picture = await page.evaluate(
  async data => {
    const image = await createImageBitmap(await (await fetch(data)).blob())
    const canvas = document.createElement('canvas')
    Object.assign(canvas, { width: image.width, height: image.height })
    canvas.getContext('2d').drawImage(image, 0, 0)
    return canvas.toDataURL('image/webp', 0.8)
  },
  `data:image/png;base64,${shot.toString('base64')}`
)
await browser.close()
writeFileSync(
  fileURLToPath(new URL('../src/assets/globe.webp', import.meta.url)),
  Buffer.from(picture.split(',')[1], 'base64')
)
