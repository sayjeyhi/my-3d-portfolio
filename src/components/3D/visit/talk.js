import { VISITOR } from '../city/replies.js'

/**
 * The talk in the office. Jafar says a line, the visitor picks one of the answers, and the answer leads to the next line.
 * All of it is in English. A line is '[mood] words'. Nobody sees the words between [ ], they are for the voice.
 *
 * The files are `public/audio/talks/visit/jafar-<node>.mp3` for Jafar and `visit/me-<node>-<answer>.mp3` for the visitor.
 * After a change, delete the old files in `visit` and run `ELEVENLABS_API_KEY=... node scripts/make-voices.mjs`. Without
 * a file the words still show on the screen, so the talk works before the voices are made.
 */

/** The ElevenLabs voice of Jafar. `make-voices.mjs` takes another voice from JAFAR_VOICE_ID, for example a clone of yours. */
export const JAFAR_VOICE = 'jfwdd64Nlhnj6vcFqRHZ'
export const VISITOR_VOICE = VISITOR

/** Answers that never disappear. The hub of topics, and the way out. */
const ALWAYS = ['more', 'bye']
/** The most buttons at one time. The keys 1 to 5 pick them. */
export const MOST_ANSWERS = 5

/** The first node for the first visit, and for each next visit. */
export const START = 'hello'
export const RETURN = 'again'

/** Each node is { line, options: [[answer, next node]] }. An answer with `null` ends the talk. */
export const NODES = {
  hello: {
    line: '[cheerfully] Oh, a visitor! And you used the door. Respect. Most people fly in from space.',
    options: [
      ['[amused] Space was quick. Where is your doorbell?', 'bell'],
      ['[curious] Wait. Why did I fly in from space?', 'space'],
      ['[relaxed] Nice office. Is the rent insane?', 'rent']
    ]
  },
  again: {
    line: '[amused] You are back! Good. The coffee is imaginary, but the company is real.',
    options: [
      ['[cheerfully] I have more questions.', 'more'],
      ['[relaxed] Just checking that the door still works.', 'bye']
    ]
  },
  bell: {
    line: '[sheepish] I know. I built a whole city with trams, rain and pigeons, and I forgot the doorbell. [deadpan] Classic developer. The big feature works and the small thing is missing.',
    options: [
      ['[deadpan] Ship it. Doorbell in version two.', 'more'],
      ['[curious] Why a whole city, though?', 'space']
    ]
  },
  space: {
    line: '[laughing] A normal portfolio has a menu and a PDF. I wanted somebody to arrive. [warmly] So you fall from the sky, fly down the Damrak and land at my door. [deadpan] It started as a weekend project. That was eleven weekends ago.',
    options: [
      ['[impressed] Is that real Amsterdam down there?', 'real'],
      ['[amused] Eleven weekends. Hobby or cry for help?', 'help']
    ]
  },
  help: {
    line: '[laughs] Yes. [thoughtful] But I learn the most when I build something silly with serious tools. Shaders, physics, a tram schedule. [warmly] Nobody asked for a tram. That is why it is fun.',
    options: [
      ['[curious] And the real day job?', 'work'],
      ['[amused] Fair. Tell me about the city.', 'real']
    ]
  },
  real: {
    line: '[proudly] Every street from Central Station to the Dam comes from open map data. The houses, the canals, even the shops on the Damrak. [deadpan] The only things I made up are the weather, and the attitude of the pigeons.',
    options: [
      ['[curious] How does a city fit in a browser tab?', 'tech'],
      ['[relaxed] Enough city. What do you do all day?', 'work']
    ]
  },
  tech: {
    line: '[thoughtful] Careful tricks. The buildings are baked into one small file. The people are drawn many at a time from a single model. And everything far away hides in the haze. [laughs] It is mostly the art of not drawing things.',
    options: [
      ['[impressed] Not drawing things. Is that a life lesson?', 'lesson'],
      ['[curious] Do you talk about this stuff in public?', 'talks']
    ]
  },
  lesson: {
    line: '[deadpan] Yes. Most performance problems, and most meetings, are solved by not doing the thing.',
    options: [
      ['[laughs] I need that on a mug.', 'more'],
      ['[relaxed] Okay. What else?', 'more']
    ]
  },
  rent: {
    line: '[laughs] I own this one. Pixels have no landlord. [deadpan] A real house like this in Amsterdam costs more than my first laptop, my second laptop, and the dignity I spent on both.',
    options: [
      ['[amused] I met Sanne outside. She cried about prices.', 'sanne'],
      ['[curious] So what do you do for a living?', 'work']
    ]
  },
  sanne: {
    line: '[laughs] Sanne! Three years of looking for a house. If she finds one, I will build her a statue. [warmly] Out of cubes. Small budget.',
    options: [
      ['[curious] And what do you do for a living?', 'work'],
      ['[relaxed] Okay. What else?', 'more']
    ]
  },
  work: {
    line: '[warmly] I build web applications. More than fifteen years now. Lately I lead a squad on an e-commerce platform for Lyreco, through iO. [deadpan] Before that: a grocery site for millions of people in Iran, an AI chatbot company, trucks, and a startup with friends.',
    options: [
      ['[impressed] Trucks? What did you do for trucks?', 'daf'],
      ['[curious] A startup? Tell me.', 'startup'],
      ['[relaxed] That is a lot. What else?', 'more']
    ]
  },
  daf: {
    line: '[amused] A parts sales app for DAF Trucks. Three months. [deadpan] I learned that a part number has more digits than my patience.',
    options: [
      ['[laughs] Relatable. What else?', 'more'],
      ['[curious] And the startup?', 'startup']
    ]
  },
  startup: {
    line: '[thoughtful] Citygram. A city guide that my friends and I built, in PHP, in the days of jQuery. [warmly] It taught me that building the product is the easy half. [deadpan] The other half is called users.',
    options: [
      ['[amused] Honest. What else?', 'more'],
      ['[curious] And the trucks?', 'daf']
    ]
  },
  more: {
    line: '[curious] So. What do you want to know? I have books, talks, a bike and strong opinions.',
    options: [
      ['[curious] You wrote books?', 'books'],
      ['[relaxed] You give talks?', 'talks'],
      ['[amused] Tell me about the bike outside.', 'bike'],
      ['[thoughtful] Any advice for a developer?', 'advice'],
      ['[relaxed] I should go.', 'bye']
    ]
  },
  books: {
    line: '[proudly] A group of us wrote JavaScript books for free, on GitHub. Mariotek. [deadpan] Back when a book took months, and AI could not write one in forty seconds. [warmly] People still read them, and that makes me happy.',
    options: [
      ['[amused] And now AI writes books?', 'ai'],
      ['[relaxed] What else?', 'more']
    ]
  },
  ai: {
    line: '[laughs] It does. Some are even good. [thoughtful] I use it every day, like a very fast intern who never doubts itself. [deadpan] Which is also the problem.',
    options: [
      ['[laughs] A confident intern. Terrifying.', 'more'],
      ['[curious] Then what is your best advice?', 'advice']
    ]
  },
  talks: {
    line: '[warmly] I like talks. React Server Components, three D in React, shipping apps with Kubernetes, internationalization, WebContainers. [deadpan] Every topic where the audience says: wait, that is possible?',
    options: [
      ['[curious] Internationalization? Is that why people here speak Dutch?', 'i18n'],
      ['[relaxed] What else?', 'more']
    ]
  },
  i18n: {
    line: '[laughs] Exactly. This city speaks Dutch, English and Persian. [deadpan] Even the bike thieves deserve a translated user experience.',
    options: [
      ['[laughs] Even the thieves. Respect.', 'more'],
      ['[curious] Persian too?', 'persian']
    ]
  },
  persian: {
    line: '[warmly] I come from Iran. If you answer somebody on the street in Persian, they go on in Persian. [proudly] That part took me a week, and it made me very happy.',
    options: [
      ['[impressed] A week? That is fast. Nice work.', 'more'],
      ['[relaxed] What else?', 'more']
    ]
  },
  bike: {
    line: '[amused] Ah, the green one. Dutch rule number one: always use two locks. [deadpan] Rule number two: the second lock gets stolen too. [warmly] Take it for a ride. There are twelve tulips hidden in the city.',
    options: [
      ['[excited] Twelve tulips? Any hints?', 'tulips'],
      ['[deadpan] And if the bike gets stolen?', 'stolen']
    ]
  },
  tulips: {
    line: '[whispers] Look near the water. And up on the bridges. [deadpan] My inner product manager wanted thirteen. I said no.',
    options: [
      ['[amused] I like twelve.', 'more'],
      ['[excited] Fine. I will go and ride.', 'bye']
    ]
  },
  stolen: {
    line: '[laughs] Then you are officially Dutch. [warmly] It means that you lived here.',
    options: [
      ['[amused] Welcome to the club.', 'more'],
      ['[excited] Okay. I will go and ride.', 'bye']
    ]
  },
  advice: {
    line: '[thoughtful] Read the error message. It usually tells the truth. Build small things that make you smile. [deadpan] And never deploy on a Friday. [laughs] Or do, and become a story.',
    options: [
      ['[laughs] I deployed on a Friday once.', 'friday'],
      ['[relaxed] Wise. What else?', 'more']
    ]
  },
  friday: {
    line: '[deadpan] And how was your weekend? [laughs] Do not answer. I know.',
    options: [
      ['[laughs] Never again.', 'more'],
      ['[relaxed] I should go.', 'bye']
    ]
  },
  bye: {
    line: '[warmly] Thanks for stopping by. The whole city is outside, and the bike is waiting. [cheerfully] Ride safe. Use two locks!',
    options: [['[cheerfully] Thanks, Jafar. See you around!', null]]
  }
}

