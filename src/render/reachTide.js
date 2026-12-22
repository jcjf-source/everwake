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
// seams between water cells. Ease back to the boat's wake and the quays.
export const reachLift = `
  if (uTide.x>.5) {
    vec2 p=position.xz;
    float t=uWaterTime;
    float longWave=sin(dot(p,vec2(.47,.34))-t*.85)*.102;
    float crossing=sin(dot(p,vec2(-.185,.79))-t*1.05+.7)*.077;
    float rise=(longWave+crossing)*smoothstep(.32,2.26,aShoreD);
    // Meet the swirling eye under its edge. An ocean crest should never
    // poke through that surface as more abyss cells are charted.
    rise*=smoothstep(20.,24.,length(p));
    transformed.y+=rise*smoothstep(.8,2.6,distance(p,uKeel.xy))*(1.+uStorm*.48);
  }`;

// Small ripples catch the light between the much larger wave fronts.
export const reachRipple = `
  if (uTide.x>.5) {
    vec4 a=texture2D(uTideWind,wP*.113-vec2(.026,.061)*uWaterTime);
    vec4 b=texture2D(uTideWind,wP.yx*.247-vec2(.084,-.052)*uWaterTime);
    grad=grad*1.18+(a.rg-.5)*.44+(b.gr-.5)*.28;
    wCrest=mix(wCrest,clamp(.68*a.b+.32*b.b,0.,1.),.31);
    tideBreak=smoothstep(.67,.91,a.b*.62+.26*b.a+.26*wv.z+.15*sw.z)*(.46+.54*b.b);
  }`;

// The Reach keeps its own gradient at the drop-off. Ash-red over the
// shelf, the flat of the trough almost black, light through the crests.
export const reachDepth = `
  if (uTide.x > .5) {
    float steep = smoothstep(-.85,1.12,sw.z+.45*wv.z);
    vec3 body = mix(vFar,vNear,exp(-vDepth*.82));
    body *= mix(.45,1.55,steep);
    body += vec3(.043,.001,.006)*steep*steep*(.36+.64*open);
    body *= 1.-uStorm*.39;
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
    float spark = smoothstep(.46,.91,wRough*.19+.46*wCrest+.25*wv.z+.34*sw.z+.16+tideBreak*.41);
    float western = exp(-abs(east-.235)*9.);
    float eastern = exp(-abs(east-.8)*8.);
    float spread = .13 + .87*pixel.y;
    float glitter = (.053+spark*spark*1.92+.53*tideBreak)*spread;
    vec3 copper = mix(vec3(1.,.259,.069),vec3(1.,.64,.28),uTide.z)*western*(1.-uStorm*.65);
    vec3 lightning = vec3(.39,.615,1.)*eastern*(.82+.54*uTide.w+.35*uStorm);
    float rim = .016+.062*max(0.,wv.z+sw.z*.42);
    vec3 red = mix(vec3(.28,.029,.055),vec3(.056,.17,.25),uTide.z);
    // On the shaded half, cold skylight also reaches the troughs.
    reflectedLight.directDiffuse*=vec3(1.-.34*eastern,1.,1.);
    reflectedLight.indirectDiffuse*=vec3(1.-.26*eastern,1.,1.);
    float cap=tideBreak*(.12+.26*uStorm)*wSea;
    totalEmissiveRadiance += ((copper+lightning)*glitter+red*rim+vec3(.81,.75,.9)*cap)*(1.-wFoam);
  }`;
