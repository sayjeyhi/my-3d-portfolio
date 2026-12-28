import { useMemo } from 'react'
import { useTexture } from '@react-three/drei/core/useTexture'
import {
  CanvasTexture,
  Color,
  DoubleSide,
  MeshStandardMaterial,
  RepeatWrapping,
  ShaderChunk,
  sRGBEncoding,
  Vector3
} from 'three'
import { STOPS } from '../ride/map'

/** Poly Haven textures: [file, size in metres, mean colour, share of its own hue, roughness, normal scale, stones]. */
const TEXTURED = {
  brick: ['red_brick', 1.4, [0.282, 0.138, 0.084], 0.3, 0.92, 0.8],
  street: ['herringbone_pavement', 1.7, [0.108, 0.079, 0.052], 0.4, 0.86, 0.9, [7, 22]],
  pavement: ['concrete_pavement', 1.5, [0.22, 0.179, 0.136], 0.4, 0.9, 0.7, [3, 3]],
  asphalt: ['asphalt_02', 3, [0.107, 0.105, 0.093], 0.5, 0.93, 0.8, [16, 16]],
  roof: ['clay_roof_tiles_02', 2.5, [0.315, 0.084, 0.023], 0.1, 0.8, 1],
  bark: ['bark_brown_02', 1, [0.127, 0.102, 0.06], 0.6, 0.95, 1]
}
const FILES = Object.values(TEXTURED).flatMap(([name]) =>
  ['color', 'normal'].map(kind => `/textures/${name}_${kind}.webp`)
)

/** Strength of the light from the sky. It keeps detail in the shade. */
const SKYLIGHT = 1.6

/**
 * Reads a ground texture without a visible repeat. Patches of the ground show the texture moved by
 * whole stones, so the joints still fit. `stones` is how often the pattern repeats inside of the texture.
 */
const variedTexture = ([across, down]) => `
  float patchHash(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5); }
  float patchNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(patchHash(i), patchHash(i + vec2(1, 0)), f.x),
      mix(patchHash(i + vec2(0, 1)), patchHash(i + vec2(1, 1)), f.x),
      f.y
    );
  }
  vec2 stoneOffset(float id) {
    const vec2 STONES = vec2(${across}.0, ${down}.0);
    return floor(vec2(patchHash(vec2(id, 1.7)), patchHash(vec2(id, 9.2))) * STONES) / STONES;
  }
  vec4 readVaried(sampler2D source, vec2 uv) {
    float index = patchNoise(uv * 0.7) * 9.0;
    vec2 dx = dFdx(uv), dy = dFdy(uv);
    return mix(
      textureGrad(source, uv + stoneOffset(floor(index)), dx, dy),
      textureGrad(source, uv + stoneOffset(floor(index) + 1.0), dx, dy),
      smoothstep(0.35, 0.65, fract(index))
    );
  }`

/** Smooth noise in some sizes. */
const NOISE = `
  float dirtHash(vec2 p) {
    p = fract(p * vec2(0.1031, 0.1137));
    p += dot(p, p.yx + 33.33);
    return fract((p.x + p.y) * p.x);
  }
  float dirtNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(dirtHash(i), dirtHash(i + vec2(1, 0)), f.x),
      mix(dirtHash(i + vec2(0, 1)), dirtHash(i + vec2(1, 1)), f.x),
      f.y
    );
  }
  float dirt(vec2 p) {
    return dirtNoise(p) * 0.5 + dirtNoise(p * 2.13 + 7.1) * 0.27 + dirtNoise(p * 4.7 + 3.4) * 0.15 + dirtNoise(p * 11.3) * 0.08;
  }`

/** The v of all kerbs and of the edges of the canal. Water and leaves collect there. */
const KERBS = [1.7, 7.1, 21.9, 27.3, 52.6, 61.4, -28.7, -23.3]

