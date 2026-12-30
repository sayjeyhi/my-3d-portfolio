// Measures the first load of a public site in a browser: node scripts/check-transfer.mjs <url> [dist]
// With `dist` it first waits until the site serves that build.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { chromium } from 'playwright'

const LIMIT = 15_000_000
const [url, dist] = process.argv.slice(2)
if (!url) throw new Error('Usage: node scripts/check-transfer.mjs <url> [dist]')

if (dist) {
  const [script] = readFileSync(join(dist, 'index.html'), 'utf8').match(/assets\/index-\w+\.js/)
  const isLive = async () => {
    const answer = await fetch(`${url}?${Date.now()}`).catch(() => null)
    return answer?.ok && (await answer.text()).includes(script)
  }
  for (let i = 0; !(await isLive()); i++) {
    if (i === 40) throw new Error(`${url} does not serve ${script} after 10 minutes`)
    await wait(15_000)
  }
}

const browser = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
})
const page = await browser.newPage({ viewport: { width: 640, height: 360 } })
const network = await page.context().newCDPSession(page)
await network.send('Network.enable')
const files = new Map()
const { origin } = new URL(url)
network.on('Network.responseReceived', ({ requestId, response }) => {
  if (new URL(response.url).origin !== origin) return
  const encoding = Object.entries(response.headers).find(
    ([name]) => name.toLowerCase() === 'content-encoding'
  )?.[1]
  files.set(requestId, { url: response.url, status: response.status, encoding, size: 0 })
})
network.on('Network.loadingFinished', ({ requestId, encodedDataLength }) => {
  if (files.has(requestId)) files.get(requestId).size = encodedDataLength
})
await page.goto(url)
await page.waitForSelector('.arrival--ready', { state: 'attached', timeout: 180_000 })
await page.waitForLoadState('networkidle').catch(() => {})
await browser.close()

const all = [...files.values()].sort((a, b) => b.size - a.size)
const total = all.reduce((sum, { size }) => sum + size, 0)
const problems = all
  .filter(({ status }) => status >= 400)
  .map(({ url, status }) => `${status} for ${url}`)
for (const { url, encoding } of all) {
  if (/\.(js|css)(\?|$)/.test(url) && !/^(br|gzip|zstd)$/.test(encoding ?? ''))
    problems.push(`no compression for ${url}`)
}
if (total > LIMIT) problems.push(`more than ${LIMIT} bytes`)

console.log(`${all.length} files, ${total} bytes of ${LIMIT}`)
if (problems.length) {
  for (const { url, size, encoding } of all) console.log(size, encoding ?? '-', url)
  console.error(`FAIL\n${problems.join('\n')}`)
  process.exitCode = 1
}
