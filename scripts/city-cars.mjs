/** Rounds of the moving cars: places on the plan that they pass, in this order. */
const ROUNDS = [
  // Singel to the station, and back over the Nieuwezijds Voorburgwal
  [
    [-318, 250],
    [-316, 0],
    [-305, -200],
    [-100, -262],
    [-232, 140],
    [-310, 325]
  ],
  // Damrak to the Dam, and back over the Nieuwezijds Voorburgwal
  [
    [-10, 50],
    [-50, 290],
    [-130, 335],
    [-232, 100],
    [-100, -255]
  ],
  // Oudezijds Voorburgwal to the Dam, and back over the Damrak
  [
    [230, -60],
    [205, 250],
    [60, 345],
    [-10, 50],
    [170, -215]
  ]
]
/** How much longer a way feels for a car on this kind of street. */
const COSTS = { footway: 6, path: 6, cycleway: 3, pedestrian: 2.5, service: 1.5 }
/** Metres between two points of a round. */
const STEP = 1.5
/** A car drives this far to the right of the middle of the street. */
const ASIDE = 1.5
/** Metres from the middle of a car to a wall or to the water. */
const SPACE = 1.35

/** The closed ways of the cars through the network of streets: { points: [x, z, x, z, ...], corners: [node, ...] }. */
export function findRounds({ parts, nodes, fromPlan, isInside, toWall }) {
  const around = new Map()
  for (const part of parts) {
    const [from, to] = [nodes[part.from], nodes[part.to]]
    if (![from, to].every(point => isInside(...point, 5))) continue
    const width = part.free[0] + part.free[1]
    if (width < 2.4) continue
    const cost = part.length * (COSTS[part.kind] ?? 1) * (width < 4.4 ? 3 : 1)
    for (const [node, other] of [
      [part.from, part.to],
      [part.to, part.from]
    ])
      around.set(node, [...(around.get(node) ?? []), { node: other, cost, isWide: width > 4.4 }])
  }
  const good = [...around].filter(([, ways]) => ways.some(way => way.isWide)).map(([node]) => node)
  const closest = (x, z) => {
    const far = node => Math.hypot(nodes[node][0] - x, nodes[node][1] - z)
    return good.reduce((a, b) => (far(b) < far(a) ? b : a))
  }
  return ROUNDS.map(places => {
    const stops = places.map(([a, b]) => closest(...fromPlan(a, b)))
    // A street that the round used before is longer for it, so it does not come back over the same way
    const used = new Set()
    let round = stops.flatMap((from, i) => {
      const way = findWay(around, from, stops[(i + 1) % stops.length], used)
      way.forEach((node, k) => k && used.add(`${node},${way[k - 1]}`))
      return way.slice(1)
    })
    // A piece to a place and back again is not a part of the round
    for (let i = 0; i < round.length && round.length > 3; ) {
      const [before, after] = [-1, 1].map(k => round[(i + k + round.length) % round.length])
      if (before === after || round[i] === after) {
        round = round.filter((_, k) => k !== i)
        i = Math.max(0, i - 2)
      } else i++
    }
    const points = keepRight(
      round.map(node => nodes[node]),
      toWall
    )
    return { points: points.flat(), corners: round }
  })
}

/** The cheapest way between two nodes. */
function findWay(around, start, goal, used) {
  const cost = new Map([[start, 0]])
  const before = new Map()
  const waiting = new Set([start])
  while (waiting.size) {
    const node = [...waiting].reduce((a, b) => (cost.get(b) < cost.get(a) ? b : a))
    if (node === goal) break
    waiting.delete(node)
    for (const way of around.get(node)) {
      const sum = cost.get(node) + way.cost * (used.has(`${node},${way.node}`) ? 6 : 1)
      if (sum >= (cost.get(way.node) ?? Infinity)) continue
      cost.set(way.node, sum)
      before.set(way.node, node)
      waiting.add(way.node)
    }
  }
  if (!before.has(goal)) throw new Error('No way for a car')
  const way = [goal]
  while (way[0] !== start) way.unshift(before.get(way[0]))
  return way
}

/** Points at the same distance, each at the right side of the street, with soft corners. */
function keepRight(corners, toWall) {
  let points = resample(corners)
  const around = (list, i) => list[(i + list.length) % list.length]
  const soften = times => {
    for (let n = 0; n < times; n++)
      points = points.map((point, i) =>
        point.map(
          (value, k) => (around(points, i - 1)[k] + 2 * value + around(points, i + 1)[k]) / 4
        )
      )
  }
  soften(6)
  const aside = points.map(([x, z], i) => {
    const [before, after] = [around(points, i - 2), around(points, i + 2)]
    const length = Math.hypot(after[0] - before[0], after[1] - before[1]) || 1
    const [dx, dz] = [(after[0] - before[0]) / length, (after[1] - before[1]) / length]
    let out = ASIDE
    while (out > 0 && toWall(x - dz * out, z + dx * out) < SPACE) out -= 0.1
    return [x - dz * out, z + dx * out]
  })
  points = aside
  soften(10)
  // Away from the walls and the water, where a soft corner cuts into them
  for (let n = 0; n < 60; n++) {
    points = points.map(([x, z]) => {
      const here = toWall(x, z)
      if (here >= SPACE) return [x, z]
      const tries = Array.from({ length: 8 }, (_, k) => (k * Math.PI) / 4).map(angle => [
        x + Math.sin(angle) * 0.6,
        z + Math.cos(angle) * 0.6
      ])
      const best = tries.reduce((a, b) => (toWall(...b) > toWall(...a) ? b : a))
      return toWall(...best) > here ? [(x + best[0]) / 2, (z + best[1]) / 2] : [x, z]
    })
    if (n % 3 === 2) soften(1)
  }
  return resample(points).map(point => point.map(value => Number(value.toFixed(2))))
}

/** Points of a closed line at the same distance. */
function resample(corners) {
  const points = []
  let ahead = 0
  corners.forEach(([ax, az], i) => {
    const [bx, bz] = corners[(i + 1) % corners.length]
    const length = Math.hypot(bx - ax, bz - az)
    for (; ahead < length; ahead += STEP)
      points.push([ax + ((bx - ax) * ahead) / length, az + ((bz - az) * ahead) / length])
    ahead -= length
  })
  return points
}