/**
 * Wear of a street in the plan `p` in metres: dirt, repaired places, stains, and damp places next to the kerbs.
 * Sets `wear`, a factor for the colour, and `wet`, 0 to 1.
 */
const WEAR = `
  ${NOISE}
  void addWear(vec2 p, float isAsphalt, float isPavement, out vec3 wear, out float wet) {
    float broad = dirt(p * 0.16), small = dirt(p * 0.95 + 13.0), grain = dirtNoise(p * 34.0);
    float kerb = 100.0;
    ${KERBS.map(v => `kerb = min(kerb, abs(p.y - ${v.toFixed(1)}));`).join('\n    ')}
    wear = vec3(mix(0.7, 1.22, broad * 0.55 + small * 0.45)) * (0.93 + 0.14 * grain);

    // Repaired places: another colour, with a dark joint around them
    vec2 cells = isAsphalt > 0.5 ? vec2(7.3, 2.45) : vec2(9.1, 3.7);
    vec2 cell = floor(p / cells), inside = (p / cells - cell - 0.5) * cells;
    float luck = dirtHash(cell + 4.0);
    vec2 halfSize = vec2(0.5 + 1.9 * dirtHash(cell + 11.0), 0.25 + 0.6 * dirtHash(cell + 23.0));
    vec2 out2 = abs(inside) - halfSize;
    float edge = max(out2.x, out2.y) + (small - 0.5) * 0.05;
    if (luck > (isAsphalt > 0.5 ? 0.6 : 0.74) && isPavement < 0.5) {
      float isRepaired = smoothstep(0.012, -0.012, edge);
      vec3 tone = isAsphalt > 0.5 ? vec3(0.55 + 0.35 * dirtHash(cell + 31.0)) : mix(vec3(0.72, 0.76, 0.82), vec3(1.14, 1.04, 0.95), dirtHash(cell + 31.0));
      wear *= mix(vec3(1.0), tone, isRepaired * 0.85);
      wear *= 1.0 - 0.45 * smoothstep(0.035, 0.008, abs(edge));
    }
    // Stains: oil, chewing gum
    vec2 spot = floor(p / 1.7), at = (p / 1.7 - spot - 0.5) * 1.7;
    vec2 middle = (vec2(dirtHash(spot + 41.0), dirtHash(spot + 53.0)) - 0.5) * 1.1;
    float stain = length(at - middle) + (small - 0.5) * 0.28;
    wear *= 1.0 - 0.32 * step(0.66, dirtHash(spot + 61.0)) * smoothstep(0.3, 0.04, stain);
    vec2 gum = floor(p / 0.42), gumAt = (p / 0.42 - gum - 0.5) * 0.42;
    wear *= 1.0 - 0.4 * isPavement * step(0.8, dirtHash(gum + 71.0)) * smoothstep(0.022, 0.014, length(gumAt - (dirtHash(gum) - 0.5) * 0.25));

    // Mud and old leaves in the gutter
    float gutter = smoothstep(0.62, 0.02, kerb + (small - 0.5) * 0.5);
    wear *= mix(vec3(1.0), vec3(0.5, 0.45, 0.38), gutter * 0.8);

    // Damp places dry last in the low parts of the street
    float low = smoothstep(1.5, 0.1, kerb) * 0.13;
    wet = smoothstep(0.7, 0.725, dirt(p * vec2(0.24, 0.5) + 40.0) + low) * (1.0 - 0.75 * isPavement);
    float damp = smoothstep(0.54, 0.71, dirt(p * vec2(0.24, 0.5) + 40.0) + low);
    wear *= 1.0 - 0.36 * damp;
  }`

/** Colour of the glass of a tram, with seats behind it. */
export const TRAM_GLASS = '#1a2227'
/** Colour of the glass of a shop. Behind this colour the shader draws a shop, and behind darker glass a living room. */
export const SHOP_GLASS = '#5a4630'

