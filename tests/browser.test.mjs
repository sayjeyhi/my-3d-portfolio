// Plays the game in a real browser, on a build with `window.ride`. Run: npm run test:browser
// GPU=1 uses the graphics card and draws. SHOTS=folder then saves a picture of each place.
// Without it nothing is drawn, because a processor needs seconds for each picture. The tests read the
// places of the camera and the objects and the state of the game, not the picture.
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import { chromium, devices } from 'playwright'
import { build, preview } from 'vite'
import { heightAt, unbend } from '../src/components/3D/ride/map.js'

const SLOW = { timeout: 180_000 }
const RIGHT = Math.PI / 2
const outDir = mkdtempSync(join(tmpdir(), 'ride-'))
let server, browser, url

before(async () => {
  await build({ mode: 'test', logLevel: 'error', build: { outDir, emptyOutDir: true } })
  server = await preview({ build: { outDir }, preview: { port: 5290 } })
  url = server.resolvedUrls.local[0]
  browser = await chromium.launch({
    args: process.env.GPU
      ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']
      : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  })
}, SLOW)

after(async () => {
  await browser?.close()
  server?.httpServer.close()
  rmSync(outDir, { recursive: true, force: true })
})

/** A page of its own, without the chat widget. `errors` collects what goes wrong in it. */
async function open(options = {}, prepare = () => {}) {
  const context = await browser.newContext({ viewport: { width: 640, height: 360 }, ...options })
  const page = await context.newPage()
  page.setDefaultTimeout(120_000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.route('**/metasouls-widget*/**', route => route.abort())
  if (!process.env.GPU)
    await page.addInitScript(() => {
      const { prototype } = window.WebGL2RenderingContext
      for (const name of Object.getOwnPropertyNames(prototype))
        if (/^draw(Arrays|Elements|RangeElements)/.test(name)) prototype[name] = () => {}
    })
  await prepare(page)
  await page.goto(url)
  return { page, context, errors }
}

/** Waits until the city is there, and puts the visitor on the bike. */
async function startRide(page, isThirdPerson = false) {
  await page.waitForSelector('.arrival--ready', { state: 'attached' })
  await page.evaluate(isThirdPerson => {
    const { journey, resetBike } = window.ride
    Object.assign(journey, { phase: 'ride', walk: 1, walkTarget: 1, dive: 1, isThirdPerson })
    resetBike()
  }, isThirdPerson)
  await page.waitForFunction(() => window.ride.camera)
  await page.waitForSelector('text=/12/', { state: 'attached' })
}

const saved = page => page.evaluate(() => JSON.parse(window.localStorage.getItem('amsterdam-ride')))

/**
 * Puts the bike at a place and turns the camera to both ends. With `follow` the bike stays next to a thing
 * that moves: `ahead` metres in front of it. Checks each frame and returns the kinds of obstacles near the bike.
 */
async function sweep(page, name, place, follow) {
  await page.evaluate(
    ({ place, follow }) => {
      const { bike, camera, obstacles, resetBike, unbend } = window.ride
      const frames = (window.frames = [])
      const id = (window.sweepId = (window.sweepId ?? 0) + 1)
      const stay = () => {
        const { x, z } = obstacles[follow.list][follow.index]
        resetBike({ ...place, u: unbend(x, z)[0] + follow.ahead })
      }
      const measure = () => {
        if (window.sweepId !== id) return
        const { x, y, z } = camera.position
        const near = Object.entries(obstacles).flatMap(([list, all]) =>
          all
            .filter(thing => Math.hypot(thing.x - bike.x, thing.z - bike.z) < 7)
            .map(thing => ({ list, gap: Math.hypot(thing.x - x, thing.z - z) - thing.radius }))
        )
        frames.push({
          camera: [x, y, z],
          around: Math.atan2(bike.x - x, bike.z - z) - bike.heading,
          near: near.map(({ list }) => list),
          // Close to the rider the camera is higher than people
          inside: near.filter(
            ({ list, gap }) =>
              gap < -0.02 && !(y > 2.05 && ['walkers', 'cyclists', 'talkers'].includes(list))
          )
        })
        if (follow) stay()
        window.requestAnimationFrame(measure)
      }
      if (follow) stay()
      else resetBike(place)
      // The camera needs a moment to come to the new place
      window.setTimeout(measure, 1500)
    },
    { place, follow }
  )
  const { width, height } = page.viewportSize()
  for (const [x, y] of [
    [2, height / 2],
    [width - 2, height / 2],
    [width - 2, height - 2],
    [2, height - 2],
    [2, 2]
  ]) {
    await page.mouse.move(x, y)
    const from = await page.evaluate(() => window.frames.length)
    await page.waitForFunction(from => window.frames.length > from + 40, from)
    if (process.env.SHOTS)
      await page.screenshot({ path: join(process.env.SHOTS, `${name}-${x}-${y}.png`) })
  }
  const frames = await page.evaluate(() => {
    window.sweepId++
    return window.frames
  })
  for (const { camera, inside } of frames) {
    assert.deepEqual(inside, [], `${name}: the camera is in an object`)
    const ground = heightAt(...unbend(camera[0], camera[2]))
    assert.ok(camera[1] > ground + 1.5, `${name}: the camera is as low as a parked bike`)
  }
  const around = frames.map(frame => Math.atan2(Math.sin(frame.around), Math.cos(frame.around)))
  assert.ok(Math.min(...around) < -0.8 && Math.max(...around) > 0.8, `${name}: not at both ends`)
  return new Set(frames.flatMap(frame => frame.near))
}

test('the camera behind the rider never enters an object', SLOW, async t => {
  const { page, context, errors } = await open()
  await startRide(page, true)

  await t.test('the signpost', async () => {
    await page.waitForFunction(() => window.ride.obstacles.signs.length)
    assert.ok((await sweep(page, 'sign')).has('signs'))
  })
  await t.test('parked bikes and trees', async () => {
    assert.ok((await sweep(page, 'bikes', { u: 12, v: 4.8, turn: RIGHT })).has('fixed'))
  })
  await t.test('a pedestrian', async () => {
    const index = await page.evaluate(() =>
      window.ride.obstacles.walkers.findIndex(({ v, x }) => v < 2.3 && x < 1e5)
    )
    const place = { v: 2.3, turn: RIGHT }
    const near = await sweep(page, 'walker', place, { list: 'walkers', index, ahead: 2.4 })
    assert.ok(near.has('walkers'))
  })
  await t.test('a cyclist', async () => {
    // Cyclists change their lane at the ends of the street, so there is not always one in this lane
    const found = await page.waitForFunction(
      () => {
        const isHere = ({ v, x }) => v > 3 && v < 4 && x < 1e5
        return window.ride.obstacles.cyclists.findIndex(isHere) + 1
      },
      null,
      { timeout: 90_000 }
    )
    const index = (await found.jsonValue()) - 1
    const place = { v: 3.9, turn: RIGHT }
    const near = await sweep(page, 'cyclist', place, { list: 'cyclists', index, ahead: 2.4 })
    assert.ok(near.has('cyclists'))
  })
  await t.test('a tram', async () => {
    // The circle in the middle of the second car
    const follow = { list: 'trams', index: 7, ahead: 0 }
    const near = await sweep(page, 'tram', { v: 54, turn: RIGHT }, follow)
    assert.ok(near.has('trams'))
  })
  assert.deepEqual(errors, [])
  await context.close()
})

test('no view at the ends of the streets shows an empty place', SLOW, async () => {
  const { page, context, errors } = await open()
  await startRide(page)
  const ends = [-70, 22, 74].flatMap(u => [
    [u, -26, Math.PI],
    [u, 53.4, 0]
  ])
  const along = [3.4, 26, 53.4, -26].flatMap(v => [
    [107, v, RIGHT],
    [-107, v, -RIGHT]
  ])
  for (const [u, v, turn] of [...ends, ...along]) {
    // Each ray from the eyes to a point under the horizon must find a street, a house or the water
    const missing = await page.evaluate(
      async place => {
        window.ride.resetBike(place)
        await new Promise(done => window.setTimeout(done, 700))
        const { camera, scene, raycaster } = window.ride
        const solid = []
        scene.traverseVisible(thing => {
          const isSky = thing.material?.side === 1
          if (thing.isMesh && !thing.isSkinnedMesh && !thing.isInstancedMesh && !isSky)
            solid.push(thing)
        })
        const holes = []
        for (let x = -0.95; x < 1; x += 0.19) {
          for (let y = -0.95; y < 0.6; y += 0.1) {
            raycaster.setFromCamera({ x, y }, camera)
            if (raycaster.ray.direction.y > -0.02) continue
            if (!raycaster.intersectObjects(solid, false).length)
              holes.push([x.toFixed(2), y.toFixed(2)])
          }
        }
        return holes
      },
      { u, v, turn }
    )
    assert.deepEqual(missing, [], `from ${u}, ${v}`)
  }
  assert.deepEqual(errors, [])
  await context.close()
})

test('keys ride the bike, and the game remembers a tulip and a stop', SLOW, async () => {
  const { page, context, errors } = await open()
  await startRide(page)
  await page.keyboard.down('w')
  await page.waitForFunction(() => window.ride.bike.speed > 2)
  await page.keyboard.up('w')
  await page.keyboard.press('c')
  await page.waitForFunction(() => window.ride.journey.isThirdPerson)

  await page.evaluate(() => window.ride.goToStop('projects'))
  await page.waitForSelector('text=Open Projects')
  await page.keyboard.press('Enter')
  await page.waitForSelector('dialog[open]')
  await page.waitForFunction(() => window.ride.journey.blur.corners === 1)
  await page.keyboard.press('Escape')
  await page.waitForSelector('dialog', { state: 'detached' })
  await page.evaluate(() => window.ride.resetBike({ u: 14, v: 3.4, turn: Math.PI / 2 }))
  const before = await saved(page)
  assert.ok(before.stops.includes('projects'))

  await page.reload()
  await page.waitForSelector('.arrival--ready', { state: 'attached' })
  assert.deepEqual((await saved(page)).stops, before.stops)
  assert.deepEqual(errors, [])
  await context.close()
})

test('the menu and the chat wait for the office', SLOW, async () => {
  const { page, context, errors } = await open()
  await page.waitForSelector('[data-phase=dive]', { state: 'attached' })
  const chat = await page.evaluate(() => {
    const host = document.createElement('div')
    host.setAttribute('data-metasouls-widget', '')
    document.body.append(host)
    return window.getComputedStyle(host).display
  })
  assert.equal(chat, 'none')
  assert.equal(await page.locator('#menu-button').count(), 0)
  await startRide(page)
  await page.waitForSelector('#menu-button')
  const display = () =>
    window.getComputedStyle(document.querySelector('[data-metasouls-widget]')).display === 'block'
  await page.waitForFunction(display)
  assert.deepEqual(errors, [])
  await context.close()
})

test(
  'a question takes the corner of the speed and the chat, and slows the bike',
  SLOW,
  async () => {
    const { page, context, errors } = await open()
    await startRide(page)
    const speed = page.locator('text=km/h')
    await speed.waitFor()
    await page.evaluate(() => {
      const host = document.createElement('div')
      host.setAttribute('data-metasouls-widget', '')
      document.body.append(host)
      // Next to somebody with a free street in front of the bike
      const { u } = window.ride.obstacles.talkers.find(({ name }) => name === 'noor')
      window.ride.resetBike({ u: u + 3, v: 3.8, turn: -Math.PI / 2 })
    })
    await page.waitForSelector('[aria-label="Your answer"]')
    assert.equal(await speed.count(), 0)
    const display = () =>
      page.evaluate(
        () => window.getComputedStyle(document.querySelector('[data-metasouls-widget]')).display
      )
    assert.equal(await display(), 'none')
    await page.waitForFunction(() => window.ride.journey.blur.dialogue === 1)

    await page.evaluate(() => (window.ride.bike.speed = 5))
    await page.waitForFunction(() => window.ride.bike.speed <= 1.5)
    assert.ok(await page.evaluate(() => window.ride.bike.speed > 1), 'the bike stopped')
    await page.keyboard.press('1')
    await page.waitForSelector('[aria-label="Your answer"]', { state: 'detached' })
    // The corner is free again while the two speak, and the rider looks at the other person
    await speed.waitFor()
    assert.equal(await display(), 'block')
    await page.waitForFunction(() => {
      const { bike, camera, journey, obstacles } = window.ride
      const { x, z } = obstacles.talkers.find(({ name }) => name === 'noor')
      const { elements } = camera.matrixWorld
      const [toX, toZ] = [x - camera.position.x, z - camera.position.z]
      const along = -(elements[8] * toX + elements[10] * toZ) / Math.hypot(toX, toZ)
      const side = Math.sin(Math.atan2(x - bike.x, z - bike.z) - bike.heading)
      return along > 0.97 && Math.sign(journey.gaze) === Math.sign(side)
    })

    // Nobody speaks from behind the rider
    await page.evaluate(() => window.ride.resetBike())
    await page.waitForFunction(() => window.ride.journey.gaze === 0)
    await page.evaluate(() => {
      const { u } = window.ride.obstacles.talkers.find(({ name }) => name === 'femke')
      window.ride.resetBike({ u: u + 3, v: 3.8, turn: Math.PI / 2 })
    })
    await page.waitForTimeout(6000)
    assert.equal(await page.locator('text=/^[“"]/').count(), 0)

    await page.evaluate(() => window.ride.resetBike())
    await page.waitForSelector('[data-dialogue]', { state: 'detached' })
    await speed.waitFor()
    assert.equal(await display(), 'block')
    await page.waitForFunction(() => window.ride.journey.blur.dialogue === 0)
    assert.deepEqual(errors, [])
    await context.close()
  }
)

test(
  'a drag with the mouse looks behind the rider, and the ride turns the view back',
  SLOW,
  async () => {
    const { page, context, errors } = await open()
    await startRide(page)
    /** Waits until the camera looks along the bike (1) or against it (-1). */
    const looks = way =>
      page.waitForFunction(way => {
        const { bike, camera } = window.ride
        const { elements } = camera.matrixWorld
        const along = -elements[8] * Math.sin(bike.heading) - elements[10] * Math.cos(bike.heading)
        return along * way > 0.8
      }, way)
    await looks(1)
    await page.mouse.move(60, 180)
    await page.mouse.down()
    await page.mouse.move(560, 180, { steps: 5 })
    await page.mouse.up()
    await page.mouse.move(320, 180)
    await looks(-1)
    await page.keyboard.down('w')
    await looks(1)
    assert.deepEqual(errors, [])
    await context.close()
  }
)

test('a finger on the buttons of a phone rides and brakes', SLOW, async () => {
  const { defaultBrowserType, ...phone } = devices['iPhone 14 Pro']
  const { page, context, errors } = await open({ ...phone, deviceScaleFactor: 1 })
  await page.locator('text=Start the ride').tap()
  await startRide(page)
  const touch = await context.newCDPSession(page)
  const hold = async name => {
    const button = page.getByRole('button', { name, exact: true })
    const { x, y, width, height } = await button.boundingBox()
    const touchPoints = [{ x: x + width / 2, y: y + height / 2 }]
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints })
  }
  const release = () =>
    touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await hold('Ride')
  await page.waitForFunction(() => window.ride.bike.speed > 2)
  await release()
  await hold('Brake')
  await page.waitForFunction(() => window.ride.bike.speed < 0.1)
  await release()
  assert.deepEqual(errors, [])
  await context.close()
})

