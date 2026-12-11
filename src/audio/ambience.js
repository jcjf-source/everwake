/**
 * The sound of the weather and of the Wakestorm: synthesised with the Web
 * Audio API like the battle sounds (audio/sfx.js), with no audio files.
 *
 * **Beds** run all the time and are faded towards the levels the weather
 * asks for (`ambienceLevels`), so a drizzle thickens into rain and a storm
 * eases off rather than switching:
 *  - `wash`: the body of the rain, filtered noise (brighter and fuller as it gets heavier);
 *  - `patter`: single drops, sparse clicks of noise (what makes a drizzle sound like one);
 *  - `wind`: low noise through a band that wanders, its level rising and falling in gusts;
 *  - `drone` and `breath`: a Wakestorm coming. A low beating drone and a long in-breath
 *    that swell as the warning counts down (the land drawing breath).
 *
 * **One-shots:** `thunder(distance)` (a crack, a tear and a rolling rumble when near, a softer
 * tear and the rumble far away; loud enough to stand over the storm's rain), and the Wakestorm's moments: `inhale()` when it is first felt,
 * `near(left)` (a heartbeat) at 5, 3 and 1 turns left, and `exhale(sheltered)` when it strikes.
 *
 * It makes its audio context on `unlock()` (a tap or a key press, as the music),
 * is silent whenever `isOn()` says so (the music's switch), and follows the
 * shared volume (`level`). `set({ duck })` lowers everything under a battle.
 * Nothing here reads the game: main.js says what the weather is.
 */

/** Seconds for a bed to move most of the way to a new level. */
const FADE = 1.4;
/** Overall loudness, under the music and the battle sounds. */
const MASTER = 0.55;
/** How loud the beds are while a battle is on (a share of their level). */
const DUCKED = 0.5;

const ZERO = Object.freeze({ wash: 0, patter: 0, wind: 0, drone: 0, breath: 0, washCut: 2500, windCut: 380 });

/** Each weather's beds: gains (0 to 1) and the cut-offs of the wash and the wind. */
const WEATHER_BEDS = Object.freeze({
  clear: ZERO,
  fog: Object.freeze({ ...ZERO, wind: 0.07, windCut: 240 }),
  drizzle: Object.freeze({ ...ZERO, wash: 0.08, patter: 0.5, wind: 0.05, washCut: 2600 }),
  rain: Object.freeze({ ...ZERO, wash: 0.2, patter: 0.3, wind: 0.1, washCut: 4200 }),
  storm: Object.freeze({ ...ZERO, wash: 0.36, patter: 0.32, wind: 0.3, washCut: 5600, windCut: 520 }),
});

/**
 * The beds for `weather` (data/weather.js kinds, or 'wakestorm' for the red sky
 * of one coming), and `storm`: the Wakestorm's countdown `{ left, warn }` or null.
 * While one is coming the drone and the in-breath grow as `left` falls.
 * Pure: `{ wash, patter, wind, drone, breath, washCut, windCut }`.
 */
export function ambienceLevels(weather, storm = null) {
  if (weather !== 'wakestorm' || !storm) return { ...(WEATHER_BEDS[weather] ?? ZERO) };
  const warn = Math.max(1, storm.warn);
  const near = Math.max(0, Math.min(1, 1 - storm.left / warn)); // 0 when it is first felt, 1 as it strikes
  return { ...ZERO, wind: 0.1 + 0.12 * near, windCut: 300, drone: 0.1 + 0.18 * near, breath: 0.04 + 0.12 * near };
}

/** How much a burst of the thunder's low noise is raised, to stand over the rain (rumble). */
const RUMBLE_GAIN = 2.6;

/** How long (ms) a flash's thunder takes to come at `distance` (0 overhead, 1 far off). */
export const thunderDelayMs = (distance) => Math.round(150 + 2600 * Math.max(0, Math.min(1, distance)));

/**
 * @param {{ isOn?: () => boolean, level?: () => number, context?: AudioContext | null }} [opts]
 */
