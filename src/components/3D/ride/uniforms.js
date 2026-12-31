/**
 * Uniforms of the city materials. They are apart from `journey.js`, which needs a browser window, so the
 * tests can load the street plan without one. All parts use them through `shared`.
 */
export const cityUniforms = {
  uTime: { value: 0 },
  /** The weather: how strong the rain is, and how wet the streets are, 0 to 1. */
  uRain: { value: 0 },
  uWet: { value: 0 },
  /** 0 on a clear day, 1 when it is dark. */
  uNight: { value: 0 }
}
