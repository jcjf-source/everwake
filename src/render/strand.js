/** Where the sea meets the land, in the Reach and above the stair (landWater.js). Nothing here is drawn by itself: the water's own mesh is
 * lifted to the lip of each beach (glTerrain.js waterSurfaceArrays), and its shader paints the sand on
 * that slope and runs the sea up and down it. So a shore costs no mesh, no pass and no texture more.
 *
 * Each point of the water by a shore is told, by `strandAt`, how wide the beach is there, how high its
 * back stands and what it is made of. The land is hexes, and so is the tide's edge drawn at a set
 * distance from it. The beach is therefore wide in the bays between two hexes and narrow off a
 * point, which draws most of the zigzag straight; noise and the swash do the rest.
 */

/** How far a beach runs out from a single hex, and how much further where two meet round a bay. */
const NARROW = 0.2, BAY = 0.27;
/** Ground that falls sheer into the sea: no beach, but the swell breaks at its foot. */
const SHEER = new Set(['rocky', 'hills', 'mountains']);
export const CLIFF = -0.12;

/** What one hex of land gives its shore: `colour` its beach's (linear), `top` how high the ground stands. */
export function shoreOf(terrain, colour, top) {
  if (SHEER.has(terrain)) return { colour: colour.map((v) => v * 0.4), top: 0, width: CLIFF };
  if (terrain === 'sand') return { colour, top, width: NARROW };
  // A bank of turf over a narrow strip of shingle.
  return { colour, top: top * 0.55, width: NARROW * 0.7 };
}

/**
 * The beach at one point: writes its colour, its width (under 0 a cliff's foot) and the height of its back
 * into `out`. `away[i]` is how far the point is from land `i` (0 on its edge), `shores[i]` that hex's shoreOf.
 */
export function strandAt(out, away, shores, count) {
  let share = 0, r = 0, g = 0, b = 0, width = 0, crowd = 0, top = 0;
  for (let i = 0; i < count; i++) {
    const near = 1 - away[i] / 1.1;
    if (near <= 0) continue;
    const s = shores[i];
    const k = near ** 6;
    share += k; width += k * s.width;
    r += k * s.colour[0]; g += k * s.colour[1]; b += k * s.colour[2];
    if (s.width > 0) crowd += Math.max(0, 1 - away[i] / 0.5);
    if (away[i] < 1e-4) top = Math.max(top, s.top);
  }
  if (!share) { out[0] = out[1] = out[2] = out[3] = out[4] = 0; return out; }
  out[0] = r / share; out[1] = g / share; out[2] = b / share;
  out[3] = width / share + BAY * Math.min(1, Math.max(0, crowd - 1));
  out[4] = top;
  return out;
}

/** GLSL: how many waves have come in at `p` (each stretch of coast has its own time in the wave). The spray off
 * the rocks keeps to it too (rockyShore.js). It reads `vn`, uWaterTime and uWaterQ. */
export const strandBeat = `
  float strandTime(vec2 p, float bend) {
    return uWaterTime*.145+(uWaterQ > .5 ? 1.25*vn(p*.42+9.)+.12*bend : .5*bend+dot(p,vec2(.11,.07)));
  }`;

/** GLSL, before the water is coloured. `d`, the way to the land, becomes the way to the tide's edge. */
export const strandEdge = `
  // (Before the first ship is taken the harbour has the lakes' water, which reads no foam of its own.)
  if (uStrand > .5 && uFine < .5) tideLace = texture2D(uTideFoam,(wP-vec2(.05,.02)*uWaterTime)/2.3);
  if (uStrand > .5 && vShoreD < .98) {
    // A lake only laps at its edge, and a marsh hardly that.
    float slack = (1.-.7*vStill.y)*max(uTide.x,.3+.7*wSea);
    float grainy = uWaterQ > .5 ? vn(wP*4.3+1.7)-.5 : 0.;
    // Spits and bays of its own, longer than a hex's side, so the edge does not turn at every corner.
    float bend = vn(wP*1.15+4.2)-.5;
    sWide = max(0.,vStrand.w*(1.+.35*bend+.5*grainy)+smoothstep(0.,.07,vStrand.w)*(.04+.36*bend));
    sPhase = fract(strandTime(wP,bend));
    sRun = smoothstep(0.,.3,sPhase)*(1.-smoothstep(.3,.97,sPhase));
    sHigh = sWide*(.72+.12*uStorm+.3*grainy-.3*bend)*slack;
    sSea = vShoreD-sWide;
    d = max(0.,sSea);
  }`;