/**
 * Rooms behind the windows, without geometry: the shader follows the view through the glass to
 * the walls, the floor or the ceiling of a room, so the room moves as a real one does.
 */
function addRooms(material) {
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vPlace; varying vec3 vOut; varying vec3 vLook;'
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vPlace = position; vOut = normal;
        vLook = ((modelMatrix * vec4(position, 1.0)).xyz - cameraPosition) * mat3(modelMatrix);`
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vPlace; varying vec3 vOut; varying vec3 vLook;
        ${NOISE}
        /** Inside of a tram: seats on both sides, yellow poles, lamps, and the windows of the other side. */
        vec3 tramAt(vec2 at, vec3 look) {
          vec3 way = vec3(look.xy, max(look.z, 0.02)) / max(look.z, 0.02);
          for (int i = 0; i < 4; i++) {
            float depth = i == 0 ? 0.35 : i == 1 ? 1.1 : i == 2 ? 1.75 : 2.3;
            vec2 p = at + way.xy * depth;
            if (p.y > 2.75) return vec3(0.34, 0.34, 0.32) + 0.9 * smoothstep(0.08, 0.05, abs(depth + (2.75 - at.y) / max(way.y, 0.001) - depth - 1.1));
            if (p.y < 0.55) return vec3(0.05);
            float x = fract(p.x / 0.8) - 0.5, seat = floor(p.x / 0.8);
            if (i == 0 || i == 2) {
              float edge = length(max(abs(vec2(x * 0.8, p.y - 1.35)) - vec2(0.13, 0.22), 0.0));
              if (edge < 0.07) return mix(vec3(0.03, 0.07, 0.2), vec3(0.07, 0.13, 0.3), dirtHash(floor(p * 40.0))) * (i == 0 ? 1.0 : 0.7);
              // A passenger in some of the seats
              if (dirtHash(vec2(seat, float(i))) > 0.55) {
                if (length(vec2(x * 0.8 - 0.06, p.y - 1.82)) < 0.105) return vec3(0.2, 0.12, 0.08);
                if (abs(x * 0.8 - 0.05) < 0.17 && p.y < 1.68) return mix(vec3(0.06), vec3(0.22, 0.12, 0.09), dirtHash(vec2(seat, 8.0)));
              }
            }
            if (i == 1 && abs(fract(p.x / 2.4) - 0.5) < 0.008) return vec3(0.6, 0.42, 0.04);
            if (i == 3) return p.y > 1.3 && p.y < 2.5 && abs(fract(p.x / 1.45) - 0.5) < 0.46 ? vec3(0.42, 0.45, 0.47) * (0.55 + 0.3 * p.y / 2.5) : vec3(0.2, 0.2, 0.19);
          }
          return vec3(0.1);
        }
        vec3 roomAt(vec2 at, vec3 look, bool isShop) {
          vec3 size = isShop ? vec3(4.0, 3.1, 2.6) : vec3(2.9, 3.1, 3.4);
          vec2 cell = floor(at / size.xy);
          vec3 from = vec3(at - cell * size.xy, 0.0);
          vec3 way = vec3(look.xy, max(look.z, 0.02));
          vec3 ends = (step(0.0, way) * size - from) / (way + vec3(1e-5));
          float far = min(ends.x, min(ends.y, ends.z));
          vec3 hit = from + way * far;
          float luck = dirtHash(cell + 3.0), other = dirtHash(cell + 17.0);
          vec3 wall = mix(vec3(0.42, 0.36, 0.27), mix(vec3(0.2, 0.27, 0.27), vec3(0.4, 0.2, 0.13), step(0.6, other)), step(0.45, luck));
          vec3 color = wall;
          if (far == ends.y) color = way.y > 0.0 ? vec3(0.55, 0.52, 0.46) : vec3(0.2, 0.12, 0.07) * (0.75 + 0.25 * step(0.08, fract(hit.x * 6.0)));
          else {
            vec2 p = far == ends.z ? hit.xy : hit.zy + 7.0;
            float shop = isShop ? luck : 0.0;
            if (shop > 0.62) {
              // Gallery: large pictures on a white wall
              color = vec3(0.62, 0.6, 0.56);
              vec2 frame = vec2(floor(p.x / 1.35), 0.0) + cell * 7.0;
              vec2 inside = vec2(fract(p.x / 1.35) - 0.5, 0.0) * 1.35;
              inside.y = p.y - 1.6;
              vec2 size2 = vec2(0.3 + 0.2 * dirtHash(frame), 0.35 + 0.3 * dirtHash(frame + 4.0));
              vec2 away = abs(inside) - size2;
              float edge = max(away.x, away.y);
              vec3 paint1 = 0.08 + 0.55 * vec3(dirtHash(frame + 1.0), 0.8 * dirtHash(frame + 2.0), 0.8 * dirtHash(frame + 3.0));
              vec3 paint2 = 0.08 + 0.6 * vec3(dirtHash(frame + 6.0), 0.8 * dirtHash(frame + 7.0), 0.7 * dirtHash(frame + 8.0));
              if (edge < 0.0) color = mix(paint1, paint2, smoothstep(0.42, 0.58, dirt(inside * 3.0 + frame * 5.0)));
              else if (edge < 0.035) color = vec3(0.05, 0.04, 0.03);
              else color *= 1.0 - 0.3 * smoothstep(0.12, 0.03, edge);
            } else if (shop > 0.32) {
              // Clothes on two rails
              float rail = step(1.25, p.y), y = p.y - (rail > 0.5 ? 1.3 : 0.25);
              vec2 item = vec2(floor(p.x / 0.15), rail) + cell * 13.0;
              float x = fract(p.x / 0.15) - 0.5;
              float low = 0.12 + 0.3 * dirtHash(item + 1.0);
              vec3 cloth = mix(vec3(0.07, 0.08, 0.11), vec3(0.42, 0.3, 0.2), dirtHash(item)) * mix(vec3(1.0), vec3(1.1, 0.7, 0.6), step(0.75, dirtHash(item + 3.0)));
              color = wall * 0.8;
              if (y > low && y < 0.82 && abs(x) < 0.47 - 0.3 * smoothstep(0.7, 0.82, y)) color = cloth * (0.65 + 0.5 * abs(x) + 0.25 * sin(p.x * 160.0));
              if (abs(y - 0.86) < 0.013) color = vec3(0.45);
            } else if (isShop || (far == ends.x && other > 0.82)) {
              // Shelves with goods or books
              float high = isShop ? 0.62 : 0.42;
              float row = floor(p.y / high), y = fract(p.y / high);
              float wide = isShop ? 0.13 + 0.16 * dirtHash(vec2(row, cell.x)) : 0.06;
              vec2 item = vec2(floor(p.x / wide), row) + cell * 31.0;
              // The goods of one shelf belong together
              vec3 kind = vec3(0.5, 0.34, 0.2) + 0.22 * (vec3(dirtHash(vec2(row, 3.0) + cell), dirtHash(vec2(row, 7.0) + cell), dirtHash(vec2(row, 9.0) + cell)) - 0.5);
              vec3 goods = kind * (0.35 + 0.75 * dirtHash(item));
              float isItem = step(y, 0.4 + 0.42 * dirtHash(item + 2.0)) * step(0.1, y) * step(0.16, fract(p.x / wide)) * step(isShop ? 0.22 : 0.05, dirtHash(item + 13.0));
              color = mix(wall * 0.35, goods, isItem);
              color = mix(color, vec3(0.2, 0.12, 0.06), step(y, 0.1));
            } else if (far == ends.z) {
              // A picture on the wall, and a cupboard or a sofa under it
              vec2 frame = abs(p - vec2(1.0 + luck, 1.75)) - vec2(0.42, 0.32);
              float inside = max(frame.x, frame.y);
              if (inside < 0.05) color = inside > 0.0 ? vec3(0.05) : mix(vec3(0.5, 0.45, 0.35), vec3(0.1, 0.2, 0.28), dirt(p * 4.0 + cell * 9.0));
              if (p.y < 0.85 && abs(p.x - 1.4) < 0.95) color = mix(vec3(0.24, 0.14, 0.08), vec3(0.12, 0.17, 0.2), step(0.5, other)) * (0.7 + 0.3 * step(0.03, abs(p.x - 1.4)));
            }
          }
          // Daylight comes only a little into the room. In some rooms a lamp is on.
          float isLit = isShop ? 1.0 : step(0.68, dirtHash(cell + 29.0));
          vec3 lamp = vec3(size.x * 0.5, 2.35, size.z * 0.55);
          float near = 1.0 / (1.0 + 0.9 * dot(hit - lamp, hit - lamp));
          vec3 light = vec3(0.26, 0.29, 0.33) * exp(-0.55 * hit.z) + isLit * vec3(1.5, 0.95, 0.5) * near * (isShop ? 1.1 : 0.9);
          color *= light;
          // The lamp itself
          float gap = length(cross(normalize(way), lamp - from));
          return color + isLit * vec3(1.7, 1.15, 0.6) * smoothstep(0.13, 0.1, gap);
        }`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float brightest = max(vColor.r, max(vColor.g, vColor.b));
        bool isShop = distance(vColor.rgb, vec3(0.1022, 0.0612, 0.0296)) < 0.004;
        bool isTram = distance(vColor.rgb, vec3(0.0103, 0.0160, 0.0203)) < 0.002;
        if ((brightest < 0.03 || isShop) && abs(vOut.y) < 0.5) {
          vec3 inward = -normalize(vOut);
          vec3 along = normalize(vec3(-inward.z, 0.0, inward.x));
          vec3 look = vec3(dot(vLook, along), vLook.y, dot(vLook, inward));
          diffuseColor.rgb = vec3(0.004);
          float across = dot(vPlace, along) + 400.0;
          totalEmissiveRadiance += isTram ? 0.6 * tramAt(vec2(across, vPlace.y), look) : roomAt(vec2(across, vPlace.y + 0.2), look, isShop);
        }`
      )
  }
  material.customProgramCacheKey = () => 'glass-with-rooms'
  return material
}

/** Dirt on walls, doors and stone: splashes above the street and lines that the rain made. */
function addWeather(material, strength = 1) {
  const compile = material.onBeforeCompile
  const key = material.customProgramCacheKey?.() ?? ''
  material.onBeforeCompile = (shader, gl) => {
    compile?.call(material, shader, gl)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPlace; varying vec3 vOut;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvPlace = position; vOut = normal;'
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vPlace; varying vec3 vOut;\n${NOISE}`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          bool isFlat = abs(vOut.y) > 0.7;
          float along = isFlat ? vPlace.x : dot(vPlace.xz, vec2(vOut.z, -vOut.x) / max(length(vOut.xz), 0.01));
          vec2 p = isFlat ? vPlace.xz : vec2(along, vPlace.y);
          float cloud = dirt(p * 0.55 + 5.0), rain = dirt(vec2(p.x * 5.0, p.y * 0.35));
          float splash = isFlat ? 0.0 : smoothstep(0.75, 0.0, vPlace.y - 0.35 * cloud);
          float dirty = 0.2 * smoothstep(0.35, 0.75, cloud) + 0.2 * smoothstep(0.45, 0.8, rain) * float(!isFlat) + 0.42 * splash;
          if (!isFlat && ${strength > 1 ? 'true' : 'false'}) {
            // Old walls: other bricks where somebody closed a hole, white salt, and dark lines of rain
            vec2 cells = vec2(3.7, 2.9), cell = floor(p / cells), inside = p - (cell + 0.5) * cells;
            vec2 halfSize = vec2(0.35 + 0.8 * dirtHash(cell), 0.25 + 0.7 * dirtHash(cell + 3.0));
            // The edge of a repair follows the bricks
            vec2 brick = vec2(floor(inside.x / 0.11 + mod(floor(inside.y / 0.075), 2.0)) * 0.11, floor(inside.y / 0.075) * 0.075);
            float isRepaired = step(0.6, dirtHash(cell + 9.0)) * step(max(abs(brick.x) - halfSize.x, abs(brick.y) - halfSize.y), 0.0);
            diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.68, 0.7, 0.74), vec3(1.3, 1.16, 1.02), dirtHash(cell + 5.0)), isRepaired * 0.75);
            diffuseColor.rgb *= 0.74 + 0.52 * dirt(p * 0.3 + 21.0);
            float salt = smoothstep(0.6, 0.85, dirt(p * 0.7 + 61.0)) * smoothstep(3.2, 0.6, vPlace.y);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.34, 0.31, 0.27), 0.4 * salt);
            float line = smoothstep(0.62, 0.8, dirtNoise(vec2(p.x * 7.0, p.y * 0.22 + 3.0))) * smoothstep(0.35, 0.7, dirtNoise(p * vec2(0.9, 0.35)));
            diffuseColor.rgb *= 1.0 - 0.45 * line;
          }
          if (isFlat && vPlace.y < 0.3) dirty += 0.34 * smoothstep(0.3, 0.62, dirt(p * 1.7));
          diffuseColor.rgb *= mix(vec3(1.0), vec3(0.42, 0.38, 0.32), dirty * ${strength.toFixed(
            2
          )});
        }`
      )
  }
  material.customProgramCacheKey = () => `${key}-weather-${strength}`
  return material
}

/** The colour of the vertices sets the colour, the texture only changes it around its mean. */
function tintByVertex(material, mean, hue, stones, size, name) {
  material.onBeforeCompile = shader => {
    shader.uniforms.uMean = { value: new Vector3(...mean) }
    shader.uniforms.uHue = { value: hue }
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uMean;
        uniform float uHue;
        ${stones ? variedTexture(stones) + WEAR : ''}`
      )
      .replace(
        '#include <map_fragment>',
        `vec3 texel = ${stones ? 'readVaried' : 'texture2D'}(map, vUv).rgb;
        const vec3 light = vec3(0.3, 0.59, 0.11);
        diffuseColor.rgb *= mix(vec3(dot(texel, light) / dot(uMean, light)), texel / uMean, uHue);
        ${
          stones
            ? `vec3 wear;
        float wet;
        addWear(vUv * vec2(${size.toFixed(1)}, -${size.toFixed(1)}), ${
          name === 'asphalt' ? '1.0' : '0.0'
        }, ${name === 'pavement' ? '1.0' : '0.0'}, wear, wet);
        diffuseColor.rgb *= wear;`
            : ''
        }`
      )
    if (stones)
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <normal_fragment_maps>',
          ShaderChunk.normal_fragment_maps.replaceAll(
            'texture2D( normalMap, vUv )',
            'readVaried( normalMap, vUv )'
          ) + '\nnormal = normalize(mix(normal, geometryNormal, wet * 0.85));'
        )
        .replace(
          '#include <roughnessmap_fragment>',
          '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.1, wet);'
        )
        .replace(
          '#include <lights_fragment_end>',
          '#include <lights_fragment_end>\n// The sky in a puddle, without the sun: it would draw a white ring\nreflectedLight.indirectSpecular = min(reflectedLight.indirectSpecular * (1.0 - 0.45 * wet), vec3(mix(4.0, 0.2, smoothstep(0.0, 0.1, wet))));\nreflectedLight.directSpecular *= 1.0 - smoothstep(0.0, 0.1, wet);'
        )
  }
  material.customProgramCacheKey = () => `tint-by-vertex-${name}`
}

