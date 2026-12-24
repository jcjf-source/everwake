/** The water of the land above the stair: its sea, lakes, rivers and marshes. The waves, foam and beaches are the Reach's
 * (seaDetail.js, reachTide.js, strand.js); here is only what differs. The colours stay each country's own
 * (countryLook.js), and how much of a sea it is (`aSea`, 0 a pond … 1 open water) says how much of all this it takes.
 */

/** GLSL, in the vertex shader: out where it is deep the swell lifts the surface. The shallows lie flat, for they are waded.
 * (It only ever lifts: a trough under the level would go through the tops of the hexes below it.) */
export const landLift = `
  if (uFine > .5 && uTide.x < .5) {
    vec2 p = position.xz;
    float t = uWaterTime;
    float rise = .11+sin(dot(p,vec2(.47,.34))-t*.85)*.063+sin(dot(p,vec2(-.185,.79))-t*1.05+.7)*.047;
    transformed.y += rise*aSea*smoothstep(1.2,2.4,aDepth)*(1.+uStorm*.6);
  }`;

/** GLSL, once the water has its colour: the open sea goes down dark, light only through the backs of its waves. */
export const landDepth = `
  if (uFine > .5 && uTide.x < .5) {
    float down = smoothstep(.7,2.2,vDepth)*wSea;
    float steep = smoothstep(-.85,1.12,sw.z+.45*wv.z);
    c *= mix(1.,mix(.50,1.42,steep),down);
    c += vFar*vec3(.10,.42,.40)*steep*steep*down*(1.-.5*uStorm);
  }`;

/** GLSL, before the beach is laid over it: where it is shallow the bed shows, with the light the waves throw on it. */
export const landShallows = `
  if (uFine > .5 && uTide.x < .5 && vDepth < 1.3) {
    // (Mist and black water hide it. Ice lies over it all.)
    float clear = exp(-1.9*max(0.,vDepth-.16))*smoothstep(1.3,.75,vDepth)*(1.-.8*vStill.y)*(1.-.35*uStorm);
    float patches = uWaterQ > .5 ? vn(wP*.55+3.1)*.6+vn(mat2(.8,.6,-.6,.8)*wP*1.7-2.)*.4 : .5;
    // Weed and dark stones lie in some places and not in others.
    float weed = uWaterQ > 1.5 ? smoothstep(.56,.78,patches)*smoothstep(.35,.7,vn(mat2(.6,-.8,.8,.6)*wP*3.1+11.)) : 0.;
    vec3 floor0 = mix(vNear,vec3(dot(vNear,vec3(.4,.4,.2)))*vec3(1.50,1.24,.84),.50);
    vec3 bed = floor0*(1.62-.50*patches)*(1.-.26*weed);
    // Threads of light, drawn together where two waves cross.
    float net = 1.-abs(tideWaves.z);
    bed *= .92+.42*net*net*net+.30*tideWaves.z;
    c = mix(c,mix(bed,bed*vNear/max(.02,max(vNear.g,vNear.b)),smoothstep(.2,.95,vDepth)),clear*.92);
  }`;