test('the buttons of a phone also work with a keyboard and with a switch', SLOW, async () => {
  const { defaultBrowserType, ...phone } = devices['iPhone 14 Pro']
  const { page, context, errors } = await open({ ...phone, deviceScaleFactor: 1 })
  await page.locator('text=Start the ride').tap()
  await startRide(page)
  const button = name => page.getByRole('button', { name, exact: true })
  const isPressed = name => button(name).getAttribute('aria-pressed')
  const tabTo = async name => {
    for (let i = 0; i < 30; i++) {
      if (await button(name).evaluate(item => item === document.activeElement)) return
      await page.keyboard.press('Tab')
    }
    assert.fail(`the Tab key does not reach ${name}`)
  }
  const speeds = test => page.waitForFunction(test)

  await tabTo('Ride')
  await page.keyboard.down('Enter')
  await speeds(() => window.ride.bike.speed > 2)
  assert.equal(await isPressed('Ride'), 'true')
  await page.keyboard.up('Enter')
  assert.equal(await isPressed('Ride'), 'false')

  for (const [name, sign] of [
    ['Steer left', 1],
    ['Steer right', -1]
  ]) {
    await tabTo(name)
    await page.keyboard.down(' ')
    await page.waitForFunction(sign => window.ride.bike.steer * sign > 0.05, sign)
    assert.equal(await isPressed(name), 'true')
    // The button lets go when the focus leaves it
    await page.keyboard.press('Tab')
    assert.equal(await isPressed(name), 'false')
    await page.keyboard.up(' ')
    await page.waitForFunction(() => Math.abs(window.ride.bike.steer) < 0.05)
  }

  // A switch only clicks: the first click holds the button, the next one lets it go
  await page.evaluate(() => window.ride.resetBike())
  await button('Ride').evaluate(item => item.click())
  await speeds(() => window.ride.bike.speed > 2)
  await button('Ride').evaluate(item => item.click())
  assert.equal(await isPressed('Ride'), 'false')

  await tabTo('Brake')
  await page.keyboard.down('Enter')
  await speeds(() => window.ride.bike.speed < 0.1)
  await page.keyboard.up('Enter')
  assert.deepEqual(errors, [])
  await context.close()
})