/** The first signs belong to the stops, in the same order. */
export const SIGNS = [
  ...Object.values(STOPS).map(({ label }) => label.toUpperCase()),
  'Bakkerij Jansen',
  'De Kaaskamer',
  'Fietsenmaker',
  'Bloemen',
  'Café De Brug',
  'Boekhandel',
  'Koffie & Taart',
  'Antiek',
  'Stroopwafels',
  'Galerie Noord',
  'De Wijnkelder',
  'Kapper',
  'Haring & Zo'
]

function createSigns() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 2048
  const context = canvas.getContext('2d')
  const colors = ['#1d4b3c', '#7a1f1f', '#1f2f4d', '#2b2b2b', '#5b3a1e', '#24483a']
  SIGNS.forEach((name, i) => {
    const stop = Object.values(STOPS)[i]
    context.fillStyle = stop ? stop.color : colors[i % colors.length]
    context.fillRect(0, i * 128, 1024, 128)
    context.strokeStyle = stop ? '#ffffff' : '#d8b56a'
    context.lineWidth = 4
    context.strokeRect(14, i * 128 + 14, 996, 100)
    context.fillStyle = stop ? '#ffffff' : '#f4e3b5'
    context.font = stop ? '800 88px Inter, Arial, sans-serif' : '600 70px Georgia, serif'
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.fillText(name, 512, i * 128 + 67)
  })
  const texture = new CanvasTexture(canvas)
  texture.encoding = sRGBEncoding
  texture.anisotropy = 8
  return texture
}

