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
 * - **Recorded tracks** (`tracks`, MP3 files in src/audio/assets/): where they
 *   are given they are the music, and the synthesised score only plays until
 *   the first of them sounds, or if one cannot be loaded. The calm tracks
 *   take turns, each fading into the next as it ends; as the Wake rises
 *   (`setTense`, a level) the high track of that level plays in their
 *   place, looping, and the calm one waits where it was. While the main menu
 *   is up (`setTitle`) the title track plays in place of them all, looping;
 *   and while the Hound hunts (`setHound`) its track does, in place of the
 *   calm and the high ones. Into a new world the title track is not cut off
 *   (`setTitle(false, { linger: true })`): it plays on from where it is, as
 *   the first of the calm ones, to its end, and the calm one whose turn it is
 *   follows; a rising Wake or the Hound still takes its place at once.
 *   Every change is a crossfade. They are streamed (an audio element each, fetched when first
 *   played), not decoded whole, so long tracks cost little memory and
 *   nothing at start-up.
 * - **Volume** (`setVolume`, 0 to 1) is remembered too (`everwake-volume`;
 *   full with nothing saved). The level follows its square, so the slider
 *   sounds even along its length. It scales the score and the tracks alike.
 * - The context is suspended while the page is hidden, and nothing is
 *   scheduled more than SCHEDULE_AHEAD seconds ahead, so it costs little.
 */
import { barPlan, frequencyOf, BEATS, tempoOf } from './score.js';

// The battle's sound effects live beside the music and share its on/off switch (main.js).
export { createSfx } from './sfx.js';

const STORAGE_KEY = 'everwake-music';
const VOLUME_KEY = 'everwake-volume';
const SCHEDULE_AHEAD = 0.4;
const TICK_MS = 60;
const MASTER = 0.6;
/** Recorded tracks: their level, the seconds a crossfade takes, and how long before a calm track's end the next one starts. */
const TRACK_LEVEL = 0.8;
/** How much of the music is left under ground (`setInside`). */
const INSIDE_LEVEL = 0.3;
const TRACK_FADE = 4;
const TRACK_HANDOVER = 6;

