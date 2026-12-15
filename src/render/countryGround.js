/**
 * What lies on the ground of each country, for the land's shader
 * (glTerrain.js `landMat`): leaf litter, bog pools, heather, cracks with
 * fire in them, wind-ribbed snow, moss with lights in it. Patterns are read
 * at map positions, so they run on across the hexes.
 *
 * `countryTop(kind, p, base, cover, top, glow, rough)`: `kind` is the
 * country's number (countryLook.js countryIndex), `p` the place on the map,
 * `base` the hex's own colour and `cover` how much of it the pattern takes
 * (grass and woods all of it, rock and sand some). It changes `top` (the
 * colour), `glow` (light given off) and `rough`.
 *
 * The finest parts fade out as the map is zoomed out (`uDetail`), where they
 * would only shimmer; on Low (`uLandQ` 0) the plain forms alone are drawn.
 * Needs glTerrain.js's NOISE, STREWN, `uDetail`, `uLandQ`, `uTime` and `uNight`.
 */
import { COUNTRY_IDS } from '../data/countries.js';

/** The soil in the cut sides of the land, by country (sRGB 0…1 of the linear light: it is dark). */
const SOILS = {
  greenwood: [0.104, 0.056, 0.027],
  emberwood: [0.13, 0.05, 0.02],
  drownmoor: [0.03, 0.03, 0.018],
  barrowdowns: [0.12, 0.1, 0.085],
  ashlands: [0.022, 0.017, 0.017],
  palereach: [0.2, 0.28, 0.4],
  gloamwood: [0.034, 0.026, 0.075],
};
const K = Object.fromEntries(COUNTRY_IDS.map((id, i) => [id, i]));
const is = (id) => `kind == ${K[id]}`;
const vec = (c) => `vec3(${c.map((v) => v.toFixed(4)).join(', ')})`;

/** Small things strewn over a grid of cells, for the land's shader and the water's. Needs NOISE. */
export const STREWN = `
  // How much of one lies here (x), and which it is (y, 0 … 1).
  vec2 strewn(vec2 q, float share) {
    vec2 cell = floor(q); vec2 f = fract(q) - 0.5;
    float r = h21(cell);
    f -= (vec2(h21(cell + 3.1), h21(cell + 7.7)) - 0.5) * 0.5;
    float a = r * 40.0; float cs = cos(a), sn = sin(a);
    f = vec2(cs * f.x + sn * f.y, cs * f.y - sn * f.x);
    float d = length(f * vec2(2.1, 4.4));
    return vec2(smoothstep(1.0, 0.72, d) * step(h21(cell + 11.3), share), h21(cell + 5.9));
  }`;

