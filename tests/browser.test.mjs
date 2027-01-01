// Plays the game in a real browser, on a build with `window.ride`. Run: npm run test:browser
// GPU=1 uses the graphics card and draws. SHOTS=folder then saves a picture of each place.
// Without it nothing is drawn, because a processor needs seconds for each picture. The tests read the
// places of the camera and the objects and the state of the game, not the picture.
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import { chromium, devices } from 'playwright'
import { build, preview } from 'vite'
import {
  fenceNear,
  frame,
  getCity,
  heightAt,
  isFree,
  LANDMARKS,
  placeNear,
  readCity
} from '../src/components/3D/ride/map.js'

await readCity(readFileSync('public/city/amsterdam.dat'))

const SLOW = { timeout: 180_000 }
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
 * that moves: `ahead` metres in front of it and `aside` metres to its left. Checks each frame and returns the kinds of obstacles near the bike.
 */
async function sweep(page, name, place, follow) {
  await page.evaluate(
    ({ place, follow }) => {
      const { bike, camera, map, obstacles, resetBike } = window.ride
      const frames = (window.frames = [])
      const id = (window.sweepId = (window.sweepId ?? 0) + 1)
      const stay = () => {
        const { list, index, ahead = 0, aside = 0 } = follow
        const { x, z, turn } = obstacles[list][index]
        const [sin, cos] = [Math.sin(turn), Math.cos(turn)]
        const next = [aside, -aside]
          .map(side => ({ x: x + sin * ahead + cos * side, z: z + cos * ahead - sin * side, turn }))
          .find(({ x, z }) => map.isFree(x, z))
        if (next) resetBike(next)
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
    const ground = heightAt(camera[0], camera[2])
    assert.ok(camera[1] > ground + 1.5, `${name}: the camera is as low as a parked bike`)
  }
  const around = frames.map(frame => Math.atan2(Math.sin(frame.around), Math.cos(frame.around)))
  assert.ok(Math.min(...around) < -0.8 && Math.max(...around) > 0.8, `${name}: not at both ends`)
  return new Set(frames.flatMap(frame => frame.near))
}

test('the camera behind the rider never enters an object', SLOW, async t => {
  const { page, context, errors } = await open()
  await startRide(page, true)

  await t.test('parked bikes and trees', async () => {
    assert.ok((await sweep(page, 'bikes', { x: 136, z: 124, turn: Math.PI / 2 })).has('fixed'))
  })
  /** Number of somebody close to the bike with a free street in front. */
  const findPerson = async list => {
    await page.evaluate(() => window.ride.resetBike())
    const found = await page.waitForFunction(list => {
      const { bike, map, obstacles } = window.ride
      const isGood = ({ x, z, turn }) =>
        Math.hypot(x - bike.x, z - bike.z) < 60 &&
        [2, 4, 6, 8, 10].every(way =>
          map.isFree(x + Math.sin(turn) * way, z + Math.cos(turn) * way)
        )
      return obstacles[list].findIndex(isGood) + 1
    }, list)
    return (await found.jsonValue()) - 1
  }
  for (const list of ['walkers', 'cyclists'])
    await t.test(`one of the ${list}`, async () => {
      const near = await sweep(page, list, undefined, {
        list,
        index: await findPerson(list),
        ahead: 2.4
      })
      assert.ok(near.has(list))
    })
  await t.test('a tram', async () => {
    // A part of a tram with a free street next to it, now and in the next seconds
    const found = await page.waitForFunction(() => {
      const { map, obstacles } = window.ride
      const isGood = ({ x, z, turn }) =>
        [0, 10, 20, 30].every(way => {
          const [sin, cos] = [Math.sin(turn), Math.cos(turn)]
          return map.isFree(x + sin * way + cos * 2.6, z + cos * way - sin * 2.6)
        })
      return obstacles.trams.findIndex(isGood) + 1
    })
    const index = (await found.jsonValue()) - 1
    const near = await sweep(page, 'tram', undefined, { list: 'trams', index, aside: 2.6 })
    assert.ok(near.has('trams'))
  })
  assert.deepEqual(errors, [])
  await context.close()
})

test('no view at the ends of the streets shows an empty place', SLOW, async () => {
  const { page, context, errors } = await open()
  await startRide(page)
  // Streets that go to the end of the map, on all its sides, and the view over the canal
  const { nodes, parts } = getCity()
  const ends = parts
    .filter(({ isRide, length }) => isRide && length > 4)
    .flatMap(({ from, dx, dz, length }) =>
      [1, -1].map(way => ({
        x: nodes[from].x + (dx * length) / 2,
        z: nodes[from].z + (dz * length) / 2,
        turn: Math.atan2(dx * way, dz * way)
      }))
    )
    .filter(
      ({ x, z, turn }) =>
        isFree(x, z) &&
        fenceNear(x, z, 14)?.room > 3 &&
        Math.cos(turn - fenceNear(x, z, 14).turn) > 0.7
    )
  assert.ok(ends.length > 10)
  // On the last bridge of Singel, with the view to the end of the canal. There, a house must be above the horizon too
  const down = frame.fromFrame(0, 1).map((value, i) => value - frame.center[i])
  const bridge = placeNear(...frame.fromFrame(-268, 446))
  const canal = { ...bridge, turn: Math.atan2(...down), highest: 0.06 }
  const some = ends.filter((_, i) => i % Math.ceil(ends.length / 12) === 0)
  for (const { x, z, turn, highest } of [...some, canal]) {
    // Each ray from the eyes to a point under the horizon must find a street, a house or the water
    const missing = await page.evaluate(
      async place => {
        window.ride.resetBike(place)
        await new Promise(done => window.setTimeout(done, 700))
        const { camera, scene, raycaster } = window.ride
        const solid = []
        scene.traverseVisible(thing => {
          const isSky = thing.material?.side === 1
          // Of the things with many copies, only the houses at the edge of the map count
          const isCopy =
            thing.isInstancedMesh &&
            [thing.material].flat()[0].customProgramCacheKey() !== 'simple-house'
          if (thing.isMesh && !thing.isSkinnedMesh && !isCopy && !isSky) solid.push(thing)
        })
        const holes = []
        for (let x = -0.95; x < 1; x += 0.19) {
          for (let y = -0.95; y < 0.6; y += 0.1) {
            raycaster.setFromCamera({ x, y }, camera)
            if (raycaster.ray.direction.y > place.highest) continue
            if (!raycaster.intersectObjects(solid, false).length)
              holes.push([x.toFixed(2), y.toFixed(2)])
          }
        }
        return holes
      },
      { x, z, turn, highest: highest ?? -0.02 }
    )
    assert.deepEqual(missing, [], `from ${x}, ${z}`)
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
  await page.evaluate(() => window.ride.resetBike())
  const before = await saved(page)
  assert.ok(before.stops.includes('projects'))

  await page.reload()
  await page.waitForSelector('.arrival--ready', { state: 'attached' })
  assert.deepEqual((await saved(page)).stops, before.stops)
  assert.deepEqual(errors, [])
  await context.close()
})

test(
  'the settings change the time and the rain at once, and the browser keeps them',
  SLOW,
  async () => {
    const { page, context, errors } = await open()
    await startRide(page)
    await page.keyboard.press('p')
    await page.getByRole('button', { name: 'Night' }).click()
    await page.getByRole('switch', { name: /Showers come and go/ }).click()
    await page.getByRole('switch', { name: /Dialogues/ }).click()
    await page.getByRole('slider', { name: 'Voices' }).fill('40')
    const read = () =>
      page.evaluate(() => {
        const { hour, isRainAllowed, isTalkAllowed, volumes } = window.ride.settings
        return { hour, isRainAllowed, isTalkAllowed, voices: volumes.voices }
      })
    const expected = { hour: 22.5, isRainAllowed: false, isTalkAllowed: false, voices: 0.4 }
    assert.deepEqual(await read(), expected)
    await page.keyboard.press('Escape')
    await page.waitForSelector('dialog[open]', { state: 'detached' })
    await page.reload()
    await page.waitForFunction(() => window.ride?.settings)
    assert.deepEqual(await read(), expected)
    assert.deepEqual(errors, [])
    await context.close()
  }
)

test(
  'a click on the small map opens the large one, and a click there moves the bike',
  SLOW,
  async () => {
    const { page, context, errors } = await open()
    await startRide(page)
    await page.getByRole('button', { name: /map/i }).first().click()
    const canvas = page.locator('dialog[open] canvas')
    await canvas.waitFor()
    assert.ok(await page.locator('dialog[open]').getByText('OpenStreetMap').isVisible())
    const { x: startX, z: startZ } = await page.evaluate(() => window.ride.bike)
    // The Dam, as a part of the turned map
    const dam = LANDMARKS.find(({ name }) => name === 'Dam')
    const place = frame.toFrame(dam.x, dam.z)
    const { width, height } = await canvas.boundingBox()
    assert.ok(width > height * 1.5, 'the map is wide')
    // The height of the map is the ride and the margin around it
    const scale = height / 2 / (frame.half[1] + frame.margin)
    await canvas.click({
      position: {
        x: width / 2 + place[0] * scale,
        y: height / 2 + place[1] * scale
      }
    })
    await page.waitForFunction(
      ([x, z]) => Math.hypot(window.ride.bike.x - x, window.ride.bike.z - z) < 60,
      [dam.x, dam.z]
    )
    assert.ok(Math.hypot(startX - dam.x, startZ - dam.z) > 50)
    assert.deepEqual(errors, [])
    await context.close()
  }
)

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
      const { map, obstacles, resetBike } = window.ride
      const { x, z } = obstacles.talkers.find(({ name }) => name === 'noor')
      const far = ([talkX, talkZ]) => Math.hypot(talkX - x, talkZ - z)
      const [talk] = [...map.getCity().talks].sort((a, b) => far(a) - far(b))
      // The group looks to the street. The bike is 2.4 m in front of it and rides along it
      const [sin, cos] = [Math.sin(talk[2]), Math.cos(talk[2])]
      resetBike({
        x: talk[0] + sin * 2.4 - cos * 5,
        z: talk[1] + cos * 2.4 + sin * 5,
        turn: talk[2] + Math.PI / 2
      })
    })
    await page.waitForSelector('[aria-label="Your answer"]')
    assert.equal(await speed.count(), 0)
    const display = () =>
      page.evaluate(
        () => window.getComputedStyle(document.querySelector('[data-metasouls-widget]')).display
      )
    assert.equal(await display(), 'none')
    await page.waitForFunction(() => window.ride.journey.blur.dialogue === 1)

    // Slow enough that nobody in the street is frightened: a shout ends the question
    await page.evaluate(() => (window.ride.bike.speed = 3.4))
    await page.waitForFunction(() => window.ride.bike.speed <= 1.5)
    assert.ok(await page.evaluate(() => window.ride.bike.speed > 1), 'the bike stopped')
    // It stops before it is past the group, or the rider cannot look at the person
    await page.evaluate(() => (window.ride.bike.speed = 0))
    await page.keyboard.press('1')
    await page.waitForSelector('[aria-label="Your answer"]', { state: 'detached' })
    // The corner is free again while the two speak, and the rider looks at the other person
    await speed.waitFor()
    assert.equal(await display(), 'block')
    await page.waitForFunction(() => {
      const { bike, camera, journey, obstacles } = window.ride
      const { elements } = camera.matrixWorld
      // Each person of the group can be the one who asked
      return obstacles.talkers.some(({ x, z }) => {
        if (Math.hypot(x - bike.x, z - bike.z) > 8) return false
        const [toX, toZ] = [x - camera.position.x, z - camera.position.z]
        const along = -(elements[8] * toX + elements[10] * toZ) / Math.hypot(toX, toZ)
        const side = Math.sin(Math.atan2(x - bike.x, z - bike.z) - bike.heading)
        return along > 0.97 && Math.sign(journey.gaze) === Math.sign(side)
      })
    })

    // Nobody speaks from behind the rider
    await page.evaluate(() => window.ride.resetBike())
    await page.waitForFunction(() => window.ride.journey.gaze === 0)
    await page.evaluate(() => {
      const { x, z } = window.ride.obstacles.talkers.find(({ name }) => name === 'femke')
      window.ride.resetBike({ x: x + 3, z, turn: Math.PI / 2 })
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

test(
  'a phone on its side shows the start button, the stick and the label of the bike',
  SLOW,
  async () => {
    const { page, context, errors } = await open({
      viewport: { width: 874, height: 292 },
      hasTouch: true,
      isMobile: true
    })
    await page.locator('text=Start the ride').tap()
    await page.waitForFunction(() => window.ride?.journey.phase === 'street')
    // The stick is in the picture, also in a low window
    const stick = page.getByRole('group', { name: /Ride: push up/ })
    await stick.waitFor()
    assert.ok((await stick.boundingBox()).y + (await stick.boundingBox()).height <= 292)
    // On foot there is a button for the map, and one to run
    await page.getByRole('button', { name: 'Map', exact: true }).waitFor()
    await page.getByRole('button', { name: 'Run', exact: true }).waitFor()
    // Next to the bike the label takes the visitor to it
    await page.evaluate(() => Object.assign(window.ride.hero, { x: 1.9, z: 3.7 }))
    const label = page.getByRole('button', { name: 'Ride (E)' })
    await label.waitFor()
    await label.tap()
    await page.waitForFunction(() => window.ride.journey.phase === 'ride')
    const canvas = await page.locator('canvas').first().boundingBox()
    assert.equal(canvas.height, 292)
    assert.deepEqual(errors, [])
    await context.close()
  }
)

test(
  'the visitor walks to the door, goes in, talks to Jafar and goes out again',
  SLOW,
  async () => {
    const { page, context, errors } = await open()
    await page.waitForFunction(() => window.ride?.journey.phase === 'street')
    const state = () => page.evaluate(() => window.ride.visit.stage)
    // Far from the door there is no label, and the door does not open
    await page.keyboard.press('o')
    assert.equal(await state(), 'street')
    // A walk with the key W takes the visitor to the door, and the label shows
    await page.evaluate(() => Object.assign(window.ride.hero, { x: 1.5, z: 2.4 }))
    await page.keyboard.down('w')
    const label = page.getByRole('button', { name: 'Open (O)' })
    await label.waitFor()
    await page.keyboard.up('w')
    // Shift runs, here along the street
    await page.evaluate(() => {
      Object.assign(window.ride.hero, { x: 1.5, z: 4 })
      window.ride.visit.yaw = -Math.PI / 2
    })
    await page.keyboard.down('Shift')
    await page.keyboard.down('w')
    await page.waitForFunction(() => window.ride.hero.speed > 3)
    await page.keyboard.up('w')
    await page.keyboard.up('Shift')
    await page.evaluate(() => {
      Object.assign(window.ride.hero, { x: 1.5, z: 2.4, speed: 0 })
      window.ride.visit.yaw = Math.PI
    })
    // The wall stops the visitor
    await page.keyboard.down('w')
    await page.waitForTimeout(1500)
    await page.keyboard.up('w')
    assert.ok(await page.evaluate(() => window.ride.hero.z > 0.4))
    // On the way in the camera is behind the visitor, and not above the head
    await page.evaluate(() => {
      window.highest = 0
      const watch = () => {
        window.highest = Math.max(window.highest, window.ride.camera.position.y)
        if (window.ride.visit.stage !== 'talk') requestAnimationFrame(watch)
      }
      watch()
    })
    await page.keyboard.press('o')
    await page.waitForFunction(() => window.ride.visit.stage === 'talk')
    assert.ok((await page.evaluate(() => window.highest)) < 2.2)
    // The talk shows both from the side: Jafar on the left, the visitor on the right
    await page.waitForFunction(() => window.ride.visit.shot === 1)
    const [left, right] = await page.evaluate(() => {
      const { camera, hero, visit } = window.ride
      return [visit.rider.position, hero].map(
        ({ x, z }) => camera.position.clone().set(x, 1.6, z).project(camera).x
      )
    })
    assert.ok(left > -0.9 && left < -0.2 && right > 0.2 && right < 0.9, `${left} ${right}`)
    // Jafar stands in front of the visitor, and the visitor is in the office
    const { hero, jafar } = await page.evaluate(() => ({
      hero: window.ride.hero,
      jafar: window.ride.visit.jafar
    }))
    assert.ok(hero.z < -0.25 && hero.inside)
    assert.ok(Math.abs(jafar - 0.22) < 0.01, `Jafar is at ${jafar}`)
    // Jafar speaks, and then the visitor picks an answer with a key
    await page.getByText('Hi, welcome to my office').waitFor()
    const answers = page.getByRole('group', { name: 'Your answer' }).getByRole('button')
    await answers.first().waitFor()
    assert.equal(await answers.count(), 3)
    await page.keyboard.press('2')
    await page.getByText('What are you working on now?').first().waitFor()
    await page.getByText('Right now I work at HEMA').waitFor()
    // The visitor can step out in the middle of the talk
    await page.keyboard.press('Escape')
    await page.waitForFunction(() => window.ride.visit.stage === 'street')
    assert.ok(await page.evaluate(() => window.ride.hero.z > 1))
    assert.equal(await page.getByRole('group', { name: 'Your answer' }).count(), 0)
    assert.deepEqual(errors, [])
    await context.close()
  }
)

test(
  'the key E gets the visitor off the bike, and on it again at the same place',
  SLOW,
  async () => {
    const { page, context, errors } = await open()
    await startRide(page)
    // Far from the office
    await page.evaluate(() => window.ride.goToStop('projects'))
    await page.waitForFunction(
      () => !window.ride.journey.travel && Math.hypot(window.ride.bike.x, window.ride.bike.z) > 50
    )
    const place = () =>
      page.evaluate(() => {
        const { bike, hero } = window.ride
        return { x: bike.x, z: bike.z, gap: Math.hypot(hero.x - bike.x, hero.z - bike.z) }
      })
    const before = await place()
    await page.keyboard.press('e')
    await page.waitForFunction(() => window.ride.journey.phase === 'street')
    const parked = await place()
    assert.ok(Math.hypot(parked.x - before.x, parked.z - before.z) < 0.5)
    assert.ok(parked.gap > 0.8 && parked.gap < 1.6, `the visitor is ${parked.gap} m from the bike`)
    await page.getByRole('button', { name: 'Ride (E)' }).waitFor()
    // The small map stays on foot, and N opens the large one
    await page.getByRole('button', { name: 'Open the large map (N)' }).waitFor()
    await page.keyboard.press('n')
    await page.getByRole('img', { name: /Map of the streets/ }).waitFor()
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Ride (E)' }).waitFor()
    await page.keyboard.press('e')
    await page.waitForFunction(() => window.ride.journey.phase === 'ride')
    const after = await place()
    assert.ok(Math.hypot(after.x - parked.x, after.z - parked.z) < 0.5)
    assert.deepEqual(errors, [])
    await context.close()
  }
)

test('a file that does not load gives a message and a way to continue', SLOW, async () => {
  const { page, context } = await open({}, page =>
    page.route('**/models/avatar.glb', route => route.abort())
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
