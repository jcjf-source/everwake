/**
 * Weather, the landscape and the Wakestorm. Web Audio synthesises the
 * weather and layers two short stereo field recordings into the trees.
 *
 * **Beds** run all the time and are faded towards the levels the weather
 * asks for (`ambienceLevels`), so a drizzle thickens into rain and a storm
 * eases off rather than switching:
 *  - `wash`: the body of the rain, filtered noise (brighter and fuller as it gets heavier);
 *  - `patter`: single drops, sparse clicks of noise (what makes a drizzle sound like one);
 *  - `wind`: low noise through a band that wanders, its level rising and falling in gusts;
 *  - `whistle`, `leaves`, `birds`: air through branches, patches of rustling canopy and distant calls;
 *  - `drone` and `breath`: a Wakestorm coming. A low beating drone and a long in-breath
 *    that swell as the warning counts down (the land drawing breath);
 *  - `drip` and `air`: under ground (inside a cave). Single drops of water, each given back
 *    by the rock, and the slow low air of a closed place.
 *
 * **Under ground** (`set({ inside: true })`) the weather and the Wakestorm are still out there:
 * their beds and one-shots are heard through the rock, quieter and with the highs gone
 * (`muffle`: the cut-off they all pass through), under the cave's own two beds.
 *
 * **One-shots:** `thunder(distance)` (a crack, a tear and a rolling rumble when near, a softer
 * tear and the rumble far away; loud enough to stand over the storm's rain), and the Wakestorm's moments: `inhale()` when it is first felt,
 * `near(left)` (a heartbeat) at 5, 3 and 1 turns left, and `exhale(sheltered)` when it strikes.
 *
 * It makes its audio context on `unlock()` (a tap or a key press, as the music),
 * is silent whenever `isOn()` says so (the music's switch), and follows the
 * ambience volume (`level`). `set({ duck })` lowers the beds under a battle.
 * Nothing here reads the game: main.js says what the weather is.
 *
 * A place with a sound of its own can stand in front of the weather (`place`): there is one air at a time, the
 * place's until it is let go. The weather goes on being told meanwhile, and is what comes back.
 */

import { SEA_BEDS, seaBed } from './seaBed.js';
export { reachWeather, thundery } from './seaBed.js';

/** Seconds for a bed to move most of the way to a new level. */
const FADE = 1.4;
/** Overall loudness, under the music and the battle sounds. */
const MASTER = 0.38;
/** How loud the beds are while a battle is on (a share of their level). */
const DUCKED = 0.5;
/** How much the cave's air is raised: noise kept under a couple of hundred hertz has little power left in it. */
const AIR_GAIN = 2.3;

/** Above this the surface's sound is not cut at all. */
const OPEN_AIR = 18000;
const ZERO = Object.freeze({ wash: 0, patter: 0, wind: 0, drone: 0, breath: 0, washCut: 2500, windCut: 380, drip: 0, air: 0,
  whistle: 0, leaves: 0, birds: 0, muffle: OPEN_AIR });
/** Under ground: how much of the surface's beds is left, the cut-off they are heard through, and the cave's own beds. */
const INSIDE = Object.freeze({ share: 0.45, muffle: 420, drip: 0.24, air: 0.16 });
/** Inside a ruin, under what is left of its roof: the weather is nearer and brighter, nothing drips, and the air is a hall's, quieter. */
const INSIDE_RUIN = Object.freeze({ share: 0.75, muffle: 2400, drip: 0, air: 0.07 });
/**
 * Each country's own air, out on the land (data/countries.js), under whatever the weather is doing: a wind of its own
 * pitch (`windCut` low is a moan, high a hiss), the drip of standing water, a low closed hum under great caps.
 * Forests carry more detail than open ground. The exposed countries whistle in the wind.
 */