export function createAmbience({ isOn = () => true, level = () => 1, context = null } = {}) {
  let ctx = context;
  const ownContext = !context;
  let built = false;
  let unlocked = !!context;
  let master = null;
  let nodes = null;
  let burstBuf = null; // shared with washBuf so one-shots never stall the main thread
  let target = { weather: 'clear', storm: null, duck: false };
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

  function loop(buffer, rate = 1) {
    const s = ctx.createBufferSource();
    s.buffer = buffer;
    s.loop = true;
    s.playbackRate.value = rate;
    s.start(ctx.currentTime + 0.01, rnd() * Math.min(1, buffer.duration * 0.5));
    return s;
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
    if (!ctx) {
      if (!AC) return false;
      ctx = new AC();
    }
    master = gain(0);
    master.connect(ctx.destination);
    const washBuf = noise(2);
    const patterBuf = noise(1.5, { drops: 90, wash: 0 });
    burstBuf = washBuf;

    // The wash: noise, its lows taken off, its highs as bright as the rain is heavy.
    const washHi = filter('highpass', 320);
    const washLo = filter('lowpass', 2500);
    const wash = gain();
    loop(washBuf).connect(washHi).connect(washLo).connect(wash).connect(master);

    // The patter: drops, through a band where they click on leaves and stone.
    const patter = gain();
    loop(patterBuf).connect(filter('bandpass', 2800, 0.6)).connect(patter).connect(master);

    // The wind: slow noise through a band that wanders, with gusts (a slow wave on its level).
    const windBand = filter('bandpass', 380, 0.9);
    const wind = gain();
    loop(washBuf, 0.5).connect(windBand).connect(wind).connect(master);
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
    droneLo.connect(drone).connect(master);
    // Its breath: noise through a band that climbs slowly and falls again, over and over.
    const breathBand = filter('bandpass', 500, 1.6);
    const breath = gain();
    loop(washBuf, 0.8).connect(breathBand).connect(breath).connect(master);
    const heave = ctx.createOscillator();
    heave.frequency.value = 0.16;
    const heaveDepth = gain(260);
    heave.connect(heaveDepth).connect(breathBand.frequency);
    heave.start();

    nodes = { wash, washLo, patter, wind, windBand, gustDepth, drone, breath };
    built = true;
    return true;
  }

  /** The master level now: off, or the volume (and the duck under a battle). */
  const masterLevel = () => (isOn() ? MASTER * Math.max(0, Math.min(1, level())) : 0);

  /** Whether any continuous bed should be audible right now. */
  function bedsSilent(l = ambienceLevels(target.weather, target.storm)) {
    return masterLevel() <= 0 || (l.wash + l.patter + l.wind + l.drone + l.breath) <= 0;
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
    if (!unlocked || !build()) return;
    const now = ctx.currentTime;
    const l = ambienceLevels(target.weather, target.storm);
    const silent = bedsSilent(l);
    if (!silent) {
      if (sleepTimer) { clearTimeout(sleepTimer); sleepTimer = null; }
      if (ctx.state === 'suspended') ctx.resume?.()?.catch?.(() => {});
    }
    const bed = target.duck ? DUCKED : 1;
    master.gain.setTargetAtTime(masterLevel(), now, 0.3);
    nodes.wash.gain.setTargetAtTime(l.wash * bed, now, FADE);
    nodes.washLo.frequency.setTargetAtTime(l.washCut, now, FADE);
    nodes.patter.gain.setTargetAtTime(l.patter * bed, now, FADE);
    nodes.wind.gain.setTargetAtTime(l.wind * bed, now, FADE);
    nodes.gustDepth.gain.setTargetAtTime(l.wind * 0.6 * bed, now, FADE);
    nodes.windBand.frequency.setTargetAtTime(l.windCut, now, FADE);
    nodes.drone.gain.setTargetAtTime(l.drone * bed, now, FADE);
    nodes.breath.gain.setTargetAtTime(l.breath * bed, now, FADE);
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
    s.connect(f).connect(g).connect(master);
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
    o.connect(g).connect(master);
    o.start(t);
    const end = t + rise + fall + 0.05;
    o.stop(end);
    if (end > activeUntil) activeUntil = end;
  }

  /** Ready for a one-shot: unlocked, built and on. */
  function ready() {
    if (!unlocked || !isOn() || !build()) return false;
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
    /** Start the audio (after a tap or a key press: the browser allows it then). */
    unlock() {
      unlocked = true;
      apply();
    },
    /** What to sound like now: `weather` (a kind, or 'wakestorm'), the Wakestorm's `storm` countdown, and `duck` under a battle. */
    set({ weather = 'clear', storm = null, duck = false } = {}) {
      target = { weather, storm, duck };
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
      const duck = target.duck ? 0.6 : 1;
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
      const peak = left <= 1 ? 1 : 0.7;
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
      const w = sheltered ? 0.55 : 1;
      sub(62, 20, t, 0.05, 3.2, 0.9 * w); // the blow
      burst('lowpass', 4200, 140, t, 0.08, 3.4, 0.7 * w, 0.7); // the rush of air
      burst('highpass', 2600, 500, t, 0.005, 0.5, 0.4 * w, 0.6); // the crack
      rumble(t + 0.15, 0.9 * w, 5);
      return true;
    },
  };
}
