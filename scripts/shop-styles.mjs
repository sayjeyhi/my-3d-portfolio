/**
 * How the signs of the real businesses look. `logo` is a file of Wikimedia Commons without copyright. The names and the
 * logos are trademarks of their owners. A business without a logo there gets its name in letters that fit its kind.
 * Colours: `back` and `ink` of the sign, `paint` of the wood around the window, and `awning`.
 */

/** Families of Google Fonts, under the SIL Open Font License, with the weight in use. */
export const FONTS = {
  'Playfair Display': 800,
  Oswald: 600,
  Pacifico: 400,
  Montserrat: 800,
  Cinzel: 700,
  Lora: 700,
  UnifrakturCook: 700,
  'Bebas Neue': 400
}

/** Looks for each kind of business. A business takes one of them by its name, so neighbours are not the same. */
const KINDS = {
  hotel: [
    { back: '#1d2a3a', ink: '#e9d9a8', font: 'Cinzel' },
    { back: '#5a1f24', ink: '#f3e6c8', font: 'Playfair Display' },
    { back: '#22352c', ink: '#efe3c0', font: 'Lora' }
  ],
  museum: [
    { back: '#1b1b1d', ink: '#ffffff', font: 'Oswald', isLoud: true },
    { back: '#8c1d2b', ink: '#ffffff', font: 'Oswald', isLoud: true }
  ],
  restaurant: [
    { back: '#7a1f1f', ink: '#f6e4b8', font: 'Playfair Display' },
    { back: '#1f3b2d', ink: '#f2e8cf', font: 'Lora' },
    { back: '#2a2523', ink: '#f0c56a', font: 'Playfair Display' },
    { back: '#efe6d2', ink: '#5b2a1c', font: 'Lora' }
  ],
  cafe: [
    { back: '#3a2519', ink: '#f3dfbf', font: 'Pacifico' },
    { back: '#e9dfcd', ink: '#33251c', font: 'Montserrat' }
  ],
  bar: [{ back: '#191512', ink: '#d9b25a', font: 'UnifrakturCook' }],
  fast_food: [
    { back: '#d6322a', ink: '#ffffff', font: 'Montserrat' },
    { back: '#f2b01e', ink: '#2b1a10', font: 'Montserrat' },
    { back: '#2f7a3a', ink: '#ffffff', font: 'Montserrat' }
  ],
  ice_cream: [{ back: '#f3a9bf', ink: '#ffffff', font: 'Pacifico' }],
  confectionery: [{ back: '#e3127e', ink: '#ffffff', font: 'Pacifico' }],
  bakery: [{ back: '#6b4423', ink: '#f8e8c8', font: 'Lora' }],
  cheese: [
    { back: '#f0b323', ink: '#3a2408', font: 'Playfair Display' },
    { back: '#1c1a17', ink: '#e8b84a', font: 'Playfair Display' }
  ],
  gift: [
    { back: '#ef6c00', ink: '#ffffff', font: 'Bebas Neue', isLoud: true },
    { back: '#1f4fa3', ink: '#ffffff', font: 'Bebas Neue', isLoud: true },
    { back: '#c4161c', ink: '#ffffff', font: 'Bebas Neue', isLoud: true }
  ],
  ticket: [
    { back: '#d81e5b', ink: '#ffffff', font: 'Oswald', isLoud: true },
    { back: '#0f5fa8', ink: '#ffe14d', font: 'Oswald', isLoud: true }
  ],
  convenience: [{ back: '#1c7a3c', ink: '#ffffff', font: 'Montserrat' }],
  bureau_de_change: [{ back: '#12326b', ink: '#ffd23c', font: 'Montserrat' }],
  clothes: [{ back: '#26262a', ink: '#ffffff', font: 'Montserrat', isLoud: true }]
}

