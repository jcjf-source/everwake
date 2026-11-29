/**
 * The music engine: plays the score (src/audio/score.js) with the Web
 * Audio API, synthesised in the browser (no audio files). A soft pad holds
 * each bar's chord, a bass under it, a bell-like melody over it with a long
 * reverb, and a low pulse when the land is Surging or a battle is on.
 *
 * - **Starting:** browsers only allow sound after the player does
 *   something, so the audio context is made on the first tap or key press
 *   (`unlock`), and not at all while the music is off.
 * - **Moods** change at the next bar (`setMood`), so nothing cuts off
 *   mid-phrase; the pad's filter follows the intensity smoothly.
 * - **On or off** is remembered in localStorage (`everwake-music`). With no
 *   choice saved it is on, unless the player prefers reduced motion.
 * - The context is suspended while the page is hidden, and nothing is
 *   scheduled more than SCHEDULE_AHEAD seconds ahead, so it costs little.
 */
import { barPlan, frequencyOf, BEATS, tempoOf } from './score.js';

// The battle's sound effects live beside the music and share its on/off switch (main.js).
export { createSfx } from './sfx.js';

const STORAGE_KEY = 'everwake-music';
const SCHEDULE_AHEAD = 0.4;
const TICK_MS = 60;
const MASTER = 0.6;

/** A stereo impulse response: decaying noise, for a cavern-like reverb. */
function impulse(ctx, seconds = 4.2, decay = 2.6) {
  const n = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    let s = 0x2545f491 + c;
    for (let i = 0; i < n; i++) {
      s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
      d[i] = (((s >>> 0) / 0xffffffff) * 2 - 1) * (1 - i / n) ** decay;
    }
  }
  return buf;
}

/**
 * @param {{ storage?: Storage | null, prefersReducedMotion?: boolean, seed?: number | (() => number), onChange?: (on: boolean) => void }} [opts]
 */
