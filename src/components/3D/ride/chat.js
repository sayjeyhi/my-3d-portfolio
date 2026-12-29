/**
 * `choice` is the answer that the visitor picked: the place of the button, or null. The people read it and clear it.
 * `isOpen` is true from the question until the last words after the answer.
 * `partner` is the person that the visitor speaks to, from the answer until those last words. The rider looks there.
 */
export const chat = { choice: null, isOpen: false, partner: null }
export function answer(choice) {
  chat.choice = choice
}