/** Looks of businesses that are not like the others of their kind, by name. */
const NAMES = {
  // With a logo
  'De Bijenkorf': { logo: 'De Bijenkorf logo.svg', back: '#f4f1ea' },
  Hermès: { logo: 'Hermes wordmark.svg', back: '#f0e7d8' },
  'Peek & Cloppenburg': { logo: 'Logo Peek & Cloppenburg.svg', back: '#ffffff' },
  'H&M': { logo: 'H&M-Logo.svg', back: '#ffffff', awning: '#cc071e', paint: '#e9e7e2' },
  Swarovski: {
    logo: 'Swarovski new logo.svg',
    back: '#ffffff',
    awning: '#1d1d22',
    paint: '#1d1d22'
  },
  Dior: { logo: 'Dior Logo.svg', back: '#f6f3ee', awning: '#1b1b1d', paint: '#e6e0d6' },
  'Jumbo City': {
    logo: 'Jumbo City logo.jpg',
    back: '#ffffff',
    awning: '#fdb813',
    paint: '#fdb813'
  },
  'Wok To Go': {
    logo: 'Wok To Go Logo 2022.png',
    back: '#ffffff',
    awning: '#c8242b',
    paint: '#2a2523'
  },
  Snipes: { logo: 'Snipes logo.svg', back: '#ffffff', awning: '#ea650d', paint: '#3a3d42' },
  Primark: { logo: 'Primark Logo 2024.svg', back: '#ffffff', awning: '#00a4d6', paint: '#dfe5e8' },
  'TK Maxx': { logo: 'TK Maxx Logo.svg', back: '#ffffff', awning: '#e8112d', paint: '#e9e7e2' },
  "McDonald's": {
    logo: "McDonald's Golden Arches.svg",
    text: "McDonald's",
    ...{ back: '#26402f', ink: '#ffffff', font: 'Montserrat', awning: '#26402f', paint: '#26402f' }
  },
  Starbucks: {
    logo: 'Starbucks coffee wordmark.png',
    isWhite: true,
    ...{ back: '#00704a', awning: '#00704a', paint: '#1e3932' }
  },
  KFC: { logo: 'KFC logo wordmark.svg', back: '#ffffff', awning: '#e4002b', paint: '#e4002b' },
  'Albert Heijn to go': {
    logo: 'Logo Albert Heijn to go.png',
    ...{ back: '#ffffff', awning: '#00a0e2', paint: '#00a0e2' }
  },
  Swissôtel: { logo: 'Swissotel Hotels and Resorts logo.svg', back: '#ffffff' },
  // With letters only
  Bruna: { back: '#e30613', ink: '#ffffff', font: 'Montserrat' },
  Jamin: { back: '#e2001a', ink: '#ffffff', font: 'Pacifico' },
  'New York Pizza': { back: '#c8102e', ink: '#ffffff', font: 'Oswald', isLoud: true },
  'Royal Delft': { back: '#f4f6fa', ink: '#1b3f8b', font: 'Playfair Display', awning: '#1b3f8b' },
  'Old Amsterdam Cheese Store': { back: '#17150f', ink: '#e2b33c', font: 'Playfair Display' },
  'Body Worlds': { back: '#111113', ink: '#ffffff', font: 'Montserrat', isLoud: true },
  'Madame Tussauds Amsterdam': {
    text: 'Madame Tussauds',
    ...{ back: '#a5122a', ink: '#ffffff', font: 'Playfair Display' }
  },
  "Ripley's Believe It or Not": { back: '#c5161d', ink: '#ffd93b', font: 'Oswald' },
  'Beurs van Berlage': { back: '#3a1f1a', ink: '#efd9a7', font: 'Cinzel' },
  'Park Plaza Victoria Hotel': { back: '#1b1b1f', ink: '#e9dcc0', font: 'Cinzel' },
  'Anantara Grand Hotel Krasnapolsky': { back: '#2a2724', ink: '#e6cf98', font: 'Cinzel' },
  '100% Holland': { back: '#f36f21', ink: '#ffffff', font: 'Montserrat' },
  'Tours & Tickets J. van Beek B.V.': { text: 'Tours & Tickets' }
}

/** Common shops of the Damrak for the fronts without a known business: [what they sell, kind]. These are no real names. */
export const COMMON_SHOPS = [
  ['Souvenirs', 'gift'],
  ['Argentinian Steakhouse', 'restaurant'],
  ['Canal Cruise Tickets', 'ticket'],
  ['Stroopwafels', 'bakery'],
  ['Mini Market', 'convenience'],
  ['Cheese & More', 'cheese'],
  ['Vlaamse Friet', 'fast_food'],
  ['Diamonds', 'jewelry'],
  ['Pancakes', 'restaurant'],
  ['T-shirts & Hoodies', 'clothes'],
  ['IJssalon', 'ice_cream'],
  ['Tulips & Clogs', 'gift'],
  ['Coffee & Cake', 'cafe'],
  ['Museum Tickets', 'ticket'],
  ['Candy', 'confectionery'],
  ['Pizza & Pasta', 'restaurant'],
  ['Delft Blue Gifts', 'gift']
]

