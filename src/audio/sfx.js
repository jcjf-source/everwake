/**
 * Battle sounds: short effects synthesised with the Web Audio API (no audio
 * files), one for each kind of thing a card or an enemy does. Which sound
 * an event makes is decided in ui/battleFx.js; this only plays them.
 *
 * - It makes its own audio context the first time a sound is asked for,
 *   which is always after a tap or a key press (a card was played), so the
 *   browser allows it.
 * - It is silent whenever `isOn()` says so: the same switch as the music.
 * - Every sound is a few oscillators and filtered noise bursts with fast
 *   envelopes, kept quiet and dry so they sit under the score.
 */

/** Every sound this module can play. */
export const SOUND_NAMES = Object.freeze([
  'strike', 'heavy', 'guarded', 'status', 'bleed', 'block', 'dodge', 'heal', 'energy', 'draw', 'spent',
  'hurt', 'heavyHurt', 'roar', 'down', 'arrive', 'turn', 'win', 'lose', 'flee',
]);

const MASTER = 0.5;

/**
 * @param {{ isOn?: () => boolean, context?: AudioContext | null, level?: () => number }} [opts]
 *   `level`: the gain to play at now, 0 to 1 (the volume slider's, shared with the music).
 *   `context`: an audio context to use instead of making one (tests).
 */
export function createSfx({ isOn = () => true, context = null, level = () => 1 } = {}) {
  let ctx = context;
  let out = null;
  let noiseBuf = null;

  function build() {
    const AC = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (!ctx) {
      if (!AC) return false;
      ctx = new AC();
    }
    out = ctx.createGain();
    out.gain.value = MASTER;
    out.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.6), ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    let s = 0x1f3a5c79;
    for (let i = 0; i < d.length; i++) {
      s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
      d[i] = ((s >>> 0) / 0xffffffff) * 2 - 1;
    }
    return true;
  }

  /** An oscillator sliding from `f0` to `f1` over `dur` seconds, with a fast attack and a decay. */
  function tone(type, f0, f1, t, dur, peak) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + dur + 0.03);
  }

  /** A burst of noise through a filter sweeping from `f0` to `f1`. */
  function hiss(filter, f0, f1, t, dur, peak, q = 0.9) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = filter;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(out);
    src.start(t);
    src.stop(t + dur + 0.03);
  }

  /** Each sound, scheduled at time `t`. */
  const SOUNDS = {
    // A blade: a bright cut of noise over a short falling tone.
    strike(t) { hiss('highpass', 2400, 900, t, 0.09, 0.5); tone('sawtooth', 340, 150, t, 0.07, 0.16); },
    heavy(t) { hiss('highpass', 1800, 500, t, 0.14, 0.6); tone('sawtooth', 260, 70, t, 0.16, 0.26); tone('sine', 90, 45, t, 0.2, 0.4); },
    // A blow turned: a dull knock with a little ring.
    guarded(t) { tone('triangle', 880, 660, t, 0.07, 0.14); hiss('bandpass', 1200, 900, t, 0.05, 0.25, 4); },
    // A status taking hold: a sour pair of notes.
    status(t) { tone('square', 233, 220, t, 0.12, 0.07); tone('square', 311, 294, t + 0.02, 0.12, 0.05); },
    bleed(t) { tone('sine', 180, 120, t, 0.12, 0.18); hiss('lowpass', 900, 300, t, 0.1, 0.2); },
    // Block: a low, soft thud.
    block(t) { tone('triangle', 170, 95, t, 0.13, 0.3); hiss('lowpass', 700, 220, t, 0.09, 0.25); },
    // A dodge: air.
    dodge(t) { hiss('bandpass', 500, 2600, t, 0.2, 0.3, 1.4); },
    // A heal: two soft rising notes.
    heal(t) { tone('sine', 523, 540, t, 0.18, 0.16); tone('sine', 784, 800, t + 0.09, 0.26, 0.14); },
    energy(t) { tone('triangle', 660, 990, t, 0.12, 0.16); tone('sine', 1320, 1480, t + 0.05, 0.12, 0.07); },
    draw(t) { hiss('highpass', 3500, 5000, t, 0.035, 0.2); },
    spent(t) { tone('sine', 700, 350, t, 0.2, 0.09); },
    // A blow on you: lower and duller than your own.
    hurt(t) { tone('sine', 130, 60, t, 0.16, 0.45); hiss('lowpass', 1100, 300, t, 0.1, 0.35); },
    heavyHurt(t) { tone('sine', 110, 40, t, 0.26, 0.6); tone('sawtooth', 160, 60, t, 0.14, 0.14); hiss('lowpass', 1400, 200, t, 0.18, 0.5); },
    roar(t) { tone('sawtooth', 95, 70, t, 0.4, 0.2); hiss('bandpass', 260, 180, t, 0.4, 0.35, 2); },
    // An enemy falls: a tone dropping away.
    down(t) { tone('triangle', 300, 70, t, 0.32, 0.22); hiss('lowpass', 800, 150, t + 0.05, 0.25, 0.2); },
    arrive(t) { tone('sine', 110, 150, t, 0.25, 0.25); },
    turn(t) { tone('sine', 196, 196, t, 0.07, 0.07); },
    win(t) { tone('sine', 392, 392, t, 0.3, 0.14); tone('sine', 494, 494, t + 0.12, 0.3, 0.14); tone('sine', 587, 587, t + 0.24, 0.5, 0.16); },
    lose(t) { tone('sine', 147, 98, t, 0.9, 0.3); tone('sine', 110, 73, t + 0.15, 0.9, 0.25); },
    flee(t) { hiss('bandpass', 2200, 400, t, 0.3, 0.25, 1.2); },
  };

  return {
    /** The names it can play. */
    names: SOUND_NAMES,
    /**
     * Play sound `name`, `delayMs` from now. Does nothing (and returns
     * false) while sound is off, for an unknown name, or without Web Audio.
     */
    play(name, delayMs = 0) {
      if (!isOn() || !Object.hasOwn(SOUNDS, name)) return false;
      if (!out && !build()) return false;
      if (ctx.state === 'suspended') ctx.resume?.();
      out.gain.value = MASTER * Math.max(0, Math.min(1, level()));
      SOUNDS[name](ctx.currentTime + Math.max(0, delayMs) / 1000 + 0.005);
      return true;
    },
    /** Play a list of `{ at, name }` (ui/battleFx.js soundsOf), `at` in ms from now. */
    playAll(list) {
      for (const s of list) this.play(s.name, s.at);
    },
  };
}
