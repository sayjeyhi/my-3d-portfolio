import {
  HalfFloatType,
  LinearFilter,
  ShaderChunk,
  ShaderLib,
  Vector4,
  WebGLRenderTarget
} from 'three'
import { ROOM } from '../room'

/** Points of the picture of the lights on one side. */
export const LIGHT_POINTS = 768

/**
 * The uniforms of all standard materials get copies of vectors and pictures. These values must stay the same objects, so
 * one write changes every material.
 */
const share = value => Object.assign(value, { clone: () => value })

/** The picture of `CityLights`, seen from above: the light in RGB, and in A the light times the height of its lamp. */
export const lightTarget = new WebGLRenderTarget(LIGHT_POINTS, LIGHT_POINTS, {
  type: HalfFloatType,
  minFilter: LinearFilter,
  magFilter: LinearFilter,
  depthBuffer: false
})
/** Middle of that picture in the city as x and z, and 1 divided by its size in metres. */
export const lightArea = share(new Vector4(0, 0, 1 / 192, 0))
/** Colour and strength of the light of the sky. 1, 1, 1 is a clear day outside. The last value is the night, 0 to 1. */
export const skyLight = share(new Vector4(1, 1, 1, 0))

Object.assign(ShaderLib.physical.uniforms, {
  uCityLights: { value: share(lightTarget.texture) },
  uLightArea: { value: lightArea },
  uSkyLight: { value: skyLight }
})

/** Share of the light of the sky that comes through the window of the office. The picture of the sky has no walls. */
const THROUGH_WINDOW = 0.5
const glsl = (...values) => `vec3(${values.map(value => value.toFixed(3))})`

// Code before the lights can use the light of the sky too
ShaderChunk.common = `
#ifdef STANDARD
uniform vec4 uSkyLight;
#endif
${ShaderChunk.common}`

const SKY = 'envMapColor.rgb * envMapIntensity'
const skyChunk = ShaderChunk.envmap_physical_pars_fragment.replaceAll(
  SKY,
  `${SKY} * uSkyLight.rgb * mix(1.0, ${THROUGH_WINDOW}, insideRoom(cameraPosition - vViewPosition * mat3(viewMatrix)))`
)
ShaderChunk.envmap_physical_pars_fragment = `
uniform sampler2D uCityLights;
uniform vec4 uLightArea;
#define HAS_CITY_LIGHTS
vec4 cityLightAt(vec2 place) {
  vec2 uv = (place - uLightArea.xy) * uLightArea.z + 0.5;
  vec2 inside = smoothstep(0.5, 0.43, abs(uv - 0.5));
  return texture2D(uCityLights, uv) * inside.x * inside.y;
}
/** 1 in the office and 0 outside. */
float insideRoom(vec3 place) {
  vec3 low = ${glsl(ROOM.left, 0, ROOM.back)} - 0.06, high = ${glsl(
    ROOM.right,
    ROOM.top,
    ROOM.front
  )} + 0.06;
  vec3 part = step(low, place) * step(place, high);
  return part.x * part.y * part.z;
}
/**
 * Light that the walls, the ceiling and the floor of the office give back. Without it a face is black on the side that
 * no lamp reaches, most of all at night. The wooden floor makes it warm from below.
 */
vec3 roomLight(vec3 side) {
  vec3 light = mix(vec3(0.27, 0.2, 0.145), vec3(0.4, 0.375, 0.335), 0.5 + 0.5 * side.y);
  // The side of the window is brighter
  return light * (1.0 + 0.22 * side.z) * mix(0.75, 0.88, uSkyLight.w);
}
/** Light of the lamps on a surface that looks to \`side\`. It gets weaker above and below the height of the lamps. */
vec3 cityLight(vec3 place, vec3 side) {
  vec4 light = cityLightAt(place.xz + side.xz * 0.7);
  float height = light.a / max(dot(light.rgb, vec3(0.3, 0.59, 0.11)), 1e-4);
  float over = place.y - height;
  float fade = 1.0 / (1.0 + over * over * (over > 0.0 ? 0.3 : 0.045));
  return light.rgb * fade * 0.55 * (0.72 + 0.28 * side.y * clamp(-over, -1.0, 1.0));
}
${skyChunk}`

ShaderChunk.lights_fragment_end += `
#ifdef HAS_CITY_LIGHTS
{
  vec3 lampPlace = cameraPosition - vViewPosition * mat3(viewMatrix);
  vec3 lampSide = inverseTransformDirection(geometry.normal, viewMatrix);
  float inOffice = insideRoom(lampPlace);
  reflectedLight.directDiffuse += material.diffuseColor * mix(cityLight(lampPlace, lampSide), roomLight(lampSide), inOffice);
  // A wet street and the paint of a car show the lamps again, where the view goes after the surface
  float mirror = 1.0 - material.roughness;
  mirror *= mirror;
  if (mirror > 0.05) {
    vec3 lampBack = inverseTransformDirection(reflect(-geometry.viewDir, geometry.normal), viewMatrix);
    float far = lampBack.y > 0.0 ? 2.8 / max(lampBack.y, 0.16) : max(lampPlace.y, 0.2) / max(-lampBack.y, 0.1);
    vec3 shown = cityLightAt(lampPlace.xz + lampBack.xz * min(far, 16.0)).rgb;
    float edge = pow(1.0 - saturate(dot(geometry.normal, geometry.viewDir)), 5.0);
    reflectedLight.directDiffuse += shown * mirror * mix(material.specularColor, vec3(1.0), edge) * 1.4;
  }
}
#endif
`
