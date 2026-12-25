import { beastLift } from './leviathanWater.js';

/** The light below the stair. uTide holds the Reach flag, number of
 * released chains, campaign completion and the distant light pulse.
 * All animation is cosmetic. Neither time nor the camera moves the ship. */
export function lightTide({sun,hemi,fillLight,U},storm,wake,day,time) {
  const released=U.uTide.value.z;
  const flash=(.5+.5*Math.cos(time*1.06))**7;
  const dark=.31+day.night*.25+storm*.14-released*.22;
  U.uTide.value.w=flash;
  sun.color.setRGB(1,.49+.18*released,.274+.2*released);
  sun.intensity=(1.48+.31*released)*(1-.43*storm-.2*wake-.24*day.night);
  hemi.color.setRGB(.39,.359,.55);
  hemi.groundColor.setRGB(.104,.04,.077);
  hemi.intensity=.68+.08*flash;
  fillLight.color.setRGB(.38,.58,1);
  fillLight.intensity=.55+.18*flash+.17*storm;
  U.uBg.value.setRGB(.008,.004,.018);
  U.uMurk.value.set(.19,.12,.19);
  U.uNight.value=dark;
  U.uGlow.value=.52;
  U.uDay.value=.65+.33*released;
  U.uMoon.value=.11;
  U.uWarm.value.set(1.06,.95,.98);
  U.uStorm.value=storm;
  U.uWake.value=wake;
  return {...day,night:dark,glow:.52,day:U.uDay.value};
}

// The outer trains lift the actual mesh. Shared sample positions prevent
// seams between water cells. Ease back to the boat's wake.
export const reachSwell = `${beastLift}
float reachSwell(vec2 p, float t, float storm, vec2 keel) {
  float longWave=sin(dot(p,vec2(.47,.34))-t*.85)*.102;
  float crossing=sin(dot(p,vec2(-.185,.79))-t*1.05+.7)*.077;
  return (longWave+crossing)*smoothstep(.8,2.6,distance(p,keel))*(1.+storm*.48)+beastLift(p)*smoothstep(.8,2.6,distance(p,keel));
}
`;
// Ease back to the quays too. A whirlpool draws the sea down (whirlpool.js).
export const reachLift = `
  if (uTide.x>.5) {
    vec2 pull=poolPull(position.xz);
    transformed.y+=reachSwell(position.xz,uWaterTime,uStorm,uKeel.xy)*smoothstep(.32,2.26,aShoreD)*pull.y;
    // Its own surface is drawn over this one (glWhirlpools.js), which is cut too coarse to follow the throat and stays well under it.
    transformed.y-=(pull.x+.3*smoothstep(.45,1.,pull.x))*smoothstep(0.,1.1,aShoreD);
  }`;

// The wind's waves, from the shared tile (seaDetail.js), in place of the lakes' noise: three
// sizes of sea running the same way as the swell, sharp at the crest.
// A lake or a river has them too, low, with no swell under them (landWater.js).
export const reachRipple = `
  if (uFine > .5) {
    float blow = (.62+.6*wRough)*(1.+.45*uStorm)*max(uTide.x,.34+.66*wSea);
    grad = (wv.xy*.030+sw.xy*.20) + tideWaves.xy*blow;
    wCrest = clamp(.36+.30*tideWaves.z+.25*sw.z,0.,1.);
    if (uTide.x > .5) grad += beastSlope(wP,uWaterTime)*(1.-beast.x);
    tideBreak = wFoam;
  }`;

// Foam lies in lace, thick on a breaking crest and torn on the back of the wave.
export const reachFoam = `
  if (uFine > .5) {
    tideWaves = seaWaves(uTideWaves,wP,-1.27,13.,.50,.125,uWaterTime);
    tideWaves += seaWaves(uTideWaves,wP,-2.03,3.7,.29,.110,uWaterTime)*vec4(1.,1.,.6,1.);
    if (uWaterQ > .5) tideWaves += seaWaves(uTideWaves,wP,-.62,1.13,.15,.080,uWaterTime)*vec4(1.,1.,.2,1.);
    // Seen from high up, the sea lies calmer: what is lost to the eye goes into the roughness.
    float height = 1.-.5*smoothstep(.018,.055,length(fwidth(wP)));
    tideWaves.w += dot(tideWaves.xy,tideWaves.xy)*(1.-height);
    tideWaves.xy *= height;
    vec4 lace = tideLace = texture2D(uTideFoam,(wP+.12*tideWaves.xy-vec2(.05,.02)*uWaterTime)/2.3);
    float breaking = .30*tideWaves.z+.42*sw.z+.8*(lace.b-.5);
    float cover = (.62+.38*uStorm)*smoothstep(.62-.25*uStorm,1.25,breaking)*wSea;
    cover = max(cover,.30*smoothstep(.30,1.0,breaking)*wSea);
    wFoam = max(seaFoam(lace,cover)*.9,clamp(line,0.,1.)*(.35+.65*lace.r));
    if (uTide.x > .5) {
      beast = beastUnder(wP,tideWaves.xy,lace,uWaterTime);
      // The water it stirs is paler round it, so the shape reads on a dark sea.
      c += vec3(.030,.105,.108)*beastGlow(wP)*(1.-beast.x);
      c *= 1.-.94*beast.x;
      wFoam = max(wFoam*(1.-.45*beast.x),beast.z);
    }
  }`;