export const COUNTRY_GROUND = `
  vec3 countrySoil(int kind) {
    ${COUNTRY_IDS.slice(1).map((id) => `if (${is(id)}) return ${vec(SOILS[id])};`).join('\n    ')}
    return ${vec(SOILS.greenwood)};
  }
  // How far from the cracks of a crazed crust: 0 on one.
  float crazed(vec2 p) {
    p += 0.35 * (vec2(vn(p * 1.7), vn(p * 1.7 + 9.0)) - 0.5);
    // (One way out: a return in the middle draws a warning from Windows' shader compiler.)
    float edge = 0.0;
    if (uLandQ < 1.5) edge = min(abs(vn(p * 0.8) - 0.5), abs(vn(p * 1.1 + 31.0) - 0.5)) * 1.3;
    else {
      vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0;
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
        vec2 g = vec2(float(x), float(y));
        float d = length(g + 0.5 + 0.8 * (vec2(h21(i + g), h21(i + g + 19.7)) - 0.5) - f);
        if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
      }
      edge = d2 - d1;
    }
    return edge;
  }
  // Points of light on a grid of cells, each coming and going: how bright here (x), and which it is (y).
  vec2 specks(vec2 q, float share, float t) {
    vec2 cell = floor(q); vec2 f = fract(q) - 0.5;
    f -= (vec2(h21(cell + 1.7), h21(cell + 8.3)) - 0.5) * 0.6;
    float r = h21(cell + 4.4);
    float d = length(f);
    return vec2((smoothstep(0.13, 0.03, d) + 0.3 * smoothstep(0.42, 0.0, d)) * step(h21(cell + 13.1), share) * (0.55 + 0.45 * sin(t * (0.5 + r) + r * 40.0)), r);
  }
  // A gust going over long grass: a band of paler light, running east.
  float gustOver(vec2 p) {
    return smoothstep(0.56, 0.86, vn(vec2(p.x * 0.45 - uTime * 0.75, p.y * 0.9 + 0.25 * p.x)));
  }
  void countryTop(int kind, vec2 p, vec3 base, float cover, inout vec3 top, inout vec3 glow, inout float rough) {
    float fine = uLandQ > 0.5 ? uDetail : 0.0;
    if (${is('emberwood')}) {
      // Drifts of leaves, thickest in the hollows, over the dun grass.
      float lie = smoothstep(0.3, 0.66, vn(p * 0.95 + 2.0) * 0.7 + vn(p * 2.3) * 0.3) * cover;
      top = mix(top, vec3(0.36, 0.1, 0.022) * (0.75 + 0.5 * vn(p * 5.0)), lie * 0.42);
      if (fine > 0.01) {
        vec2 a = strewn(p * 6.0, 0.02 + 0.6 * lie * lie);
        vec2 b = strewn(p * 8.3 + 4.0, 0.5 * lie * lie);
        vec3 ca = a.y < 0.4 ? vec3(0.6, 0.13, 0.02) : a.y < 0.75 ? vec3(0.76, 0.34, 0.035) : vec3(0.4, 0.045, 0.02);
        vec3 cb = b.y < 0.5 ? vec3(0.82, 0.46, 0.07) : vec3(0.56, 0.16, 0.025);
        top = mix(top, cb * 0.85, b.x * 0.85 * fine * cover);
        top = mix(top, ca, a.x * 0.9 * fine * cover);
      }
    } else if (${is('drownmoor')}) {
      // Moss and black water: pools stand in the low places, each with a bright hem of moss.
      float low = vn(p * 1.15 + 5.0) * 0.62 + vn(p * 2.9) * 0.38;
      float pool = smoothstep(0.585, 0.625, low) * cover;
      float hem = smoothstep(0.47, 0.585, low) * (1.0 - pool) * cover;
      top = mix(top, vec3(0.105, 0.15, 0.028) * (0.7 + 0.6 * vn(p * 9.0)), hem * 0.75);
      top = mix(top, vec3(0.008, 0.012, 0.011), pool * 0.94);
      rough = mix(rough, 0.16, pool);
      top += vec3(0.02, 0.03, 0.024) * pool * smoothstep(0.5, 0.8, vn(p * vec2(1.6, 5.0) + uTime * 0.05));
    } else if (${is('barrowdowns')}) {
      // Heather in banks over pale grass, and the wind going over both.
      float bank = smoothstep(0.46, 0.62, vn(p * 0.8 + 8.0) * 0.6 + vn(p * 2.1) * 0.4) * cover;
      float tip = vn(p * 4.1) * 0.5 + vn(p * 9.0 + 3.0) * 0.5;
      top = mix(top, mix(vec3(0.06, 0.04, 0.05), vec3(0.17, 0.07, 0.16), smoothstep(0.3, 0.72, tip)), bank * 0.88);
      top *= 1.0 + (0.5 * vn(p * 19.0) - 0.25) * fine * cover;
      top *= 1.0 + 0.28 * gustOver(p) * cover;
    } else if (${is('ashlands')}) {
      // A dead crust, dusted with ash; where it is hot beneath, its cracks are lit.
      float dust = smoothstep(0.45, 0.75, vn(p * 1.1 + 3.0) * 0.65 + vn(p * 3.7) * 0.35);
      top = mix(top, vec3(0.17, 0.15, 0.145), dust * 0.4 * (0.4 + 0.6 * cover));
      float hot = smoothstep(0.42, 0.72, vn(p * 0.42 + 6.0));
      float crack = crazed(p * 1.55);
      float breath = 0.7 + 0.3 * sin(uTime * 0.6 + vn(p * 0.7) * 14.0);
      top *= mix(0.35, 1.0, smoothstep(0.0, 0.07, crack));
      glow += vec3(1.5, 0.34, 0.045) * smoothstep(0.055, 0.008, crack) * hot * breath * 1.5;
      glow += vec3(0.5, 0.07, 0.012) * smoothstep(0.34, 0.0, crack) * hot * breath * 0.42;
    } else if (${is('palereach')}) {
      // Snow: blue in the hollows, ribbed by the wind, a glitter on it here and there.
      float lie = vn(p * 0.5 + 4.0) * 0.6 + vn(p * 1.3) * 0.4;
      top = mix(top * vec3(0.66, 0.8, 1.0), top * 1.08, smoothstep(0.3, 0.68, lie));
      vec2 w = vec2(p.x * 0.96 + p.y * 0.28, p.y * 0.96 - p.x * 0.28);
      float rib = vn(vec2(w.x * 1.1 + 0.4 * vn(w * 2.0), w.y * 7.0));
      top *= 1.0 + (0.2 * smoothstep(0.35, 0.7, rib) - 0.1) * mix(0.4, 1.0, fine) * cover;
      if (fine > 0.01) {
        vec2 cell = floor(p * 26.0);
        float g = h21(cell);
        glow += vec3(0.7, 0.85, 1.0) * step(0.986, g) * smoothstep(0.35, 0.1, length(fract(p * 26.0) - 0.5)) * max(0.0, sin(uTime * 1.3 + g * 900.0)) * 0.6 * fine * (1.0 - 0.6 * uNight);
      }
    } else if (${is('gloamwood')}) {
      // Moss between blue and violet, with light in it: broad pools of it, and points that come and go.
      float drift = vn(p * 0.7 + 12.0);
      top = mix(top, vec3(0.03, 0.13, 0.15), smoothstep(0.5, 0.78, drift) * 0.6 * cover);
      top = mix(top, vec3(0.1, 0.045, 0.2), smoothstep(0.48, 0.24, drift) * 0.55 * cover);
      float lit = smoothstep(0.58, 0.86, vn(p * 1.25 + 40.0)) * (0.7 + 0.3 * sin(uTime * 0.5 + drift * 12.0));
      glow += mix(vec3(0.015, 0.2, 0.19), vec3(0.13, 0.04, 0.26), smoothstep(0.35, 0.65, vn(p * 0.5 + 3.0))) * lit * 0.55;
      if (fine > 0.01) {
        vec2 s = specks(p * 3.1, 0.34, uTime);
        glow += (s.y < 0.5 ? vec3(0.1, 0.85, 0.75) : s.y < 0.8 ? vec3(0.5, 0.25, 1.0) : vec3(0.95, 0.35, 0.75)) * s.x * 0.7 * fine;
      }
    } else {
      // The green country: grass in the wind, and small flowers in drifts.
      top *= 1.0 + 0.12 * gustOver(p) * cover;
      if (fine > 0.01) {
        float drift = smoothstep(0.5, 0.72, vn(p * 0.6 + 21.0)) * cover;
        vec2 a = strewn(p * 8.0, 0.1 * drift);
        top = mix(top, a.y < 0.45 ? vec3(0.75, 0.7, 0.5) : a.y < 0.8 ? vec3(0.75, 0.5, 0.05) : vec3(0.5, 0.2, 0.5), a.x * 0.85 * fine);
      }
    }
  }`;