test('lost graphics give a message, and graphics that come back do not', SLOW, async () => {
  const { page, context } = await open()
  await startRide(page)
  await page.evaluate(() => {
    const gl = document.querySelector('canvas').getContext('webgl2')
    window.graphics = gl.getExtension('WEBGL_lose_context')
    window.graphics.loseContext()
  })
  await page.waitForTimeout(500)
  await page.evaluate(() => window.graphics.restoreContext())
  await page.waitForTimeout(3500)
  assert.equal(await page.locator('text=The picture stopped').count(), 0)

  await page.evaluate(() => window.graphics.loseContext())
  await page.waitForSelector('text=The picture stopped')
  assert.ok(await page.locator('text=Continue the ride').isVisible())
  await page.click('text=Open the page without 3D')
  await page.waitForURL('**/?lightweight=true')
  await context.close()
})

test('the colours of the scene are linear, so they are not too light', SLOW, async () => {
  const { page, context } = await open()
  await startRide(page)
  const reds = await page.evaluate(() => {
    const reds = []
    window.ride.scene.traverse(({ material }) => {
      // The sea of the globe is #2f77a8
      if (material?.color?.getHexString() === '2f77a8') reds.push(material.color.r)
    })
    return reds
  })
  assert.ok(reds.length > 0)
  for (const red of reds) assert.ok(Math.abs(red - 0.028) < 0.002, `red is ${red}`)
  await context.close()
})