/** Kinds of goods in the window, see `GOODS_LOOKS`. */
const GOODS = {
  cheese: 'cheese',
  clothes: 'clothes',
  shoes: 'clothes',
  department_store: 'clothes',
  gift: 'gifts',
  ticket: 'posters',
  bureau_de_change: 'posters',
  fast_food: 'posters',
  hotel: 'posters',
  museum: 'posters',
  attraction: 'posters',
  theatre: 'posters',
  jewelry: 'gems',
  confectionery: 'sweets',
  ice_cream: 'sweets',
  bakery: 'sweets'
}

const GIFT_COLORS = ['#ef6c00', '#1f4fa3', '#c4161c', '#f4f1e8', '#e8c33a']
/**
 * What stands in the window: every `step` metres a round thing, with `shape` as [height, radius] from the bottom to the
 * top. `size` makes some of them higher, `count` stacks them, each `rise` metres higher. `hanging` is an outline above
 * them. Without a shape there are posters.
 */
export const GOODS_LOOKS = {
  // Wheels of cheese on each other
  cheese: {
    ...{ step: 0.36, sides: 12, count: [2, 3, 4, 5], rise: 0.125 },
    colors: ['#e9ab2b', '#f0bd45', '#c9402a', '#d98f1f'],
    shape: [
      [0, 0.02],
      [0.005, 0.075],
      [0.06, 0.088],
      [0.115, 0.075],
      [0.12, 0.01]
    ]
  },
  // Dress forms without a head
  clothes: {
    ...{ step: 0.6, sides: 10, rise: 0 },
    colors: ['#26262a', '#8a2f3a', '#d8cfc0', '#34506e', '#b98d5a'],
    shape: [
      ...[
        [0, 0.07],
        [0.03, 0.07],
        [0.04, 0.015],
        [0.55, 0.015],
        [0.56, 0.085],
        [0.8, 0.07]
      ],
      ...[
        [1.05, 0.088],
        [1.18, 0.075],
        [1.22, 0.03],
        [1.3, 0.028],
        [1.301, 0.005]
      ]
    ]
  },
  // Vases, and shirts above them
  gifts: {
    ...{ step: 0.19, sides: 8, rise: 0, size: [0.12, 0.3], colors: GIFT_COLORS },
    shape: [
      [0, 0.045],
      [0.5, 0.075],
      [0.85, 0.035],
      [1, 0.05],
      [1.01, 0.005]
    ],
    hanging: [
      ...[
        [-0.17, 0],
        [0.17, 0],
        [0.17, 0.36],
        [0.26, 0.3],
        [0.3, 0.43]
      ],
      ...[
        [0.1, 0.55],
        [-0.1, 0.55],
        [-0.3, 0.43],
        [-0.26, 0.3],
        [-0.17, 0.36]
      ]
    ]
  },
  // Jars
  sweets: {
    ...{ step: 0.24, sides: 10, rise: 0, size: [0.18, 0.42] },
    colors: ['#f3a9bf', '#e3127e', '#f6d860', '#9bd3c8', '#6b3f22', '#f5e6c8'],
    shape: [
      [0, 0.08],
      [0.75, 0.085],
      [0.85, 0.05],
      [1, 0.055],
      [1.01, 0.005]
    ]
  },
  // Jewels on white stands
  gems: {
    ...{ step: 0.33, sides: 8, rise: 0, size: [0.2, 0.55] },
    colors: ['#bfe3f2', '#e8d28a', '#f3c4d6', '#f2f2f4'],
    shape: [
      [0, 0.09],
      [0.1, 0.05],
      [0.8, 0.04],
      [0.85, 0.06],
      [0.95, 0.045],
      [1, 0.005]
    ]
  },
  posters: { step: 0.86 }
}

const sumOf = name => [...name].reduce((sum, letter) => sum + letter.charCodeAt(0), 0)

/** The look of a business: { text, logo, isWhite, back, ink, font, isLoud, paint, awning, goods }. */
export function styleOf(name, kind) {
  const options = KINDS[kind] ?? KINDS.clothes
  const style = { text: name, ...options[sumOf(name) % options.length], ...NAMES[name] }
  // A logo stands alone, but some have the name next to it
  if (style.logo && !NAMES[name].text) style.text = null
  return {
    ...style,
    paint: style.paint ?? style.back,
    awning: style.awning ?? style.back,
    goods: GOODS[kind] ?? 'mixed'
  }
}