/** A stereo impulse response: decaying noise, for a cavern-like reverb. Shorter on coarse-pointer mobile GPUs/CPUs. */
function impulse(ctx, seconds = globalThis.matchMedia?.('(pointer: coarse)').matches ? 1.8 : 2.6, decay = 2.6) {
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
 * @param {{ storage?: Storage | null, prefersReducedMotion?: boolean, seed?: number | (() => number), onChange?: (on: boolean) => void,
 *   tracks?: { calm: string[], high: string[], title?: string, hound?: string } | null }} [opts]
 *   `tracks`: URLs of the recorded music: the calm tracks, which take turns, the ones for a
 *   rising Wake, one for each level of `setTense` from 1 up, the main menu's (`setTitle`) and the Hound's (`setHound`).
 */
export function createMusic({ storage = null, prefersReducedMotion = false, seed = 0, onChange = () => {}, context = null, tracks = null } = {}) {
  let saved = null;
  try { saved = storage?.getItem(STORAGE_KEY) ?? null; } catch { saved = null; }
  let on = saved === null ? !prefersReducedMotion : saved === 'on';
  let volume = 1;
  try {
    const v = Number.parseFloat(storage?.getItem(VOLUME_KEY) ?? '');
    if (v >= 0 && v <= 1) volume = v;
  } catch { volume = 1; }
  /** The volume as a gain: its square. */
  const level = () => volume * volume;
  /** Move the score's and the tracks' buses to where they should be now, over about `seconds`. */
  function settle(seconds) {
    if (!ctx) return;
    const t = ctx.currentTime;
    out.gain.cancelScheduledValues(t);
    const far = inside ? INSIDE_LEVEL : 1;
    out.gain.setTargetAtTime(on && !live ? MASTER * level() * far : 0, t, seconds);
    if (trackOut) {
      trackOut.gain.cancelScheduledValues(t);
      trackOut.gain.setTargetAtTime(on ? TRACK_LEVEL * level() * far : 0, t, seconds);
    }
  }
  /** Under ground (`setInside`): the music steps back, and the cave is heard. */
  let inside = false;
  let mood = { id: 'sanctuary', intensity: 0 };
  let ctx = null;
  let out = null;
  let reverb = null;
  let reverbConnected = false;
  let wet = null;
  let padFilter = null;
  let bellFilter = null;
  let timer = null;
  let bar = 0;
  let nextBar = 0;
  let unlocked = false;
  let noise = null;
  // Recorded tracks: their own bus, a player each, which one should sound, and whether one has started (`live`) or failed (`broken`).
  let trackOut = null;
  let players = null;
  let current = null;
  let calmIndex = 0;
  let tense = 0;
  let title = false;
  /** The title track is playing on after the menu, as the first calm track (see the header). */
  let lingering = false;
  let hound = false;
  let live = false;
  let broken = false;
  let retry = false;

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
    reverb = ctx.createConvolver();
    reverb.buffer = impulse(ctx);
    wet = ctx.createGain();
    wet.gain.value = 0.55;
    wet.connect(reverb).connect(out);
    reverbConnected = true;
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
    buildTracks();
    return true;
  }

  /** The recorded tracks' players, where there are tracks and a browser to play them. */
  function buildTracks() {
    if (!tracks || context || typeof globalThis.Audio !== 'function' || !ctx.createMediaElementSource) return;
    try {
      trackOut = ctx.createGain();
      trackOut.gain.value = 0;
      trackOut.connect(ctx.destination);
      const calm = tracks.calm.map((url) => player(url, tracks.calm.length === 1));
      players = { calm, high: tracks.high.map((url) => player(url, true)), title: tracks.title ? player(tracks.title, true) : null, hound: tracks.hound ? player(tracks.hound, true) : null };
      calmIndex = ((typeof seed === 'function' ? seed() : seed) >>> 0) % calm.length;
    } catch {
      players = null;
    }
  }

  function player(url, loop) {
    const el = new globalThis.Audio();
    el.preload = 'none';
    el.loop = loop;
    el.src = url;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    ctx.createMediaElementSource(el).connect(gain).connect(trackOut);
    const p = { el, gain, url, turn: 0 };
    el.addEventListener('playing', () => {
      if (p !== current || live || broken) return;
      // The first track sounds: the synthesised score bows out under it.
      live = true;
      settle(0.9);
      // Disconnect the convolver reverb once faded so the audio thread stops convolving silence.
      setTimeout(() => {
        if (live && reverb && reverbConnected) {
          try { reverb.disconnect(); reverbConnected = false; } catch { /* ignore */ }
        }
      }, 3500);
    });
    el.addEventListener('error', () => fail());
    // A calm track near its end hands over to the next one.
    el.addEventListener('timeupdate', () => {
      if (p === current && !tense && !title && !hound && !el.loop && el.duration - el.currentTime < TRACK_HANDOVER) nextCalm();
    });
    el.addEventListener('ended', () => { el.currentTime = 0; if (p === current) nextCalm(); });
    return p;
  }

  /** A track cannot be loaded: the synthesised score takes over for good. */
  function fail() {
    if (broken) return;
    broken = true;
    live = false;
    if (reverb && out && !reverbConnected) {
      try { reverb.connect(out); reverbConnected = true; } catch { /* ignore */ }
    }
    for (const p of [...players.calm, ...players.high, players.title, players.hound]) p?.el.pause();
    current = null;
    settle(0.8);
  }

  function fade(p, to) {
    const t = ctx.currentTime;
    p.gain.gain.cancelScheduledValues(t);
    p.gain.gain.setValueAtTime(p.gain.gain.value, t);
    p.gain.gain.linearRampToValueAtTime(to, t + TRACK_FADE);
  }

  function play(p) {
    const started = p.el.play();
    // Not allowed yet (no tap has reached this element): try again on the next one.
    started?.catch?.((err) => {
      if (err?.name !== 'NotAllowedError' || retry) return;
      retry = true;
      const again = () => {
        retry = false;
        for (const type of ['pointerup', 'keydown']) globalThis.removeEventListener?.(type, again, true);
        syncTracks();
      };
      for (const type of ['pointerup', 'keydown']) globalThis.addEventListener?.(type, again, true);
    });
  }

  /** Crossfade to `p`. The one left is paused once it is silent; `rewind` puts it back to its start. */
  function switchTo(p, rewind = false) {
    if (p === current) return;
    const old = current;
    current = p;
    if (old) {
      fade(old, 0);
      const turn = ++old.turn;
      setTimeout(() => {
        if (old.turn !== turn || current === old) return;
        old.el.pause();
        if (rewind) old.el.currentTime = 0;
      }, TRACK_FADE * 1000 + 150);
    }
    p.turn++;
    play(p);
    fade(p, 1);
  }

  function nextCalm() {
    if (tense || title || hound || broken) return;
    // The title track, played on into a new world, has reached its end: the calm one whose turn it is follows.
    if (lingering) { lingering = false; syncTracks(); return; }
    const from = players.calm[calmIndex];
    calmIndex = (calmIndex + 1) % players.calm.length;
    const to = players.calm[calmIndex];
    if (to === from) play(to); else switchTo(to, true);
  }

  /** Make the right track the one that sounds: the title track at the main menu, else the Hound's while it hunts, else the high one of the Wake's level, else the calm one whose turn it is. */
  function syncTracks() {
    if (!players || broken || !on || !ctx) return;
    const want = title && players.title ? players.title : hound && players.hound ? players.hound : tense ? players.high[tense - 1]
      : lingering && players.title ? players.title : players.calm[calmIndex];
    // Anything that takes the lingering title track's place ends its turn.
    if (want !== players.title) lingering = false;
    // The title track left starts from its top if the menu is ever shown again, and the Hound's when the next Hound comes.
    if (want !== current) switchTo(want, current === players.title || current === players.hound);
    else if (want.el.paused) play(want);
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
    // A recorded track is sounding: the score rests.
    if (live) return;
    if (nextBar < ctx.currentTime) nextBar = ctx.currentTime + 0.1;
    while (nextBar < ctx.currentTime + SCHEDULE_AHEAD) nextBar += scheduleBar(nextBar);
  }

  function start() {
    if (!ctx && !build()) return;
    ctx.resume?.();
    settle(0.8);
    if (nextBar < ctx.currentTime) nextBar = ctx.currentTime + 0.1;
    if (!timer) timer = setInterval(tick, TICK_MS);
    tick();
    syncTracks();
  }

  function stop() {
    if (!ctx) return;
    settle(0.25);
    clearInterval(timer);
    timer = null;
    setTimeout(() => {
      if (on) return;
      // Held where it was, to go on from there when the music is turned back on.
      current?.el.pause();
      ctx?.suspend?.();
    }, 1200);
  }

  const visibility = () => {
    if (!ctx || !on) return;
    if (globalThis.document?.hidden) { current?.el.pause(); ctx.suspend?.(); }
    else { ctx.resume?.(); nextBar = Math.max(nextBar, ctx.currentTime + 0.1); syncTracks(); }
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
    /**
     * How high the Wake is, as a level: 0 (the calm tracks take turns), or 1 and up (the high track of
     * that level plays in their place; past the last, the last). Only matters where there are recorded tracks.
     */
    setTense(next) {
      const level = Math.max(0, Math.min(tracks?.high.length ?? 0, Math.floor(Number(next)) || 0));
      if (tense === level) return;
      tense = level;
      if (unlocked) syncTracks();
    },
    /**
     * The main menu is up (true) or gone: its track plays in place of the others while it is. Only matters where there is a title track.
     * `linger` (as the menu goes, into a new world): the track is not cut off, but plays on to its end as the first calm track
     * (see the header). Only if it is sounding now: with the music off, or the track not yet started, there is nothing to carry on.
     */
    setTitle(next, { linger = false } = {}) {
      if (title === !!next) return;
      title = !!next;
      const p = players?.title ?? null;
      lingering = !title && !!linger && !!p && on && live && !broken && current === p;
      // It loops at the menu, and plays out once when it lingers.
      if (p) p.el.loop = !lingering;
      if (unlocked) syncTracks();
    },
    /** Under ground (true: inside a cave) the music is heard from far off, at INSIDE_LEVEL of itself; it comes back on the way out. */
    setInside(next) {
      if (inside === !!next) return;
      inside = !!next;
      if (on) settle(next ? 0.9 : 0.5);
    },
    /** The Hound is hunting the player (true) or not: its track plays in place of the calm and the high ones while it is. Only matters where there is a Hound track. */
    setHound(next) {
      if (hound === !!next) return;
      hound = !!next;
      if (unlocked) syncTracks();
    },
    /** The recorded track sounding now (its URL), or null (none has started, or they cannot be played): for checks. */
    get track() { return live && current && !broken ? current.url : null; },
    /** How loud, 0 to 1 (the slider's position; the gain is its square). */
    get volume() { return volume; },
    /** Set how loud (remembered). Returns the volume kept. */
    setVolume(next) {
      const v = Math.max(0, Math.min(1, Number(next)));
      if (!Number.isFinite(v)) return volume;
      volume = v;
      try { storage?.setItem(VOLUME_KEY, String(v)); } catch { /* private mode: not remembered */ }
      if (on) settle(0.05);
      return volume;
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