test('a phone on its side shows the start button and rides', SLOW, async () => {
  const { page, context, errors } = await open({
    viewport: { width: 874, height: 292 },
    hasTouch: true,
    isMobile: true
  })
  await page.locator('text=Start the ride').tap()
  const button = page.getByRole('button', { name: 'Ride through Amsterdam' })
  await button.waitFor()
  // The card moves up while it appears
  await page.waitForFunction(() => {
    const button = [...document.querySelectorAll('button')].find(item =>
      item.textContent.includes('Ride through Amsterdam')
    )
    return button?.getBoundingClientRect().bottom <= window.innerHeight
  })
  await button.tap()
  await page.waitForFunction(() => window.ride.journey.phase === 'ride')
  const canvas = await page.locator('canvas').first().boundingBox()
  assert.equal(canvas.height, 292)
  assert.deepEqual(errors, [])
  await context.close()
})

test('a file that does not load gives a message and a way to continue', SLOW, async () => {
  const { page, context } = await open({}, page =>
    page.route('**/models/rider.glb', route => route.abort())
  )
  await page.waitForSelector('text=The ride did not load')
  assert.ok(await page.locator('text=Open the page without 3D').isVisible())
  await context.close()
})

test('a browser without 3D gives a message and the page without 3D', SLOW, async () => {
  const { page, context, errors } = await open({}, page =>
    page.addInitScript(() => {
      window.HTMLCanvasElement.prototype.getContext = () => null
    })
  )
  await page.waitForSelector('text=This browser cannot show 3D graphics')
  await page.click('text=Open the page without 3D')
  await page.waitForURL('**/?lightweight=true')
  await page.waitForSelector('text=Jafar')
  assert.deepEqual(errors, [])
  await context.close()
})