export function createMusic({ storage = null, prefersReducedMotion = false, seed = 0, onChange = () => {}, context = null } = {}) {
  let saved = null;
  try { saved = storage?.getItem(STORAGE_KEY) ?? null; } catch { saved = null; }
  let on = saved === null ? !prefersReducedMotion : saved === 'on';
  let mood = { id: 'sanctuary', intensity: 0 };
  let ctx = null;
  let out = null;
  let wet = null;
  let padFilter = null;
  let bellFilter = null;
  let timer = null;
  let bar = 0;
  let nextBar = 0;
  let unlocked = false;
  let noise = null;

  function build() {
    const AC = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (!context && !AC) return false;
    ctx = context ?? new AC();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 3;
    out = ctx.createGain();
    out.gain.value = 0;
    out.connect(comp).connect(ctx.destination);
    const reverb = ctx.createConvolver();
    reverb.buffer = impulse(ctx);
    wet = ctx.createGain();
    wet.gain.value = 0.55;
    wet.connect(reverb).connect(out);
    padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.Q.value = 0.7;
    padFilter.frequency.value = 700;
    padFilter.connect(out);
    padFilter.connect(wet);
    bellFilter = ctx.createBiquadFilter();
    bellFilter.type = 'lowpass';
    bellFilter.Q.value = 0.5;
    bellFilter.frequency.value = 2200;
    bellFilter.connect(out);
    bellFilter.connect(wet);
    // A second of white noise, for the battle's hats.
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return true;
  }

  /** An enveloped oscillator into `dest`. */
  function tone(type, freq, t, dur, peak, attack, release, dest, detune = 0) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    o.detune.value = detune;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.setValueAtTime(peak, t + Math.max(attack, dur));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + release);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + dur + release + 0.05);
  }

  /**
   * A bell-like note: a sine, a quiet octave and a fainter twelfth, struck
   * softly and fading. Higher notes are played quieter (the ear hears them
   * as louder), and the bells pass through a gentle low-pass so they ring
   * rather than ping.
   */
  function bell(freq, t, dur, vel) {
    const peak = 0.2 * vel * Math.min(1, (440 / freq) ** 0.5);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.03);
    g.gain.exponentialRampToValueAtTime(peak / 3, t + 0.4);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.6, dur) + 1.2);
    g.connect(bellFilter);
    for (const [mult, level, type] of [[1, 1, 'sine'], [2, 0.1, 'sine'], [3.01, 0.025, 'sine']]) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = freq * mult;
      const l = ctx.createGain();
      l.gain.value = level;
      o.connect(l).connect(g);
      o.start(t);
      o.stop(t + Math.max(0.6, dur) + 1.3);
    }
  }

  /** A low thump: a sine falling in pitch. */
  function thump(t, vel) {
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(110, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.25);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.5 * vel, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + 0.5);
  }

  /** A soft brushed hat: filtered noise. */
  function hat(t) {
    const s = ctx.createBufferSource();
    s.buffer = noise;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 6000;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.05, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
    s.connect(f).connect(g).connect(out);
    s.start(t, Math.random() * 0.8, 0.1);
  }

  function scheduleBar(t) {
    const plan = barPlan(mood, bar, typeof seed === 'function' ? seed() : seed);
    const beat = plan.seconds / BEATS;
    const len = plan.seconds;
    // The pad follows the intensity: darker and closed in the sanctuary, opening as the Wake rises.
    const cutoff = mood.id === 'sanctuary' ? 650 : mood.id === 'battle' ? 1700 : 600 + mood.intensity * 1300;
    padFilter.frequency.setTargetAtTime(cutoff, t, 1.2);
    for (const midi of plan.chord) {
      const f = frequencyOf(midi);
      // Each chord swells in under the last one's tail, so the bed never drops out between bars.
      tone('sawtooth', f, t, len, 0.03, len * 0.25, len * 0.5, padFilter, -7);
      tone('sawtooth', f, t, len, 0.03, len * 0.25, len * 0.5, padFilter, 7);
    }
    tone('triangle', frequencyOf(plan.bass), t, len, 0.09, 0.12, len * 0.35, out);
    for (const n of plan.melody) bell(frequencyOf(n.midi), t + n.beat * beat, n.dur * beat, n.vel);
    for (const p of plan.pulse) thump(t + p.beat * beat, p.vel);
    for (const h of plan.hats) hat(t + h * beat);
    bar += 1;
    return len;
  }

  function tick() {
    if (!ctx || ctx.state !== 'running') return;
    while (nextBar < ctx.currentTime + SCHEDULE_AHEAD) nextBar += scheduleBar(nextBar);
  }

  function start() {
    if (!ctx && !build()) return;
    ctx.resume?.();
    out.gain.cancelScheduledValues(ctx.currentTime);
    out.gain.setTargetAtTime(MASTER, ctx.currentTime, 0.8);
    if (nextBar < ctx.currentTime) nextBar = ctx.currentTime + 0.1;
    if (!timer) timer = setInterval(tick, TICK_MS);
    tick();
  }

  function stop() {
    if (!ctx) return;
    out.gain.cancelScheduledValues(ctx.currentTime);
    out.gain.setTargetAtTime(0, ctx.currentTime, 0.25);
    clearInterval(timer);
    timer = null;
    setTimeout(() => { if (!on) ctx?.suspend?.(); }, 1200);
  }

  const visibility = () => {
    if (!ctx || !on) return;
    if (globalThis.document?.hidden) ctx.suspend?.();
    else { ctx.resume?.(); nextBar = Math.max(nextBar, ctx.currentTime + 0.1); }
  };
  globalThis.document?.addEventListener?.('visibilitychange', visibility);

  return {
    /** Is the music on? */
    get on() { return on; },
    /** The mood it is playing (score.js moodOf). */
    get mood() { return mood; },
    /** Has the player done something yet (so sound may start)? */
    get unlocked() { return unlocked; },
    /** Call from the first tap or key press: starts the music if it is on. */
    unlock() {
      if (unlocked) return;
      unlocked = true;
      if (on) start();
    },
    /** Change the mood (from the next bar). */
    setMood(next) {
      if (next.id === mood.id && Math.abs(next.intensity - mood.intensity) < 1e-9) return;
      // A new mood starts a new phrase, so its melody begins at the top.
      if (next.id !== mood.id) bar = 0;
      mood = { id: next.id, intensity: next.intensity };
    },
    /** Turn it on or off (remembered). Returns the new state. */
    toggle(want = !on) {
      on = !!want;
      try { storage?.setItem(STORAGE_KEY, on ? 'on' : 'off'); } catch { /* private mode: not remembered */ }
      unlocked = true;
      if (on) start(); else stop();
      onChange(on);
      return on;
    },
    /**
     * Schedule bars up to `until` seconds on the context given as `context`
     * (an OfflineAudioContext: renders a preview without real time), from
     * the current mood. Returns when the last bar scheduled ends.
     */
    renderUntil(until) {
      if (!ctx && !build()) return 0;
      out.gain.value = MASTER;
      while (nextBar < until) nextBar += scheduleBar(nextBar);
      return nextBar;
    },
    /** Beats per minute now (for tests and the debug readout). */
    get tempo() { return tempoOf(mood); },
  };
}