// The Reach keeps its own gradient at the drop-off. Ash-red over the
// shelf, the flat of the trough almost black, light through the crests.
export const reachDepth = `
  if (uTide.x > .5) {
    float steep = smoothstep(-.85,1.12,sw.z+.45*wv.z);
    vec3 body = mix(vFar,vNear,exp(-vDepth*.82));
    body *= mix(.45,1.55,steep);
    body += vec3(.043,.001,.006)*steep*steep*(.36+.64*open);
    body *= .66-uStorm*.24;
    vec3 cold = vec3(.006,.037,.075)*(.92+steep);
    c = mix(body,cold+body*.36,uTide.z*.84);
    // Something too long to fit in the lantern's pool. A raised Wake
    // draws it closer. Leave whitecaps and the passing hull above it.
    if (uTide.z<.5 && uWake>.22) {
      vec2 q = wP-uKeel.xy;
      q.x -= mod(t*(1.64+uWake*.63),61.)-29.;
      float tail = smoothstep(-13.,1.,q.x);
      q.y += 1.69*sin(q.x*.56-.91*t)*(1.-tail)+3.7-2.26*uWake;
      float ribs = sin(6.*q.x+.69)*.09;
      float width = .11+tail*(1.02+.62*cos(.73*q.x)) + ribs;
      float fin = max(0.,1.-abs(q.x+.68+.41*abs(q.y))*.79);
      float shadow = (1.-smoothstep(width-.15,width+.18,abs(q.y)-2.2*fin+.1*sw.z)) *
        smoothstep(-13.7,-11.,q.x)*(1.-smoothstep(.2,2.3,q.x));
      c*=1.-shadow*smoothstep(.22,.84,uWake)*.88;
    }
  }`;

// The warm corona and cold storm come from different headings. Project
// the slope into view space so the ribbons break on individual wavelets,
// even on the low detail surface. The crests carry light across the map.
export const reachSheen = `
  if (uTide.x > .5) {
    vec2 pixel = gl_FragCoord.xy / uPx;
    float side = (viewMatrix * vec4(wN.x,0.,wN.z,0.)).x;
    float east = pixel.x + .37*side;
    // Only the facets that tip a light at the eye flash. Those too small to see spread it.
    vec3 toEye = normalize(cameraPosition-vWp);
    vec3 away = normalize(vec3(-toEye.x,.16,-toEye.z));
    float spread0 = .010+tideWaves.w;
    float spark = min(1.6,seaGlint(wN,normalize(toEye+away),spread0)*.030);
    float western = exp(-abs(east-.235)*9.);
    float eastern = exp(-abs(east-.8)*8.);
    float spread = .13 + .87*pixel.y;
    float glitter = (.022+spark*.92)*spread;
    vec3 copper = mix(vec3(1.,.259,.069),vec3(1.,.64,.28),uTide.z)*western*(1.-uStorm*.65);
    vec3 lightning = vec3(.39,.615,1.)*eastern*(.82+.54*uTide.w+.35*uStorm);
    float rim = .016+.062*max(0.,wv.z+sw.z*.42);
    vec3 red = mix(vec3(.28,.029,.055),vec3(.056,.17,.25),uTide.z);
    // On the shaded half, cold skylight also reaches the troughs.
    reflectedLight.directDiffuse*=vec3(1.-.34*eastern*(1.-sDry),1.,1.);
    reflectedLight.indirectDiffuse*=vec3(1.-.26*eastern*(1.-sDry),1.,1.);
    totalEmissiveRadiance += ((copper+lightning)*glitter+red*rim)*(1.-wFoam)*(1.-sDry*(1.-.3*sGloss));
    float under = 1.-.80*beast.x*(1.-wFoam);
    reflectedLight.directDiffuse *= under;
    reflectedLight.indirectDiffuse *= under;
    reflectedLight.directSpecular *= under;
    reflectedLight.indirectSpecular *= under;
    totalEmissiveRadiance *= under;
    // The Leviathan's lights, and the edge of its wash: warm, or cool to a ship it cannot hear.
    totalEmissiveRadiance += (vec3(.10,.95,.82)*beast.y+beastTint()*beast.w*.30)*(1.-sDry);
  }`;
