/** The answer that the visitor picked: the place of the button, or null. The people read it and clear it. */
export const chat = { choice: null }
export function answer(choice) {
  chat.choice = choice
}
