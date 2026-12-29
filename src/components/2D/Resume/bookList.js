/**
 * The books that I wrote, and the one that I translated. `wrap` is the full cover: front, spine and back,
 * from left to right. These books are read from right to left, so the front is on the left.
 */
export const BOOKS = [
  {
    title: 'Better understanding of JavaScript',
    subtitle: 'JavaScript fundamentals, 250 pages',
    wrap: '/books/javascript.webp',
    front: '/books/javascript-front.webp',
    link: 'https://github.com/Mariotek/better-understanding-of-javascript',
    // Width and thickness for a height of 1
    size: [0.7, 0.07]
  },
  {
    title: 'React.js interview questions',
    subtitle: '320 questions and answers',
    wrap: '/books/react.webp',
    front: '/books/react-front.webp',
    link: 'https://github.com/Mariotek/reactjs-persian-interview-questions',
    size: [0.7, 0.06]
  },
  {
    title: 'JavaScript interview questions',
    subtitle: '500 questions and answers, translated',
    wrap: '/books/js-questions.webp',
    front: '/books/js-questions-front.webp',
    link: 'https://github.com/Mariotek/javascript-persian-interview-questions',
    size: [0.7, 0.065]
  }
]

/** Parts of the width of a cover wrap: where the front ends and where the back starts. */
export const SPINE = [0.482, 0.518]