const COUNTRY_BEDS = Object.freeze({
  greenwood: Object.freeze({ wind: 0.09, windCut: 430, whistle: 0.32, leaves: 0.2, birds: 0.24 }),
  emberwood: Object.freeze({ wind: 0.08, windCut: 620, whistle: 0.23, leaves: 0.26, birds: 0.12 }),
  drownmoor: Object.freeze({ wind: 0.055, windCut: 220, drip: 0.12, air: 0.05 }),
  barrowdowns: Object.freeze({ wind: 0.16, windCut: 420, whistle: 0.28 }),
  ashlands: Object.freeze({ wind: 0.1, windCut: 200, air: 0.07 }),
  palereach: Object.freeze({ wind: 0.15, windCut: 740, whistle: 0.32 }),
  gloamwood: Object.freeze({ wind: 0.05, windCut: 260, drip: 0.08, air: 0.12, leaves: 0.12, whistle: 0.1 }),
});
const BED_KEYS = Object.freeze(['wash', 'patter', 'wind', 'drone', 'breath']);

/** Each weather's beds: gains (0 to 1) and the cut-offs of the wash and the wind. */
const WEATHER_BEDS = Object.freeze({
  clear: ZERO,
  ...Object.fromEntries(Object.entries(SEA_BEDS).map(([key,levels])=>[key,Object.freeze({...ZERO,...levels})])),
  fog: Object.freeze({ ...ZERO, wind: 0.07, windCut: 240 }),
  drizzle: Object.freeze({ ...ZERO, wash: 0.06, patter: 0.32, wind: 0.05, washCut: 2600 }),
  rain: Object.freeze({ ...ZERO, wash: 0.12, patter: 0.23, wind: 0.1, washCut: 3800 }),
  storm: Object.freeze({ ...ZERO, wash: 0.19, patter: 0.26, wind: 0.23, washCut: 4600, windCut: 520 }),
});

/**
 * The beds for `weather` (data/weather.js kinds, or 'wakestorm' for the red sky
 * of one coming), and `storm`: the Wakestorm's countdown `{ left, warn }` or null.
 * While one is coming the drone and the in-breath grow as `left` falls.
 * `inside`: under ground (see the header): the same beds through the rock, and the cave's own. `true` or 'cave' is a
 * cave; 'ruin' is the inside of a ruin (INSIDE_RUIN).
 * `country`: the one walked in, whose own air is heard out on the land (COUNTRY_BEDS), but not under a coming Wakestorm.
 * `sanctuary`: the peak Wake band (0 through 4) of a completed journey. Gusts climb the
 * pass and rain reaches the clearing only after a Surging or Breaking expedition.
 * `terrain`: closer leaves and a stronger whistle on wooded hexes.
 */
export function ambienceLevels(weather, storm = null, { inside = false, country = null, terrain = null, sanctuary = null } = {}) {
  if (Number.isInteger(sanctuary)) {
    const band = Math.max(0, Math.min(4, sanctuary));
    const rain = Math.max(0, band - 2);
    return { ...ZERO, wind: .085 + .022 * band, windCut: 530 - 46 * band, whistle: .16, leaves: .11, birds: rain ? 0 : .14,
      wash: .046 * rain, washCut: 2100 + 670 * rain, patter: .09 * rain };
  }
  const out = outsideLevels(weather, storm);
  if (!inside) return storm ? out : withCountry(out, COUNTRY_BEDS[country], terrain, weather);
  const place = inside === 'ruin' ? INSIDE_RUIN : INSIDE;
  for (const k of BED_KEYS) out[k] *= place.share;
  if (out.surf) out.surf *= place.share;
  return { ...out, drip: place.drip, air: place.air, muffle: place.muffle };
}

/** The weather's beds with a country's own air under them: the stronger wind is the one heard. */
function withCountry(out, own, terrain, weather) {
  if (!own) return out;
  if (own.wind > out.wind) { out.wind = own.wind; out.windCut = own.windCut; }
  out.drip = own.drip ?? 0;
  out.air = own.air ?? 0;
  const forest = terrain === 'denseForest' ? 1.45 : terrain === 'forest' ? 1.2 : 0;
  out.leaves = forest ? Math.max(0.14, own.leaves ?? 0) * forest : own.leaves ?? 0;
  out.whistle = forest ? Math.max(0.18, own.whistle ?? 0) * forest : own.whistle ?? 0;
  out.birds = weather === 'clear' ? own.birds ?? 0 : 0;
  return out;
}