/** GLSL, after the sea has its colour and its foam: the sand, wet and dry, and the wash over it. */
export const strandWash = `
  if (uStrand > .5 && vShoreD < .98) {
    float sandy = smoothstep(0.,.07,vStrand.w);
    float sheet = sSea+sHigh*sRun;
    float out1 = max(0.,sSea);
    // Clear at the edge, the sea's own colour half a hex out.
    float deep = sheet > 0. ? 1.-exp(-(1.1*out1+6.5*out1*out1+.7*sheet)) : 0.;
    deep = max(deep,1.-sandy);
    if (deep < .97) {
      // What a wave wet it leaves dark, and the dark goes as the next one gathers.
      float drying = sPhase < .3 ? 1. : smoothstep(.5,1.,sPhase);
      float soaked = smoothstep(-sHigh-.10,-sHigh+.05,sSea)*(1.-.38*drying);
      vec3 sand = vStrand.rgb*(.76+.48*(uWaterQ > 1.5 ? fbm(wP*.33) : vn(wP*.33)));
      if (uWaterQ > .5) sand *= .84+.32*vn(wP*(uWaterQ > 1.5 ? 27. : 9.));
      vec3 wet = sand*vec3(.36,.31,.36)+vec3(.050,.040,.062)*soaked*(1.-drying)*(.4+tideLace.b);
      // The bed through the water, with the light the waves throw on it.
      vec3 bed = (sand*.46+.34*mix(vNear,vec3(.10,.30,.34),.84*uTide.z))*(1.+.26*tideWaves.z);
      bed = mix(wet,bed,smoothstep(-.02,.13,sSea));
      c = mix(mix(sand,wet,soaked),c,deep);
      if (sheet > 0.) c = mix(bed,c,deep);
      sDry = sandy*(1.-deep)*(sheet > 0. ? .5 : 1.);
      sGloss = soaked;
      wMatte = max(wMatte,sDry*(1.-.8*soaked));
    }
    // The front of a wave, the lace drawn out behind it, the froth it leaves at its height,
    // and the next one coming in. No two stretches of any of them are as thick.
    float thick = .45+.75*tideLace.b;
    float rush = 1.-smoothstep(.3,.8,sPhase);
    float lip = smoothstep(.075,.0,abs(sheet-.03))*(.22+.42*rush);
    float trail = smoothstep(.36,.0,sheet)*step(0.,sheet)*(.16+.30*rush);
    float left = sPhase < .3 ? 0. : smoothstep(.03,0.,abs(sSea+sHigh))*(1.-smoothstep(.45,.95,sPhase))*.45;
    float next = smoothstep(.08,.0,abs(sSea-.03-.62*(1.-sPhase)))*smoothstep(.25,.8,sPhase)*.40;
    float froth = max(max(max(lip,trail),left)*sandy,next)*thick;
    // Off rock there is no run to spend it on. It heaps at the foot, is flung back white, and drains off in rags.
    float flung = smoothstep(.04,.16,sPhase)*(1.-smoothstep(.2,.8,sPhase));
    float foot = smoothstep(.15+.34*flung+.1*uStorm,0.,vShoreD+.10*(tideLace.b-.5));
    froth = max(froth,(1.-sandy)*foot*(.42+.5*flung));
    if (sheet < 0. && sandy > .5) wFoam = 0.;
    froth *= (1.+.3*uStorm)*(1.-.75*vStill.y);
    // Mostly a soft sheet, with only the thickest of it drawn in threads.
    wFoam = max(wFoam,min(.92,froth*(.22+1.05*tideLace.r*tideLace.r)+.45*seaFoam(tideLace,froth*.8)));
  }`;

/** GLSL: the slope of the beach under what little water is on it. */
export const strandSlope = 'if (sDry > 0.) grad = mix(grad,vShoreDir*.13,sDry);';

/** GLSL, for the sides of the land: stone the swell keeps wet. */
export const strandCliff = `
  if (uStrand > .5 && vUp < .5) {
    float damp = smoothstep(.2,.05,vWp.y-.09*vn(p*4.7)-.03*sin(uTime*.91+7.*vn(p*.42+9.)));
    c *= 1.-.62*damp;
    landRough = mix(landRough,.34,damp);
  }`;