/** The words that people read: without the moods. */
export const plain = line => line.replace(/\[[^\]]*\]\s*/g, '').trim()

/**
 * The answers to show at a node. An answer to a topic that the visitor heard already is not shown again. The hub and
 * the way out always are. A node that would have no answers shows all of them. Each answer is [words, next node, place
 * in the node], and the place is the number in the name of its file.
 */
export function answersAt(id, visited = new Set()) {
  const options = NODES[id].options.map(([answer, next], i) => [answer, next, i])
  const fresh = options.filter(
    ([, next]) => next === null || ALWAYS.includes(next) || !visited.has(next)
  )
  return (fresh.length ? fresh : options).slice(0, MOST_ANSWERS)
}

/** Name of the file for the line of Jafar at a node, and for the answer of the visitor. */
export const jafarFile = id => `visit/jafar-${id}`
export const answerFile = (id, i) => `visit/me-${id}-${i}`

/** Every file with its voice and its words, for `make-voices.mjs`. */
export function visitFiles() {
  return Object.entries(NODES).flatMap(([id, { line, options }]) => [
    { id: jafarFile(id), voice: JAFAR_VOICE, language: 'en', text: line },
    ...options.map(([answer], i) => ({
      id: answerFile(id, i),
      voice: VISITOR_VOICE,
      language: 'en',
      text: answer
    }))
  ])
}
