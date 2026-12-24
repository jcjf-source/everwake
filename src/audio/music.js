/**
 * The music engine streams the recorded collection through Web Audio.
 * The synthesised score (score.js) is a fallback when no recordings work.
 *
 * - **Starting:** browsers only allow sound after the player does
 *   something, so the audio context is made on the first tap or key press
 *   (`unlock`), and not at all while the music is off.
 * - **Moods** change at the next bar (`setMood`), so nothing cuts off
 *   mid-phrase; the pad's filter follows the intensity smoothly.
 * - **On or off** is remembered in localStorage (`everwake-music`). With no
 *   choice saved it is on, unless the player prefers reduced motion.
 * - **Recorded tracks** (`tracks`, MP3 files in src/audio/assets/): where they
 *   are given they are the music, including their quiet intervals. A
 *   track that can't be loaded is passed over, and what was playing plays on.
 *   One sounds at a time, the first of these that applies (`pick`):
 *   1. the one listened to from the Menu (`audition`);
 *   2. the title theme at the main menu and throughout the cliff stair and overlook;
 *   3. nothing, while the player falls (`setFalling`: it fades out over the fall);
 *   4. the Way Down, once through, after the Stair-warden falls (`playWayDown`);
 *   5. the battle's, while there is one (`setBattle`, audio/battleTrack.js);
 *   6. the Hound, then the approaching Wakestorm (ambience alone), then
 *      the exploration song. Only choose a new song after the last one
 *      finishes and the landscape has had a little time to itself.
 *   At sea in the Drowned Reach each sea has a song (`setMap` `theme`, audio/seaMusic.js). Sailing into the next one
 *   crossfades to its song over SEA_FADE seconds; the one left keeps its place. It is silent (`hush`) where the
 *   sea itself should be heard. A broken chain and the first morning each have a piece, heard once after a silence
 *   (`playOnce`): over everything but a battle and the main menu.
 *   Into a new world the title track is not cut off (`setTitle(false, { linger:
 *   true })`): it plays until the first break as a calm track. A new
 *   world's own first calm track is the one marked `first` (`newWorld`).
 * - **The map's tracks are streamed**, an audio element each, fetched when first
 *   played: long ones cost little memory, and nothing at start-up. An element
 *   can't loop without a gap (an MP3 is padded at both ends) nor start on a
 *   beat, which these do not need.
 * - **Full-length battle tracks** stream from a chosen entry point. Only
 *   bespoke timed loops are decoded whole (an AudioBuffer), because they must
 *   loop without a seam and change on a bar line. That is some 23 MB a minute at
 *   48 kHz, so at most DECODED are held: the one playing and one more (the
 *   warden's next phase, made ready as the one before it starts). One is fetched
 *   as a fight nears (`prepare`) or begins, and let go HOLD seconds after it was
 *   last wanted. Until it is ready, what was playing plays on.
 * - **Changes** are crossfades. A fight's track comes in on its first beat as the
 *   map's drops away under it, and goes out gently; the map's comes back where
 *   it was. A fight soon after another takes the track up at the bar where the
 *   last one left it, not from the top. Between the warden's phases the change
 *   waits for a bar line of the track sounding; another asked for before then
 *   takes the place of the one waiting.
 * - **Volume** (`setVolume`, 0 to 1) is remembered too (`everwake-volume`;
 *   full with nothing saved), and the sounds' own beside it (`setSoundVolume`,
 *   `everwake-sound-volume`; the one volume there was, where only that is saved):
 *   and the ambience slider inherits that value until set. The level follows its square, so the slider
 *   sounds even along its length. It scales the score and the tracks alike.
 * - The context is suspended while the page is hidden, and nothing is
 *   scheduled more than SCHEDULE_AHEAD seconds ahead, so it costs little.
 */
import { barPlan, frequencyOf, BEATS, tempoOf } from './score.js';

// The battle's sound effects live beside the music and share its on/off switch (main.js).
export { createSfx } from './sfx.js';
export { createGameOutput } from './mix.js';
export { recordings } from './recordings.js';
export { TRACKS } from './tracks.js';
export { battleTrackOf } from './battleTrack.js';
export { createSeaScore } from './seaMusic.js';

const STORAGE_KEY = 'everwake-music';
const VOLUME_KEY = 'everwake-volume';
const SOUND_VOLUME_KEY = 'everwake-sound-volume';
const AMBIENCE_VOLUME_KEY = 'everwake-ambience-volume';
const SCHEDULE_AHEAD = 0.4;
const TICK_MS = 60;
const MASTER = 0.36;
const TRACK_LEVEL = 0.8;
/** How much of the music is left under ground (`setInside`). */
const INSIDE_LEVEL = 0.3;
const TRACK_FADE = 4;
/** From one sea's song to the next, and down into the silence of a squall or a dive. */
const SEA_FADE = 6;
// Seconds of ambience between completed songs.
const REST = () => 35 + Math.random() * 25;
/**
 * A battle's changes, in seconds: its track in (from the top, on the beat; taken up again, softer) and the map's out
 * under it; its track out and the map's back in; and from one phase to the next, from the bar line.
 */