/** Corners of a sign in the texture of all signs. */
export function signUvs(name) {
  const row = SIGNS.indexOf(name)
  const [low, high] = [1 - (row + 1) / SIGNS.length, 1 - row / SIGNS.length]
  return [
    [0, low],
    [1, low],
    [1, high],
    [0, high]
  ]
}

let materials
/** Materials of the city. All parts share them. */
export function useCityMaterials() {
  const textures = useTexture(FILES)
  return useMemo(() => {
    if (materials) return materials
    materials = {}
    Object.entries(TEXTURED).forEach(([name, [, size, mean, hue, roughness, bump, stones]], i) => {
      const [map, normalMap] = [textures[i * 2], textures[i * 2 + 1]]
      map.encoding = sRGBEncoding
      for (const texture of [map, normalMap]) {
        texture.wrapS = texture.wrapT = RepeatWrapping
        texture.repeat.set(1 / size, 1 / size)
        texture.anisotropy = 8
        texture.needsUpdate = true
      }
      const material = new MeshStandardMaterial({
        vertexColors: true,
        map,
        normalMap,
        roughness,
        envMapIntensity: SKYLIGHT
      })
      material.normalScale.set(bump, bump)
      tintByVertex(material, mean, hue, stones, size, name)
      materials[name] = name === 'brick' ? addWeather(material, 1.15) : material
    })
    const plain = options =>
      new MeshStandardMaterial({ vertexColors: true, envMapIntensity: SKYLIGHT, ...options })
    const signs = createSigns()
    Object.assign(materials, {
      paint: addWeather(plain({ roughness: 0.55 }), 0.75),
      stone: addWeather(plain({ roughness: 0.85 })),
      metal: plain({ roughness: 0.4, metalness: 0.6 }),
      glass: addRooms(plain({ roughness: 0.06, metalness: 0.1, envMapIntensity: 1.9 })),
      // The wheels of the trams polish the rails
      rail: plain({ roughness: 0.2, metalness: 0.92 }),
      grass: plain({ roughness: 1 }),
      cloth: plain({ roughness: 0.95, side: DoubleSide }),
      sign: new MeshStandardMaterial({
        map: signs,
        emissiveMap: signs,
        roughness: 0.6,
        emissive: new Color('#ffffff'),
        emissiveIntensity: 0.4
      })
    })
    return materials
  }, [textures])
}
useTexture.preload(FILES)