function outsideLevels(weather, storm) {
  if (weather !== 'wakestorm' || !storm) return { ...(WEATHER_BEDS[weather] ?? ZERO) };
  const warn = Math.max(1, storm.warn);
  const near = Math.max(0, Math.min(1, 1 - storm.left / warn)); // 0 when it is first felt, 1 as it strikes
  return { ...ZERO, wind: 0.1 + 0.12 * near, windCut: 300, drone: 0.025 + 0.055 * near, breath: 0.035 + 0.09 * near };
}

/** How much a burst of the thunder's low noise is raised, to stand over the rain (rumble). */
const RUMBLE_GAIN = 2.6;

/** How long (ms) a flash's thunder takes to come at `distance` (0 overhead, 1 far off). */
export const thunderDelayMs = (distance) => Math.round(150 + 2600 * Math.max(0, Math.min(1, distance)));

/**
 * @param {{ isOn?: () => boolean, level?: () => number, musicLevel?: () => number,
 *   context?: AudioContext | null, output?: () => AudioNode | null }} [opts]
 */
export function createAmbience({ isOn = () => true, level = () => 1, musicLevel = () => 0, context = null, output = null } = {}) {
  let ctx = context;
  const ownContext = !context && !output;
  let built = false;
  let unlocked = !!context;
  let master = null;
  let nodes = null;
  let ocean = null;
  const fields = new Map();
  let burstBuf = null; // shared with washBuf so one-shots never stall the main thread
  let target = { weather: 'clear', storm: null, duck: false, inside: false };
  /** What the surface's beds and one-shots pass through: open air, or the rock over a cave (`muffle`). */
  let surface = null;
  /** The place in front of the weather (`place`), and its own layer once built. A battle takes the air back. */
  let held = null;
  let own = null;
  const here = () => (target.duck ? null : held);
  const levelsNow = () => (here() ? { ...ZERO, ...held.levels } : ambienceLevels(target.weather, target.storm, target));
  let activeUntil = 0;
  let sleepTimer = null;
  let rand = 0x2c1b3a97;
  const rnd = () => { rand ^= rand << 13; rand ^= rand >>> 17; rand ^= rand << 5; return (rand >>> 0) / 0x100000000; };

  /** A mono buffer of `seconds` of white noise, with `drops` single drops a second added (or of drops alone). */
  function noise(seconds, { drops = 0, wash = 1 } = {}) {
    const n = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = buf.getChannelData(0);
    if (wash) {
      for (let i = 0; i < n; i++) d[i] = (rnd() * 2 - 1) * wash;
    }
    // A drop: a few milliseconds of noise falling away fast.
    const count = Math.floor(drops * seconds);
    for (let k = 0; k < count; k++) {
      const at = Math.floor(rnd() * n);
      const len = Math.floor(ctx.sampleRate * (0.002 + 0.006 * rnd()));
      const peak = 0.25 + 0.75 * rnd() ** 2;
      for (let i = 0; i < len && at + i < n; i++) d[at + i] += (rnd() * 2 - 1) * peak * Math.exp((-6 * i) / len);
    }
    return buf;
  }

  /** A mono buffer of `seconds` holding `count` drops of water: a short falling note each, and two fainter ones after it. */
  function drips(seconds, count) {
    const sr = ctx.sampleRate;
    const n = Math.floor(sr * seconds);
    const buf = ctx.createBuffer(1, n, sr);
    const d = buf.getChannelData(0);
    for (let k = 0; k < count; k++) {
      // (Spread over the loop, each a little off its place, and none in the last second: its echoes must fit.)
      const at = ((k + 0.15 + 0.7 * rnd()) / count) * (seconds - 1);
      const f = 950 + 800 * rnd();
      const peak = 0.3 + 0.5 * rnd();
      for (const [late, share, dull] of [[0, 1, 1], [0.21, 0.3, 0.92], [0.43, 0.1, 0.86]]) {
        const from = Math.floor((at + late) * sr);
        const len = Math.floor(sr * 0.09);
        for (let i = 0; i < len && from + i < n; i++) {
          const t = i / sr;
          // The note falls a fifth of its pitch as it dies.
          d[from + i] += Math.sin(2 * Math.PI * f * dull * (t - 1.1 * t * t)) * peak * share * Math.exp(-t * 55);
        }
      }
    }
    return buf;
  }

  function loop(buffer, rate = 1) {
    const s = ctx.createBufferSource();
    s.buffer = buffer;
    s.loop = true;
    s.playbackRate.value = rate;
    s.start(ctx.currentTime + 0.01, rnd() * Math.min(1, buffer.duration * 0.5));
    return s;
  }

  // Start each field recording only when first needed. Its destination
  // already follows the current terrain, even if the player has moved on.
  // The moving wind and weather continue if a file cannot be fetched.
  function field(name, dest) {
    if (fields.has(name) || !ctx.decodeAudioData) return;
    const url = new URL(`./field/${name}.mp3`, import.meta.url);
    fields.set(name, fetch(url).then(async (response) => {
      if (!response.ok) return;
      const buffer = await ctx.decodeAudioData(await response.arrayBuffer());
      const rise = gain();
      loop(buffer).connect(rise).connect(dest);
      rise.gain.setTargetAtTime(1, ctx.currentTime, 0.8);
    }).catch(() => {}));
  }

  function filter(type, freq, q = 0.7) {
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    return f;
  }

  function gain(value = 0) {
    const g = ctx.createGain();
    g.gain.value = value;
    return g;
  }

  function build() {
    if (built) return true;
    const AC = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    const bus = output?.();
    ctx ??= bus?.context;
    if (!ctx) {
      if (!AC) return false;
      ctx = new AC();
    }
    master = gain(0);
    master.connect(bus ?? ctx.destination);
    surface = filter('lowpass', OPEN_AIR, 0.5);
    surface.connect(master);
    const washBuf = noise(2);
    const patterBuf = noise(1.5, { drops: 90, wash: 0 });
    burstBuf = washBuf;

    // The wash: noise, its lows taken off, its highs as bright as the rain is heavy.
    const washHi = filter('highpass', 320);
    const washLo = filter('lowpass', 2500);
    const wash = gain();
    loop(washBuf).connect(washHi).connect(washLo).connect(wash).connect(surface);

    // The patter: drops, through a band where they click on leaves and stone.
    const patter = gain();
    loop(patterBuf).connect(filter('bandpass', 2800, 0.6)).connect(patter).connect(surface);

    // The wind: slow noise through a band that wanders, with gusts (a slow wave on its level).
    const windBand = filter('bandpass', 380, 0.9);
    const wind = gain();
    loop(washBuf, 0.5).connect(windBand).connect(wind).connect(surface);
    const gust = ctx.createOscillator();
    gust.frequency.value = 0.07;
    const gustDepth = gain();
    gust.connect(gustDepth).connect(wind.gain);
    const sway = ctx.createOscillator();
    sway.frequency.value = 0.11;
    const swayDepth = gain(140);
    sway.connect(swayDepth).connect(windBand.frequency);
    gust.start();
    sway.start();

    // The same gust moves the tree tops and lifts a narrow, breathy
    // resonance in the wind. A second, slower swell varies each pass.
    const canopy = gain(1);
    canopy.connect(surface);
    gust.connect(gain(0.53)).connect(canopy.gain);
    const swellWind = ctx.createOscillator();
    swellWind.frequency.value = 0.031;
    swellWind.connect(gain(0.38)).connect(canopy.gain);
    swellWind.start();
    const whistle = gain();
    const throat = filter('bandpass', 590, 19);
    gust.connect(gain(85)).connect(throat.frequency);
    swellWind.connect(gain(62)).connect(throat.frequency);
    loop(washBuf, 0.63).connect(throat).connect(whistle).connect(canopy);
    const leaves = gain();
    leaves.connect(canopy);
    const birds = gain();
    birds.connect(surface);

    // The Wakestorm's drone: two low saws a little apart, so it beats, kept dark.
    const drone = gain();
    const droneLo = filter('lowpass', 150, 1.2);
    for (const f of [41.2, 41.9, 61.8]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      o.connect(droneLo);
      o.start();
    }
    droneLo.connect(drone).connect(surface);
    // Its breath: noise through a band that climbs slowly and falls again, over and over.
    const breathBand = filter('bandpass', 500, 1.6);
    const breath = gain();
    loop(washBuf, 0.8).connect(breathBand).connect(breath).connect(surface);
    const heave = ctx.createOscillator();
    heave.frequency.value = 0.16;
    const heaveDepth = gain(260);
    heave.connect(heaveDepth).connect(breathBand.frequency);
    heave.start();

    // Under ground. The drip: a few single drops over nine seconds, each given back twice by the rock.
    const drip = gain();
    loop(drips(9, 5)).connect(drip).connect(master);
    // The air: very low noise, slowly swelling. (So little of white noise lies down there that it is made up for: AIR_GAIN.)
    const air = gain();
    const airGain = gain(AIR_GAIN);
    const airBand = filter('lowpass', 170, 0.8);
    loop(washBuf, 0.35).connect(airBand).connect(airGain).connect(air).connect(master);
    const swell = ctx.createOscillator();
    swell.frequency.value = 0.05;
    const swellDepth = gain(50);
    swell.connect(swellDepth).connect(airBand.frequency);
    swell.start();

    nodes = { wash, washLo, patter, wind, windBand, gustDepth, whistle, throat, leaves, birds, drone, breath, drip, air };
    built = true;
    return true;
  }

  /** The master level now: off, or the volume (and the duck under a battle). */
  const masterLevel = () => (isOn() ? MASTER * Math.max(0, Math.min(1, level())) : 0);

  /** Whether any continuous bed should be audible right now. */
  function bedsSilent(l = levelsNow()) {
    return masterLevel() <= 0 || (l.wash + l.patter + l.wind + l.drone + l.breath + l.drip + l.air + l.whistle + l.leaves + l.birds) <= 0;
  }

  /** Suspend our own AudioContext once silent beds and one-shots have finished fading out. */
  function scheduleSleep() {
    if (!ownContext || !ctx) return;
    if (sleepTimer) clearTimeout(sleepTimer);
    if (!bedsSilent()) { sleepTimer = null; return; }
    const waitMs = Math.max(FADE * 4000, (activeUntil - ctx.currentTime) * 1000 + 250);
    sleepTimer = setTimeout(() => {
      sleepTimer = null;
      if (ctx && bedsSilent() && ctx.currentTime >= activeUntil) ctx.suspend?.()?.catch?.(() => {});
    }, waitMs);
  }

  function apply() {
    if (!unlocked || (!built && !ctx && !isOn()) || !build()) return;
    const now = ctx.currentTime;
    const l = levelsNow();
    const silent = bedsSilent(l);
    if (!silent) {
      if (l.leaves) field('wind', nodes.leaves);
      if (l.birds && !target.duck) field('birds', nodes.birds);
      if (sleepTimer) { clearTimeout(sleepTimer); sleepTimer = null; }
      if (ownContext && !globalThis.document?.hidden && ctx.state === 'suspended') ctx.resume?.()?.catch?.(() => {});
    }
    const bed = target.duck ? DUCKED : 1 - 0.3 * musicLevel();
    master.gain.setTargetAtTime(masterLevel(), now, isOn() ? 0.16 : 0.035);
    nodes.wash.gain.setTargetAtTime(l.wash * bed, now, FADE);
    nodes.washLo.frequency.setTargetAtTime(l.washCut, now, FADE);
    nodes.patter.gain.setTargetAtTime(l.patter * bed, now, FADE);
    nodes.wind.gain.setTargetAtTime(l.wind * bed, now, FADE);
    nodes.gustDepth.gain.setTargetAtTime(l.wind * 0.6 * bed, now, FADE);
    nodes.windBand.frequency.setTargetAtTime(l.windCut, now, FADE);
    nodes.whistle.gain.setTargetAtTime(l.whistle * bed, now, FADE);
    nodes.throat.frequency.setTargetAtTime(320 + 0.58 * l.windCut, now, FADE);
    nodes.leaves.gain.setTargetAtTime(l.leaves * bed, now, FADE);
    nodes.birds.gain.setTargetAtTime(target.duck ? 0 : l.birds * bed, now, FADE);
    nodes.drone.gain.setTargetAtTime(l.drone * bed, now, FADE);
    nodes.breath.gain.setTargetAtTime(l.breath * bed, now, FADE);
    nodes.drip.gain.setTargetAtTime(l.drip * bed, now, FADE);
    nodes.air.gain.setTargetAtTime(l.air * bed, now, FADE);
    if (l.surf && !ocean) ocean=seaBed({ctx,buffer:burstBuf,filter,gain,loop,surface});
    ocean?.(l,bed,FADE);
    const layer = here()?.layer;
    if (own && own.layer !== layer) { own.stop(); own = null; }
    if (layer && !silent) own ??= { ...layer({ ctx, buffer: burstBuf, filter, gain, loop, surface }), layer };
    own?.set(held.mix, bed, FADE * 0.6);
    // (The rock closes over the surface's sound faster than a bed fades: going in is a step, not a walk.)
    surface.frequency.setTargetAtTime(l.muffle, now, 0.35);
    if (silent) scheduleSleep();
  }

  /** A burst of noise through a filter sliding from `f0` to `f1`, rising over `rise` s and dying over `fall` s. */
  function burst(type, f0, f1, t, rise, fall, peak, q = 0.8) {
    const s = ctx.createBufferSource();
    s.buffer = burstBuf;
    s.loop = true;
    const f = filter(type, f0, q);
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + rise + fall);
    const g = gain(0.0001);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + rise);
    g.gain.exponentialRampToValueAtTime(0.0001, t + rise + fall);
    s.connect(f).connect(g).connect(surface);
    s.start(t, rnd() * Math.min(1, (burstBuf?.duration ?? 2) * 0.5));
    const end = t + rise + fall + 0.05;
    s.stop(end);
    if (end > activeUntil) activeUntil = end;
  }

  /** A sine sliding from `f0` to `f1` with a soft attack: the weight under a boom. */
  function sub(f0, f1, t, rise, fall, peak) {
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(18, f1), t + rise + fall);
    const g = gain(0.0001);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + rise);
    g.gain.exponentialRampToValueAtTime(0.0001, t + rise + fall);
    o.connect(g).connect(surface);
    o.start(t);
    const end = t + rise + fall + 0.05;
    o.stop(end);
    if (end > activeUntil) activeUntil = end;
  }

  /** Ready for a one-shot: unlocked, built and on. */
  function ready() {
    if (!unlocked || !isOn() || globalThis.document?.hidden || !build()) return false;
    burstBuf ??= noise(2);
    if (sleepTimer) { clearTimeout(sleepTimer); sleepTimer = null; }
    if (ctx.state === 'suspended') ctx.resume?.()?.catch?.(() => {});
    master.gain.setTargetAtTime(masterLevel(), ctx.currentTime, 0.05);
    return true;
  }

  if (ownContext) {
    globalThis.document?.addEventListener?.('visibilitychange', () => {
      if (!ctx) return;
      if (globalThis.document.hidden) ctx.suspend?.()?.catch?.(() => {});
      else if (!bedsSilent()) ctx.resume?.()?.catch?.(() => {});
    });
  }

  /** A rolling rumble: several low bursts overlapping, each fading slowly. */
  /**
   * The roll of thunder: bursts of low noise one after another along `length` s, each dying slowly. Noise
   * kept under a few hundred hertz has little power left in it (a 200 Hz band of white noise is some 20 dB
   * down), so each burst is made up for it (RUMBLE_GAIN), or the roll is lost under the rain.
   */
  function rumble(t, weight, length) {
    const parts = 5 + Math.floor(rnd() * 3);
    for (let i = 0; i < parts; i++) {
      const at = t + (i === 0 ? 0 : rnd() * length * 0.6);
      const late = Math.max(0.35, 1 - (at - t) / length);
      // A burst's level falls by the same share each moment, so it is heard for about a quarter of its `fall`: long falls.
      burst('lowpass', 380 + 320 * rnd(), 130 + 60 * rnd(), at, 0.04 + 0.25 * rnd(), length * (1.1 + 1.2 * rnd()), RUMBLE_GAIN * weight * late * (0.45 + 0.55 * rnd()), 0.9);
    }
  }

  return {
    /** Wait for the requested recordings when rendering a preview offline. */
    get ready() { return Promise.all(fields.values()); },
    /** Start the audio (after a tap or a key press: the browser allows it then). */
    unlock() {
      unlocked = true;
      apply();
    },
    /**
     * What to sound like now: `weather` (a kind, or 'wakestorm'), the Wakestorm's `storm` countdown, `duck` under a
     * battle, and `inside`: under ground, where the weather is the one outside, heard through the rock.
     */
    set({ weather = 'clear', storm = null, duck = false, inside = false, country = null, terrain = null, sanctuary = null } = {}) {
      target = { weather, storm, duck, inside, country, terrain, sanctuary };
      apply();
    },
    /**
     * Put a place's air in front of the weather's, or with null give it back. `levels` are the beds above;
     * `layer(parts)` builds what it has of its own, as `{ set(mix, volume, fade), stop() }`; `mix` is handed to that
     * `set`. Call it again with the same `layer` and another `mix` to change it.
     */
    place(next) {
      held = next ?? null;
      apply();
    },
    /** Follow the on/off switch and the volume now (they are read again on every `set`). */
    refresh() {
      apply();
    },
    /** Thunder from a flash `distance` away (0 overhead, 1 far off), `delayMs` from now. */
    thunder(distance = 0.5, delayMs = 0) {
      if (!ready()) return false;
      const d = Math.max(0, Math.min(1, distance));
      const t = ctx.currentTime + Math.max(0, delayMs) / 1000 + 0.01;
      const duck = target.duck ? 0.22 : 0.36;
      const near = 1 - d;
      // The crack (near only), then the tear of it through the middle of the hearing, which carries on any speaker.
      if (d < 0.45) burst('highpass', 3200, 700, t, 0.006, 0.35, 0.8 * near * duck, 0.6);
      burst('bandpass', 1100 - 500 * d, 240, t + (d < 0.45 ? 0.02 : 0), 0.02 + 0.25 * d, 0.7 + 0.9 * d, (1.3 - 0.9 * d) * duck, 0.7);
      rumble(t + (d < 0.45 ? 0.05 : 0), (1.6 - 0.8 * d) * duck, 3 + 2.5 * d);
      sub(70, 32, t, 0.08, 1.6 + d, (0.6 - 0.3 * d) * duck);
      return true;
    },
    /** The Wakestorm is first felt: a long in-breath, rising from below. */
    inhale() {
      if (!ready()) return false;
      const t = ctx.currentTime + 0.02;
      burst('bandpass', 180, 1500, t, 3.2, 0.5, 0.5, 1.3);
      sub(30, 58, t, 3.4, 0.6, 0.35);
      return true;
    },
    /** `left` turns to go (5, 3 or 1): a heartbeat, harder at 1. */
    near(left = 3) {
      if (!ready()) return false;
      const t = ctx.currentTime + 0.02;
      const peak = left <= 1 ? 0.52 : 0.36;
      for (const [dt, p] of [[0, peak], [0.27, peak * 0.7]]) {
        sub(72, 38, t + dt, 0.01, 0.22, p);
        burst('lowpass', 400, 120, t + dt, 0.005, 0.15, p * 0.4);
      }
      return true;
    },
    /** The Wakestorm strikes: the land breathes out. Lighter when you are `sheltered`. */
    exhale(sheltered = false) {
      if (!ready()) return false;
      const t = ctx.currentTime + 0.02;
      const w = sheltered ? 0.28 : 0.52;
      sub(62, 20, t, 0.05, 3.2, 0.9 * w); // the blow
      burst('lowpass', 4200, 140, t, 0.08, 3.4, 0.7 * w, 0.7); // the rush of air
      burst('highpass', 2600, 500, t, 0.005, 0.5, 0.4 * w, 0.6); // the crack
      rumble(t + 0.15, 0.9 * w, 5);
      return true;
    },
  };
}
