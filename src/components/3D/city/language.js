/** People speak Dutch in 3 of 10 cases, spread out. `i` counts the cases. */
export const languageOf = i => ((5 + 3 * i) % 10 >= 7 ? 'nl' : 'en')