const FIGHT = Object.freeze({ top: 0.05, again: 0.7, mapOut: 0.09, out: 2.6, mapIn: 4, phaseIn: 0.02, phaseOut: 0.4 });
/** Into the Way Down; listening from the Menu; and the music coming back out of silence. */
const WAY_DOWN = Object.freeze({ in: 0.3, out: 1.6 });
// Equal ramps keep a run of rapid Play presses from stacking several loud previews.
const AUDITION = Object.freeze({ in: 0.25, out: 0.25 });
const FROM_SILENCE = 6;
/** How many of the battle's tracks are held decoded, and for how many seconds after one was last wanted. */
const DECODED = 2;
const HOLD = 90;
/** The soonest a bar line may be for a change to land on it (seconds); nearer than this, it is the next one. */
const BAR_LEAD = 0.06;
/** The warden's tracks in order. Where one can't be loaded the one before it plays on. */
const PHASES = Object.freeze(['boss1', 'boss2', 'boss3']);
const SILENT = Object.freeze({ from: 0, to: 0, t0: 0, t1: 0 });

// The offline mix check measures every possible phase change with these same fades.
export { FIGHT, PHASES, TRACK_LEVEL };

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
 *   onTrack?: () => void, tracks?: { calm: Track[], high: Track[], lands?: Record<string, Track>, seas?: Record<string, Track>, once?: Record<string, Track>, home?: Track, fallback?: Track, title?: Track, hound?: Track, wayDown?: Track,
 *   battle?: Record<string, { url: string, gain?: number, entry?: number, bpm?: number, beatsPerBar?: number, loopStart?: number, loopEnd?: number }> } | null,
 *   output?: () => AudioNode | null }} [opts]
 *   `tracks`: the recorded music: the calm tracks, which take turns, the ones for a rising Wake, one for each
 *   level of `setTense` from 1 up, the main menu's (`setTitle`), the Hound's (`setHound`), the one after the
 *   warden (`playWayDown`), the Reach's seas by name and what is heard once there (`playOnce`), and the battle's by name (`setBattle`; audio/tracks.js).
 *   `onTrack`: called when the track sounding, or whether one can be played, changes.
 * @typedef {string | { url: string, gain?: number, first?: boolean, menu?: { start: number, fade: number, gain: number } }} Track
 *   The title's optional `menu` cue is in seconds, with its own gain before the volume slider.
 */
