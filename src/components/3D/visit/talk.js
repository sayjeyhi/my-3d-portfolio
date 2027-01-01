import { VISITOR } from '../city/replies.js'

/**
 * The talk in the office. Jafar says a line, the visitor picks one of the answers, and the answer leads to the next line.
 * All of it is in English. A line is '[mood] words'. Nobody sees the words between [ ], they are for the voice.
 *
 * The files are `public/audio/talks/visit/jafar-<node>.mp3` for Jafar and `visit/me-<node>-<answer>.mp3` for the visitor.
 * After a change, delete the old files in `visit` and run `ELEVENLABS_API_KEY=... node scripts/make-voices.mjs`. Without
 * a file the words still show on the screen, so the talk works before the voices are made.
 */

/** The ElevenLabs voice of Jafar: the clone of the voice of Jafar. */
export const JAFAR_VOICE = '7HmyYbeoam3gpliC4xlB'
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
    line: '[warmly] Hi, welcome to my office. I am Jafar, a full stack software engineer. Good to meet you.',
    options: [
      ['[cheerfully] Hi Jafar. What do you do?', 'work'],
      ['[curious] Hi. What are you working on now?', 'now'],
      ['[relaxed] Hi. I am just looking around.', 'more']
    ]
  },
  again: {
    line: '[warmly] Welcome back. What would you like to know?',
    options: [
      ['[curious] Tell me more about your work.', 'work'],
      ['[relaxed] Something else.', 'more'],
      ['[relaxed] I should go.', 'bye']
    ]
  },
  work: {
    line: '[warmly] I build web applications, and I have for more than fifteen years. Frontend, backend, and the cloud around them.',
    options: [
      ['[curious] What are you working on now?', 'now'],
      ['[curious] What did you do before?', 'before'],
      ['[relaxed] What else?', 'more']
    ]
  },
  now: {
    line: '[thoughtful] Right now I work at HEMA, on the HEMA app and the services behind it. Over a million people use it, so my work covers backend, architecture, and infrastructure management around it.',
    options: [
      ['[curious] What did you do before?', 'before'],
      ['[relaxed] What else?', 'more']
    ]
  },
  before: {
    line: '[thoughtful] Before HEMA I spent three years at Lyreco, and I became a squad lead there. Earlier I worked on an AI chatbot product, an online grocery in Iran, and my own company.',
    options: [
      ['[curious] Tell me about Lyreco.', 'lyreco'],
      ['[curious] Tell me about the chatbots.', 'hoory'],
      ['[curious] Tell me about the grocery.', 'snapp'],
      ['[curious] Tell me about your company.', 'startup'],
      ['[relaxed] What else?', 'more']
    ]
  },
  lyreco: {
    line: '[thoughtful] Lyreco was a greenfield project when I joined, through iO. I helped choose the tech stack and set up the architecture. Later I led the Foundation and Marketing team, which launched the platform in 25 countries.',
    options: [
      ['[curious] Did you do other work through iO?', 'daf'],
      ['[relaxed] What else?', 'more']
    ]
  },
  hoory: {
    line: '[thoughtful] At SoftConstruct I worked on Hoory, chatbots connected to AI models that users train. I designed the socket logic for the panels and widgets. I grew from frontend engineer to architect and team lead.',
    options: [
      ['[curious] Tell me about the grocery.', 'snapp'],
      ['[relaxed] What else?', 'more']
    ]
  },
  snapp: {
    line: '[thoughtful] SnappMarket is an Iranian online grocery. I started as a frontend engineer, then led four senior React developers to build the new website with Node.js and server-side rendering.',
    options: [
      ['[curious] Tell me about your company.', 'startup'],
      ['[relaxed] What else?', 'more']
    ]
  },
  startup: {
    line: '[thoughtful] I founded Idea Processors with two partners. We built Jurchin, a website maker, and Citygram, a city guide similar to Yelp. It taught me that building the product is the easy half. [deadpan] The other half is called users.',
    options: [['[relaxed] What else?', 'more']]
  },
  daf: {
    line: '[thoughtful] A short contract through iO on the parts sales app for DAF Trucks. It was a Vue app with Cordova, and I helped refactor it and add features. It took two months.',
    options: [
      ['[curious] Tell me about Lyreco.', 'lyreco'],
      ['[relaxed] What else?', 'more']
    ]
  },
  more: {
    line: '[curious] What would you like to know? I wrote books, I give talks, and I built this city.',
    options: [
      ['[curious] You wrote books?', 'books'],
      ['[relaxed] You give talks?', 'talks'],
      ['[thoughtful] Any advice for a developer?', 'advice'],
      ['[curious] Tell me about this city.', 'real'],
      ['[relaxed] I should go.', 'bye']
    ]
  },
  books: {
    line: '[proudly] A group of us wrote JavaScript books for free on GitHub. We called it Mariotek. [warmly] People still read them, and that makes me happy.',
    options: [
      ['[curious] And now AI writes books?', 'ai'],
      ['[relaxed] What else?', 'more']
    ]
  },
  ai: {
    line: '[thoughtful] Yes, I use AI every day these days, and honestly, it does the job better than me doing it. [warmly] So my part is deciding what to build, and how the pieces fit together.',
    options: [
      ['[curious] Then what is your best advice?', 'advice'],
      ['[relaxed] What else?', 'more']
    ]
  },
  talks: {
    line: '[warmly] React Server Components, three D in React, shipping apps with Kubernetes, internationalization, and WebContainers.',
    options: [
      ['[relaxed] What else?', 'more'],
      ['[relaxed] I should go.', 'bye']
    ]
  },
  advice: {
    line: '[thoughtful] Focus on the product, the people, the architecture, and the edge cases. Write as many tests as you can, and keep your CI/CD fast. [confident] Break fast, fix faster. [warmly] And spend more time with your family, and enjoy life.',
    options: [
      ['[relaxed] What else?', 'more'],
      ['[relaxed] I should go.', 'bye']
    ]
  },
  real: {
    line: '[proudly] Every street from Central Station to the Dam comes from open map data. [deadpan] I only made up the weather, and the attitude of the pigeons.',
    options: [
      ['[curious] How does a city fit in a browser tab?', 'tech'],
      ['[curious] Tell me about the bike outside.', 'bike'],
      ['[relaxed] What else?', 'more']
    ]
  },
  tech: {
    line: '[thoughtful] Careful tricks. The buildings are baked into one small file, the people are drawn many at a time from one model, and everything far away hides in the haze. [laughs] It is mostly the art of not drawing things.',
    options: [
      ['[curious] Tell me about the bike outside.', 'bike'],
      ['[relaxed] What else?', 'more']
    ]
  },
  bike: {
    line: "[amused] Take it for a ride. There are twelve tulips hidden in the city. You can also take other people's bikes and cars now, but they will not be happy about it.",
    options: [
      ['[excited] Any hints for the tulips?', 'tulips'],
      ['[relaxed] What else?', 'more']
    ]
  },
  tulips: {
    line: '[whispers] Look near the water, and up on the bridges.',
    options: [
      ['[excited] Okay. I will go and ride.', 'bye'],
      ['[relaxed] What else?', 'more']
    ]
  },
  bye: {
    line: '[warmly] Thanks for stopping by. The whole city is outside, and the bike is waiting. [cheerfully] Ride safe!',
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
