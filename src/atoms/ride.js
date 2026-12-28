import { atom } from 'jotai'

/** 'dive', 'walk' or 'ride'. The director sets it. */
export const phaseAtom = atom('dive')
/** The visitor sits at the desk. */
export const isAtDeskAtom = atom(true)
/** Name of the stop next to the bike, or null. */
export const nearStopAtom = atom(null)
/** Name of the stop with an open panel, or null. */
export const panelAtom = atom(null)
/** The 3D scene has loaded and is on the screen. */
export const isReadyAtom = atom(false)
/** What somebody next to the bike says, or null. */
export const captionAtom = atom(null)
/** The answers that the visitor can give to somebody next to the bike, or null. */
export const repliesAtom = atom(null)
