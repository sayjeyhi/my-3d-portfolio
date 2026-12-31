import { atom } from 'jotai'

/** What the visitor can use at this place: 'door', 'bike' or null. Its place on the screen is `visit.label`. */
export const targetAtom = atom(null)
/**
 * The talk in the office, or null: { who, caption, answers }. `who` is 'jafar' or 'me', and `answers` is a list of
 * words for the buttons, or null while somebody speaks.
 */
export const talkAtom = atom(null)