export function createMusic({ storage = null, prefersReducedMotion = false, seed = 0, onChange = () => {}, onTrack = () => {}, context = null, tracks = null, output = null } = {}) {
  let saved = null;
  try { saved = storage?.getItem(STORAGE_KEY) ?? null; } catch { saved = null; }
  let on = saved === null ? !prefersReducedMotion : saved === 'on';
  const savedVolume = (key, otherwise) => {
    try {
      const v = Number.parseFloat(storage?.getItem(key) ?? '');
      return v >= 0 && v <= 1 ? v : otherwise;
    } catch { return otherwise; }
  };
  const remember = (key, value) => { try { storage?.setItem(key, String(value)); } catch { /* private mode: not remembered */ } };
  let volume = savedVolume(VOLUME_KEY, 1);
  // (Saved before the two were apart, the one volume is both.)
  let soundVolume = savedVolume(SOUND_VOLUME_KEY, volume);
  let ambienceVolume = savedVolume(AMBIENCE_VOLUME_KEY, soundVolume);
  /** The volume as a gain: its square. */
  const level = () => volume * volume;
  /** Move the score's and the tracks' buses to where they should be now, over about `seconds`. */
  function settle(seconds) {
    if (!ctx) return;
    const t = ctx.currentTime;
    out.gain.cancelScheduledValues(t);
    // (Under ground only the map's music steps back: a fight is not far off.)
    const far = inside && mood.id !== 'battle' ? INSIDE_LEVEL : 1;
    out.gain.setTargetAtTime(on && (!players || broken) ? MASTER * level() * far : 0, t, seconds);
    if (trackOut) {
      trackOut.gain.cancelScheduledValues(t);
      trackOut.gain.setTargetAtTime(on ? TRACK_LEVEL * level() : 0, t, seconds);
    }
    if (mapOut) {
      mapOut.gain.cancelScheduledValues(t);
      mapOut.gain.setTargetAtTime(inside && !listening ? INSIDE_LEVEL : 1, t, seconds);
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
  /** The map's tracks go through this to `trackOut`: what a cave takes off them (`setInside`). */
  let mapOut = null;
  let players = null;
  let current = null;
  // The same stream survives travel and temporary interruptions.
  let exploration = null;
  let storm = false;
  let quietUntil = 0;
  let calmIndex = 0;
  let tense = 0;
  let land = null;
  let home = false;
  let menu = false;
  let onStair = false;
  /** The Drowned Reach: the song of the sea she is in (its name in `tracks.seas`), or null on land. */
  let theme = null;
  /** The last of those to play. Its place is kept when another takes over. */
  let sailed = null;
  /** Nothing on the map: the sea is to be heard. */
  let hushed = false;
  /** Asked for with `playOnce`: `{ p, at }`, silent until `at`; or null. */
  let once = null;
  // Continuing a save on the stair keeps the very same stream running
  // as the title screen closes, including when the save is on the ledge.
  const titleTheme = () => menu || onStair;
  let hound = false;
  /** The battle's track wanted (its name in `tracks.battle`), or null. */
  let battle = null;
  let wayDown = false;
  /** Seconds the music takes to fade while the player falls; 0: not falling. */
  let falling = 0;
  /** Listening from the Menu: `{ p }`, the player (null: stopped, and quiet until the Menu closes); or null. */
  let listening = null;
  /** The last change of phase: `{ at, from, voice, to }`. Until `at`, its bar line, `voice` is what sounds (`dropWaiting`). */
  let waiting = null;
  let uses = 0;
  /** A new world began before there were players (`newWorld`). */
  let firstWanted = false;
  let live = false;
  let broken = false;
  /** A track was not allowed to start: call this from the next tap or key press to try again. */
  let retry = null;

  function build() {
    const AC = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    const bus = output?.();
    if (!context && !bus && !AC) return false;
    ctx = context ?? bus?.context ?? new AC();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 3;
    out = ctx.createGain();
    out.gain.value = 0;
    out.connect(comp).connect(bus ?? ctx.destination);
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
    buildTracks(bus ?? ctx.destination);
    return true;
  }

  /** The recorded tracks' players, where there are tracks and a browser to play them. */
  function buildTracks(dest) {
    if (!tracks || context || typeof globalThis.Audio !== 'function' || !ctx.createMediaElementSource) return;
    try {
      trackOut = ctx.createGain();
      // The title has its own short fade. Start its bus at the saved level to avoid a second, slower fade.
      trackOut.gain.value = titleTheme() && tracks.title?.menu ? TRACK_LEVEL * level() : 0;
      trackOut.connect(dest);
      mapOut = ctx.createGain();
      mapOut.gain.value = inside ? INSIDE_LEVEL : 1;
      mapOut.connect(trackOut);
      // Several places share one recording. Keep its position and its
      // network stream across those changes, even across a Wake band.
      const streams = new Map();
      function one(t) {
        if (!t) return null;
        const url = t.url ?? t;
        if (!streams.has(url)) streams.set(url, player(t));
        return streams.get(url);
      }
      const calm = tracks.calm.map(one);
      players = {
        lands: new Map(Object.entries(tracks.lands ?? {}).map(([id, t]) => [id, one(t)])),
        seas: new Map(Object.entries(tracks.seas ?? {}).map(([id, t]) => [id, one(t)])),
        fallback: one(tracks.fallback), home: one(tracks.home),
        calm, high: tracks.high.map(one), title: one(tracks.title), hound: one(tracks.hound),
        wayDown: tracks.wayDown ? player(tracks.wayDown, trackOut) : null,
        once: {}, // (each made when it is asked for: `playOnce`)
        battle: Object.fromEntries(Object.entries(tracks.battle ?? {}).map(([name, t]) =>
          [name, t.entry != null ? player(t, trackOut) : loopPlayer(name, t)])),
      };
      calmIndex = ((typeof seed === 'function' ? seed() : seed) >>> 0) % calm.length;
      if (firstWanted) calmIndex = Math.max(0, calm.findIndex((p) => p.first));
    } catch {
      players = null;
    }
  }

  const isHidden = () => !!globalThis.document?.hidden;
  const all = () => (players ? [...new Set([
    ...players.calm, ...players.high, ...players.lands.values(), ...players.seas.values(), players.fallback, players.home,
    players.title, players.hound, players.wayDown, ...Object.values(players.battle), ...Object.values(players.once),
  ].filter(Boolean))] : []);

  /** Where a level moving in a straight line (`env`) is at time `t`: kept here, as a param can't be asked about a time to come. */
  const levelAt = (env, t) => (t <= env.t0 ? env.from : t >= env.t1 ? env.to : env.from + ((env.to - env.from) * (t - env.t0)) / (env.t1 - env.t0));
  /** Move `param` to `to` over `seconds` from time `at`, from wherever it will be then. Returns its new `env`. */
  function ramp(param, env, to, seconds, at = ctx.currentTime) {
    const from = levelAt(env, at);
    param.cancelScheduledValues(at);
    // (Cut off part-way, the line it was on is drawn again as far as `at`.)
    if (at > env.t0 && at < env.t1) param.linearRampToValueAtTime(from, at); else param.setValueAtTime(from, at);
    param.linearRampToValueAtTime(to, at + seconds);
    return { from, to, t0: at, t1: at + seconds };
  }

  // ---- The map's tracks, streamed: an element each.
  function player(track, dest = mapOut) {
    const { url, gain: peak = 1, first = false, entry } = typeof track === 'string' ? { url: track } : track;
    const el = new globalThis.Audio();
    el.preload = 'none';
    el.loop = false;
    el.src = url;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    ctx.createMediaElementSource(el).connect(gain).connect(dest);
    // (`place`: where the game had it, while it is listened to from the Menu.)
    const p = { el, gain, env: SILENT, peak, url, first, entry, turn: 0, place: null, missing: false };
    el.addEventListener('playing', () => { if (p === current) sounding(); });
    el.addEventListener('error', () => lose(p));
    el.addEventListener('ended', () => {
      el.currentTime = 0;
      if (p === current) over(p);
      // A song may reach its last note while fading into a danger cue.
      else if (p === exploration && p.place === null) finishExploration(p);
    });
    return p;
  }

  /** A recorded track sounds: the synthesised score bows out under it. */
  function sounding() {
    if (live || broken) return;
    live = true;
    settle(0.9);
    onTrack();
    // Disconnect the convolver reverb once faded so the audio thread stops convolving silence.
    setTimeout(() => {
      if (live && reverb && reverbConnected) {
        try { reverb.disconnect(); reverbConnected = false; } catch { /* ignore */ }
      }
    }, 3500);
  }

  /** `p` can't be played (`later`: not now, but it may be by the next fight or the next time it is asked for): it is passed over. */
  function lose(p, later = false) {
    if (p.missing || broken) return;
    // A second role may point at the same unavailable file.
    for (const x of all()) if (x.url === p.url) {
      x.missing = later ? 'later' : true;
      if (listening?.p === x) listening = { p: null };
      if (x === current) switchTo(null);
    }
    if (players.calm.every((c) => c.missing)) fail(); else syncTracks();
    onTrack();
  }
  /** Those that could not be fetched may be by now. */
  function tryAgain() { for (const p of all()) if (p.missing === 'later') p.missing = false; }

  /** There is no recorded music to be had: the synthesised score takes over for good. */
  function fail() {
    if (broken) return;
    dropWaiting();
    broken = true;
    live = false;
    if (reverb && out && !reverbConnected) {
      try { reverb.connect(out); reverbConnected = true; } catch { /* ignore */ }
    }
    for (const p of all()) if (p.el) p.el.pause(); else { hush(p, 0.1); release(p); }
    current = null;
    listening = null;
    settle(0.8);
  }

  function play(p) {
    const started = p.el.play();
    // Not allowed yet (no tap has reached this element): try again on the next one.
    started?.catch?.((err) => {
      if (err?.name !== 'NotAllowedError' || retry) return;
      retry = () => {
        for (const type of ['pointerup', 'keydown']) globalThis.removeEventListener?.(type, retry, true);
        retry = null;
        syncTracks();
      };
      for (const type of ['pointerup', 'keydown']) globalThis.addEventListener?.(type, retry, true);
    });
  }

  // ---- The battle's tracks, decoded: a buffer each, and a voice (a source and its level) each time it is started.
  function loopPlayer(name, { url, gain: peak = 1, bpm = 0, beatsPerBar = 4, loopStart = 0, loopEnd = 0 }) {
    return { name, url, peak, bar: bpm > 0 ? (60 / bpm) * beatsPerBar : 0, start: loopStart, end: loopEnd, buffer: null, loading: false, voice: null, left: null, timer: null, used: 0, missing: false };
  }

  /** Fetch and decode `p`, then see what should be playing. */
  async function load(p) {
    if (p.buffer || p.loading || p.missing) return;
    p.loading = true;
    let buffer = null;
    let gone = false;
    try {
      const res = await globalThis.fetch(p.url);
      // (Not there, or not audio, is for good; a lost connection is not.)
      gone = !res.ok;
      if (res.ok) {
        const bytes = await res.arrayBuffer();
        gone = true;
        buffer = await ctx.decodeAudioData(bytes);
      }
    } catch { buffer = null; }
    p.loading = false;
    if (broken) return;
    if (!buffer) { lose(p, !gone); return; }
    p.buffer = buffer;
    p.used = ++uses;
    if (!(p.end > 0 && p.end <= buffer.duration)) p.end = buffer.duration;
    if (p.start >= p.end) p.start = 0;
    makeRoom(p);
    hold(p);
    syncTracks();
  }

  /** The player a change waiting for its bar line is still to leave, if there is one. */
  const leaving = () => (waiting && ctx.currentTime < waiting.at ? waiting.from : null);
  /** Let the buffers used longest ago go, down to DECODED, but not `p`'s nor one that sounds. */
  function makeRoom(p) {
    const held = Object.values(players.battle).filter((x) => x.buffer).sort((a, b) => a.used - b.used);
    let spare = held.length - DECODED;
    for (const x of held) if (spare > 0 && x !== p && x !== current && x !== leaving()) { release(x); spare--; }
  }
  function release(p) {
    clearTimeout(p.timer);
    Object.assign(p, { buffer: null, left: null, timer: null });
  }
  /** Keep `p`'s buffer HOLD seconds from now, unless it is playing then. */
  function hold(p) {
    clearTimeout(p.timer);
    p.timer = setTimeout(() => { if (p !== current && p !== leaving()) release(p); }, HOLD * 1000);
    p.timer?.unref?.(); // (Node's tests don't wait for it)
  }

  /** Where in its track `voice` is at time `t`. */
  function placeOf(p, voice, t) {
    const x = voice.offset + Math.max(0, t - voice.at);
    return x < p.end ? x : p.start + ((x - p.start) % (p.end - p.start));
  }
  /** The last bar line at or before `x` in `p`'s track: bars are counted from where its loop starts, both ways. */
  function barBefore(p, x) {
    if (!p.bar) return x;
    // The MP3 loop point is rounded to a 44.1 kHz sample. A bar a fraction of a
    // sample before zero is the downbeat, or we'd skip the entire opening bar.
    const sample = 1 / 44100;
    const line = p.start + Math.floor((x - p.start + sample) / p.bar) * p.bar;
    if (Math.abs(line) < sample) return 0;
    return line < 0 ? line + p.bar : line;
  }
  /** The time `voice` next comes to a bar line (the loop's end is one). */
  function nextBarLine(p, voice) {
    const t = ctx.currentTime + BAR_LEAD;
    if (!p.bar) return t;
    const x = placeOf(p, voice, t);
    return t + Math.max(0, Math.min(barBefore(p, x) + p.bar, p.end) - x);
  }

  /** Start `p` at time `at` from `offset` in its track, coming in over `seconds`. */
  function speak(p, offset, seconds, at = ctx.currentTime) {
    const source = ctx.createBufferSource();
    source.buffer = p.buffer;
    source.loop = true;
    source.loopStart = p.start;
    source.loopEnd = p.end;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    source.connect(gain).connect(trackOut);
    source.onended = () => { source.disconnect(); gain.disconnect(); };
    source.start(at, offset);
    p.voice = { source, gain, at, offset, env: ramp(gain.gain, SILENT, p.peak, seconds, at) };
    p.used = ++uses;
    clearTimeout(p.timer);
  }
  /** Fade `p`'s voice out over `seconds` from time `at`, and let it go. Returns it. */
  function hush(p, seconds, at = ctx.currentTime) {
    const voice = p.voice;
    if (!voice) return null;
    voice.env = ramp(voice.gain.gain, voice.env, 0, seconds, at);
    voice.source.stop(at + seconds + 0.05);
    p.left = placeOf(p, voice, at);
    p.voice = null;
    hold(p);
    return voice;
  }
  /** A change of phase still waiting for its bar line is called off: the voice that was to end there goes on. */
  function dropWaiting() {
    const w = waiting;
    waiting = null;
    if (!w || ctx.currentTime >= w.at) return; // (it has been made: there is nothing to call off)
    const unheard = w.to.voice;
    w.to.voice = null;
    unheard.source.stop();
    hold(w.to);
    clearTimeout(w.from.timer);
    w.from.voice = w.voice;
    w.from.left = null;
    w.voice.env = ramp(w.voice.gain.gain, w.voice.env, w.from.peak, 0.03);
    w.voice.source.stop(ctx.currentTime + 1e7); // (the last stop asked for is the one that counts)
    current = w.from;
  }

  // ---- Which plays, and the change from one to another.
  // A single stream can play through the title, a preview and the first stretch of the map.
  const menuCue = (p) => titleTheme() && !listening && p === players.title ? tracks.title.menu : null;
  function streamGain(p, seconds) {
    const target = menuCue(p)?.gain ?? p.peak;
    if (target !== p.env.to) p.env = ramp(p.gain.gain, p.env, target, seconds);
  }

  /** How long the change from `old` to `p` (either may be null: silence) takes: the new one in, the old one out. */
  function times(old, p) {
    if (listening) return AUDITION;
    if (!p) return { in: 0, out: falling || (quietUntil ? 0 : hushed && !once && !storm ? SEA_FADE : 1) };
    if (p.entry != null) return { in: 1.5, out: 1.5 };
    if (old?.entry != null) return { in: FIGHT.mapIn, out: FIGHT.out };
    // Clear the outgoing low end for the opening hit. When resuming
    // mid-piece, crossfade for the full length of the gentler rise.
    if (!p.el) return p.left === null
      ? { in: FIGHT.top, out: FIGHT.mapOut }
      : { in: FIGHT.again, out: FIGHT.again };
    if (p === players.wayDown || p === once?.p) return WAY_DOWN;
    if (!old) return { in: menuCue(p)?.fade ?? (live ? FROM_SILENCE : TRACK_FADE), out: 0 };
    if (theme && p === sailed) return { in: SEA_FADE, out: SEA_FADE };
    return old.el ? { in: TRACK_FADE, out: TRACK_FADE } : { in: FIGHT.mapIn, out: FIGHT.out };
  }

  /** Change to `p` (null: to silence). A streamed one left is paused once it is silent; `rewind` puts it back to its start. */
  function switchTo(p, rewind = false) {
    dropWaiting();
    if (p === current) return;
    const old = current;
    current = p;
    const phase = p && !p.el ? PHASES.indexOf(p.name) : -1;
    // The warden's tracks always start from their top; another fight's goes on from where the last fight left it.
    if (p && !p.el && (listening || phase >= 0)) p.left = null;
    const { in: rise, out: fall } = times(old, p);
    if (phase >= 0 && old?.voice && PHASES.includes(old.name)) {
      const at = nextBarLine(old, old.voice);
      const voice = hush(old, FIGHT.phaseOut, at);
      speak(p, barBefore(p, 0), FIGHT.phaseIn, at);
      waiting = { at, from: old, voice, to: p };
      // Once it is made there is one buffer too many.
      setTimeout(() => { if (!broken) { makeRoom(p); onTrack(); } }, (at - ctx.currentTime + FIGHT.phaseOut) * 1000 + 100);
    } else {
      if (old?.el) leave(old, fall, rewind); else if (old) hush(old, fall);
      if (p?.el) enter(p, rise); else if (p) speak(p, barBefore(p, p.left ?? 0), rise);
    }
    if (p && !p.el) sounding();
    // The phase after this one is made ready, so that the change to it can come on the bar.
    if (phase >= 0 && players.battle[PHASES[phase + 1]]) load(players.battle[PHASES[phase + 1]]);
    onTrack();
  }
  function enter(p, seconds) {
    p.turn++;
    keepPlace(p);
    const entry = menuCue(p)?.start ?? p.entry;
    if (!listening && entry != null && p.el.currentTime === 0) p.el.currentTime = entry;
    play(p);
    streamGain(p, seconds);
  }
  function leave(p, seconds, rewind) {
    p.env = ramp(p.gain.gain, p.env, 0, seconds);
    const turn = ++p.turn;
    setTimeout(() => {
      if (p.turn !== turn || current === p) return;
      p.el.pause();
      if (p.place !== null) { p.el.currentTime = p.place; p.place = null; } else if (rewind) p.el.currentTime = 0;
    }, seconds * 1000 + 150);
  }
  /** Listened to from the Menu, a streamed track starts from its top; the game's again, it is put back where it was. */
  function keepPlace(p) {
    if (listening) { p.place ??= p.el.currentTime; p.el.currentTime = 0; } else if (p.place !== null) { p.el.currentTime = p.place; p.place = null; }
  }
  /** The one playing, from its top again. */
  function restart(p) {
    if (p.el) {
      keepPlace(p);
      streamGain(p, AUDITION.in);
      if (p.el.paused) play(p);
      return;
    }
    hush(p, AUDITION.out);
    p.left = null;
    speak(p, barBefore(p, 0), AUDITION.in);
  }

  function pace() {
    if (quietUntil && !listening && ctx.currentTime >= quietUntil) {
      quietUntil = 0;
      syncTracks();
    } else if (once && !listening && !current && ctx.currentTime >= once.at) syncTracks();
  }

  function finishExploration(p) {
    if (p === players.calm[calmIndex]) calmIndex = (calmIndex + 1) % players.calm.length;
    exploration = null;
  }

  function over(p) {
    if (broken || !on || isHidden()) return;
    if (listening) { if (listening.p === p) { listening = { p: null }; syncTracks(); onTrack(); } return; }
    if (p === players.wayDown) { wayDown = false; syncTracks(); return; }
    if (p === once?.p) { once = null; rest(); return; }
    if (p !== exploration || titleTheme()) return;
    finishExploration(p);
    rest();
  }
  function rest() {
    quietUntil = ctx.currentTime + REST();
    switchTo(null);
  }

  const there = (p) => (p && !p.missing ? p : null);
  // Commit all map changes together. In particular, reaching Breaking and
  // summoning the Hound on one step should only start one stream.
  function setMap({ band = 0, country = null, hunting = false, sanctuary = false, wakestorm = false, descent = false, theme: song = null, hush: silent = false }) {
    const level = Math.max(0, Math.min(tracks?.high.length ?? 0, Math.floor(Number(band)) || 0));
    if (tense === level && land === country && hound === hunting && home === sanctuary && storm === wakestorm && onStair === descent && theme === song && hushed === silent) return;
    onStair = descent;
    hushed = silent;
    if (theme !== song) {
      // Another sea has its own song, now and not after this one ends.
      theme = song;
      exploration = null;
      quietUntil = 0;
    }
    // The victory cue ends at the threshold. It shouldn't resume on the way back.
    if (onStair) wayDown = false;
    storm = wakestorm;
    tense = level;
    land = country;
    hound = hunting;
    home = sanctuary;
    if (unlocked) syncTracks();
  }
  /** Beyond the ward the land plays until Surging, then the late Wake cues take over. */
  function mapPick() {
    if (theme && there(players.seas.get(theme))) return (sailed = players.seas.get(theme));
    if (home && there(players.home)) return players.home;
    if (tense < 3 && there(players.lands.get(land))) return players.lands.get(land);
    if (tense >= 3 && !there(players.high[tense - 1]) && there(players.fallback)) return players.fallback;
    if (tense && there(players.high[tense - 1])) return players.high[tense - 1];
    // (There is always one: with every calm track missing, there is no recorded music at all. `fail`.)
    for (let i = 0; i < players.calm.length && players.calm[calmIndex].missing; i++) calmIndex = (calmIndex + 1) % players.calm.length;
    return players.calm[calmIndex];
  }
  /** The battle's track: the one asked for, or, of the warden's, the last before it that can be played. */
  function battlePick() {
    for (let i = PHASES.indexOf(battle); i > 0; i--) if (there(players.battle[PHASES[i]])) return players.battle[PHASES[i]];
    return there(players.battle[PHASES.includes(battle) ? PHASES[0] : battle]);
  }
  /** The player that should sound (see the header), or null for silence. */
  function pick() {
    if (listening) return listening.p;
    if (titleTheme() && there(players.title)) return players.title;
    if (falling) return null;
    if (wayDown && there(players.wayDown)) return players.wayDown;
    const fight = battle && battlePick();
    if (fight) return fight;
    if (once && there(once.p)) return ctx.currentTime >= once.at ? once.p : null;
    if (hound && there(players.hound)) return players.hound;
    if (storm || hushed || quietUntil) return null;
    exploration = there(exploration) ?? mapPick();
    return exploration;
  }

  function syncTracks() {
    if (!players || broken || !on || !ctx || isHidden()) return;
    if (!listening && (titleTheme() || falling || wayDown || battle || hound || storm)) quietUntil = 0;
    const song = sailed;
    let want = pick();
    if (want && !want.el && !want.buffer) {
      // Not ready: what plays, plays on until it is (and with nothing playing, the map's meanwhile).
      load(want);
      want = current ?? (listening || storm ? null : (exploration ??= mapPick()));
    }
    if (want?.el) want.el.loop = !listening && want !== players.wayDown && want !== once?.p && (titleTheme() || want !== exploration);
    const done = (current === players.title && current !== exploration && current !== song && !listening)
      || (current === players.hound && !hound) || (current === players.wayDown && !wayDown);
    if (want !== current) switchTo(want, done);
    else if (want?.el) {
      if (!listening) keepPlace(want);
      streamGain(want, TRACK_FADE);
      if (want.el.paused) play(want);
    }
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
    // Never fill a pause between recordings with the fallback score.
    if (players && !broken) { pace(); return; }
    if (nextBar < ctx.currentTime) nextBar = ctx.currentTime + 0.1;
    while (nextBar < ctx.currentTime + SCHEDULE_AHEAD) nextBar += scheduleBar(nextBar);
  }

  /** Set the context going. (Safari refuses while a call or Siri holds the sound: that is no error to show, `rouse` asks again.) */
  const run = () => { ctx.resume?.()?.catch?.(() => {}); };
  function start() {
    if (!ctx && !build()) return;
    run();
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
      // (A decoded one stands still with the context.)
      current?.el?.pause();
      ctx?.suspend?.()?.catch?.(() => {});
    }, 1200);
  }

  const visibility = () => {
    if (!ctx || !on) return;
    if (globalThis.document?.hidden) { current?.el?.pause(); ctx.suspend?.()?.catch?.(() => {}); }
    else { run(); nextBar = Math.max(nextBar, ctx.currentTime + 0.1); syncTracks(); }
  };
  globalThis.document?.addEventListener?.('visibilitychange', visibility);
  // A phone stops the sound by itself for a call, an alarm or Siri ('interrupted'), often with the page still in view,
  // and may only start it again from a touch. The next tap or key does, or the game would stay silent until reloaded.
  const rouse = () => {
    if (!ctx || !on || !unlocked || isHidden() || ctx.state === 'running' || ctx.state === 'closed') return;
    run();
    nextBar = Math.max(nextBar, ctx.currentTime + 0.1);
    syncTracks();
  };
  for (const type of ['pointerup', 'keydown']) globalThis.addEventListener?.(type, rouse, true);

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
      const turned = next.id !== mood.id;
      if (turned) bar = 0;
      mood = { id: next.id, intensity: next.intensity };
      if (turned && inside && on) settle(0.5);
    },
    setMap,
    setTense(band, country = land) { setMap({ band, country, hunting: hound, sanctuary: home, wakestorm: storm, descent: onStair, theme, hush: hushed }); },
    /**
     * The main menu is up (true) or gone: its track plays in place of the others while it is. Only matters where there is a title track.
     * `linger` (as the menu goes, into a new world): the track is not cut off, but plays on to its end as the first calm track
     * (see the header). Only if it is sounding now: with the music off, or the track not yet started, there is nothing to carry on.
     */
    setTitle(next, { linger = false } = {}) {
      if (menu === !!next) return;
      menu = !!next;
      const p = players?.title ?? null;
      if (!menu && linger && p && on && live && !broken && current === p) exploration = p;
      if (unlocked) syncTracks();
    },
    /** Under ground (true: inside a cave) the map's music is heard from far off, at INSIDE_LEVEL of itself; it comes back on the way out. A fight's is not. */
    setInside(next) {
      if (inside === !!next) return;
      inside = !!next;
      if (on) settle(next ? 0.9 : 0.5);
    },
    /** The Hound is hunting the player (true) or not: its track plays in place of the calm and the high ones while it is. Only matters where there is a Hound track. */
    setHound(next) { setMap({ band: tense, country: land, hunting: !!next, sanctuary: home, wakestorm: storm, descent: onStair, theme, hush: hushed }); },
    /**
     * A battle is on: the name of its track in `tracks.battle` (audio/battleTrack.js battleTrackOf), or null for none.
     * Between the warden's phases the change lands on a bar line. Only matters where there is such a track.
     */
    setBattle(next) {
      const name = next ?? null;
      if (battle === name) return;
      if (name && !battle) { wayDown = false; once = null; tryAgain(); }
      battle = name;
      if (unlocked) syncTracks();
    },
    /** A battle may be near: have its track ready (asked as often as you like; it is let go again if none comes). */
    prepare(name) {
      const p = players?.battle[name];
      if (!p || !unlocked || !on || broken || isHidden()) return;
      if (p.el) {
        if (!p.missing && p.el.preload === 'none') p.el.preload = 'metadata';
        return;
      }
      if (p.buffer) hold(p); else load(p);
    },
    /** The Stair-warden has fallen: its last track, once through, then the map's. A new battle ends it. */
    playWayDown() {
      if (!tracks?.wayDown) return;
      wayDown = true;
      if (unlocked) syncTracks();
    },
    /**
     * One of `tracks.once` by name: silence for `wait` seconds, then that piece from its start, once through, then a
     * rest before the map's. A new battle ends it. For the music now, or not at all: nothing is kept for later.
     */
    playOnce(name, wait = 0) {
      if (!players || !tracks.once?.[name] || !unlocked || !on || broken) return false;
      const p = there(players.once[name] ??= player(tracks.once[name], trackOut));
      if (!p) return false;
      if (once?.p === p && current === p) return true;
      p.el.currentTime = 0;
      once = { p, at: ctx.currentTime + wait };
      quietUntil = 0;
      syncTracks();
      return true;
    },
    /** For a tap or key press that this window did not hear itself (one in a frame of the page's own). */
    rouse() { retry?.(); rouse(); },
    /** The player is falling: the music fades out over `seconds`, and stays out until this is called with 0. */
    setFalling(seconds) {
      const next = Math.max(0, Number(seconds) || 0);
      if (!next === !falling) return;
      falling = next;
      if (next) wayDown = false;
      if (unlocked) syncTracks();
    },
    /** A new world begins: the calm track marked `first` is the next of them to play, from its start. */
    newWorld() {
      wayDown = false;
      exploration = null;
      quietUntil = 0;
      firstWanted = true; // (in case there are no players yet)
      const i = players ? players.calm.findIndex((p) => p.first && !p.missing) : -1;
      if (i < 0) return;
      players.calm[i].el.currentTime = 0;
      calmIndex = i;
      if (unlocked) syncTracks();
    },
    /**
     * Listen to one track (its URL) in place of whatever the game would play, from its start; '' to stop, and be quiet;
     * null when done, for the game's own again, where it was. Returns whether it could be done.
     */
    audition(url) {
      if (url === null) {
        if (!listening) return true;
        listening = null;
        settle(0.3);
        syncTracks();
        onTrack();
        return true;
      }
      if (!on || broken || !players) return false;
      const p = url ? all().find((x) => x.url === url) : null;
      if (url && !p) return false;
      tryAgain();
      if (p?.missing) return false;
      const again = !!p && p === current && !leaving();
      listening = { p };
      settle(0.3);
      if (again) {
        if (p.el) p.el.loop = false;
        restart(p);
      } else syncTracks();
      onTrack();
      return true;
    },
    /** What is listened to (`audition`): `{ url, ready }` (`url` '' when stopped; `ready` false until it sounds), or null. */
    get auditioning() { return listening && { url: listening.p?.url ?? '', ready: !listening.p || (listening.p === current && !leaving()) }; },
    /** Was the track at `url` tried, and found missing or unplayable? */
    isMissing(url) { return !!all().find((p) => p.url === url)?.missing; },
    /** The battle's tracks held decoded now, with their size: for checks. */
    get decoded() {
      return Object.values(players?.battle ?? {}).filter((p) => p.buffer)
        .map(({ name, buffer: b }) => ({ name, seconds: b.duration, bytes: b.length * b.numberOfChannels * 4 }));
    },
    /** The recorded track sounding now (its URL), or null (none has started, or they cannot be played): for checks. */
    get track() { return live && current && !broken ? current.url : null; },
    /** How loud the music is, 0 to 1 (the slider's position; the gain is its square). */
    get volume() { return volume; },
    /** Set how loud (remembered). Returns the volume kept. */
    setVolume(next) {
      const v = Math.max(0, Math.min(1, Number(next)));
      if (!Number.isFinite(v)) return volume;
      volume = v;
      remember(VOLUME_KEY, v);
      remember(SOUND_VOLUME_KEY, soundVolume); // (so that the sounds stay as they are)
      if (on) settle(0.05);
      return volume;
    },
    /** How loud the action sounds are, 0 to 1. */
    get soundVolume() { return soundVolume; },
    /** Set how loud the sounds are (remembered). Returns the volume kept. */
    setSoundVolume(next) {
      const v = Math.max(0, Math.min(1, Number(next)));
      if (!Number.isFinite(v)) return soundVolume;
      soundVolume = v;
      remember(SOUND_VOLUME_KEY, v);
      remember(AMBIENCE_VOLUME_KEY, ambienceVolume);
      return soundVolume;
    },
    get ambienceVolume() { return ambienceVolume; },
    setAmbienceVolume(next) {
      const v = Math.max(0, Math.min(1, Number(next)));
      if (!Number.isFinite(v)) return ambienceVolume;
      ambienceVolume = v;
      remember(AMBIENCE_VOLUME_KEY, v);
      return v;
    },
    /** Turn it on or off (remembered). Returns the new state. */
    toggle(want = !on) {
      on = !!want;
      remember(STORAGE_KEY, on ? 'on' : 'off');
      if (!on) listening = null;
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
