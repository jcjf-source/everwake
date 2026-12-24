/**
 * Sound effects: short effects synthesised with the Web Audio API (no audio
 * files). In a battle, one for each kind of thing a card or an enemy does
 * (which sound an event makes is decided in ui/battleFx.js); out on the map,
 * one for each thing a turn can be (a step, a site sighted, a gather, the
 * Wake crossing into a band: ui/worldFx.js). This only plays them.
 *
 * - It connects to the game's output the first time a sound is asked for,
 *   which is always after a tap or a key press (a card was played), so the
 *   browser allows it.
 * - It is silent whenever `isOn()` says so: the same switch as the music.
 * - Every sound is a few oscillators and filtered noise bursts with fast
 *   envelopes, kept quiet and dry so they sit under the score.
 */

import { seaSounds, SEA_SOUNDS } from './seaSounds.js';

/** Every sound this module can play. */
export const SOUND_NAMES = Object.freeze([
  'strike', 'heavy', 'guarded', 'parry', 'shatter', 'status', 'bleed', 'block', 'dodge', 'heal', 'energy', 'draw', 'spent',
  'hurt', 'heavyHurt', 'roar', 'down', 'arrive', 'turn', 'win', 'lose', 'flee',
  // The map (ui/worldFx.js) and sanctuary.
  'stepSoft', 'stepHard', 'stepWet', 'gather', 'sight', 'insight', 'open', 'bearing', 'reward', 'relic', 'gear', 'kept', 'band', 'tier',
  'noticed', 'camp', 'setOut', 'home', 'probe', 'hound', 'dread', 'houndDead', 'pass', 'choose', 'upgrade', 'craft',
  'wildNote', 'peal', 'choir',
  // Under ground (systems/interior.js): a step on a cave's floor, going in, and coming out.
  'stepCave', 'caveIn', 'caveOut',
  // In a ruin: a step on its paving, and going in.
  'stepHall', 'ruinIn',
  // Inside either: a chamber opened (v 1: the heart), the heart first seen, a nook searched, and a light kindled in one.
  'chamber', 'heartSeen', 'nook', 'kindle',
  // Coming home (ui/sanctuaryPanel.js): insight rising into the stone, a stone of the ring lit, a station uncovered, a lord's candle lit.
  'riteBank', 'stoneLit', 'uncover', 'candle',
  // The opening of a new world (ui/prologue.js): each beat, and the goal.
  'prologueBeat', 'prologueGoal',
  // A find opened (ui/lootOpening.js): the seal, and what is inside by its rarity.
  'sealTap', 'sealRattle', 'sealBreak', 'lootNote', 'lootRare', 'lootEpic', 'lootLegend',
  // Elemental and spell combat (ui/battleFx.js).
  'fire', 'arcane', 'lightning', 'sleep', 'burn',
  // The country lords and the seal keepers: their entrances and their falls (ui/battleFx.js).
  'lordRise', 'lordFall', 'keeperRise', 'stoneKeeperRise', 'thornKeeperRise', 'ironKeeperRise', 'keeperFall',
  // The fight at the cliff stair (ui/bossStage.js, ui/battleFx.js): a seal taken up, a cracked one, the warden getting
  // up, its blows, a phase falling in, it turning to what you did, its shield let go, its fall, and the stair opening.
  'sealLit', 'sealCracked', 'wardenRise', 'hammerFall', 'lash', 'wardenReels', 'wardenTurns', 'shieldDown', 'wardenFall', 'stairOpens',
  ...SEA_SOUNDS,
]);

/** Studio-grade sampled MP3 sound effects (`src/audio/sfx/<id>.mp3`), decoded into Web Audio buffers with synth fallback. */
export const SAMPLE_SOUNDS = Object.freeze({
  strike: 'sfx/strike.mp3',
  heavy: 'sfx/heavy.mp3',
  block: 'sfx/block.mp3',
  guarded: 'sfx/guarded.mp3',
  parry: 'sfx/parry.mp3',
  shatter: 'sfx/shatter.mp3',
  status: 'sfx/status.mp3',
  bleed: 'sfx/bleed.mp3',
  dodge: 'sfx/dodge.mp3',
  heal: 'sfx/heal.mp3',
  energy: 'sfx/energy.mp3',
  draw: 'sfx/draw.mp3',
  spent: 'sfx/spent.mp3',
  hurt: 'sfx/hurt.mp3',
  heavyHurt: 'sfx/heavyHurt.mp3',
  roar: 'sfx/roar.mp3',
  down: 'sfx/down.mp3',
  arrive: 'sfx/arrive.mp3',
  turn: 'sfx/turn.mp3',
  win: 'sfx/win.mp3',
  lose: 'sfx/lose.mp3',
  flee: 'sfx/flee.mp3',
  fire: 'sfx/fire.mp3',
  arcane: 'sfx/arcane.mp3',
  lightning: 'sfx/lightning.mp3',
  sleep: 'sfx/sleep.mp3',
  burn: 'sfx/burn.mp3',
  lordRise: 'sfx/lordRise.mp3',
  lordFall: 'sfx/lordFall.mp3',
  keeperRise: 'sfx/keeperRise.mp3',
  stoneKeeperRise: 'sfx/stoneKeeperRise.mp3',
  thornKeeperRise: 'sfx/thornKeeperRise.mp3',
  ironKeeperRise: 'sfx/ironKeeperRise.mp3',
  keeperFall: 'sfx/keeperFall.mp3',
  sealLit: 'sfx/sealLit.mp3',
  sealCracked: 'sfx/sealCracked.mp3',
  wardenRise: 'sfx/wardenRise.mp3',
  hammerFall: 'sfx/hammerFall.mp3',
  lash: 'sfx/lash.mp3',
  wardenReels: 'sfx/wardenReels.mp3',
  wardenTurns: 'sfx/wardenTurns.mp3',
  shieldDown: 'sfx/shieldDown.mp3',
  wardenFall: 'sfx/wardenFall.mp3',
  stairOpens: 'sfx/stairOpens.mp3',
  tier: 'sfx/tier.mp3',
  stepSoft: 'sfx/stepSoft.mp3',
  stepHard: 'sfx/stepHard.mp3',
  stepWet: 'sfx/stepWet.mp3',
  sight: 'sfx/sight.mp3',
  insight: 'sfx/insight.mp3',
  hound: 'sfx/hound.mp3',
  dread: 'sfx/dread.mp3',
  houndDead: 'sfx/houndDead.mp3',
});

/** Per-sample gain trim so sampled MP3s sit naturally beside the procedural synth cues under MASTER. */
const SAMPLE_GAINS = Object.freeze({
  strike: 0.85,
  heavy: 0.98,
  block: 0.78,
  guarded: 0.72,
  parry: 0.78,
  shatter: 0.8,
  status: 0.72,
  bleed: 0.78,
  dodge: 0.74,
  heal: 0.78,
  energy: 0.76,
  draw: 0.62,
  spent: 0.72,
  hurt: 0.86,
  heavyHurt: 0.95,
  roar: 0.88,
  down: 0.86,
  arrive: 0.82,
  turn: 0.58,
  win: 0.88,
  lose: 0.9,
  flee: 0.78,
  fire: 0.72,
  arcane: 0.84,
  lightning: 0.82,
  sleep: 0.65,
  burn: 0.65,
  lordRise: 0.9,
  lordFall: 0.92,
  keeperRise: 0.92,
  stoneKeeperRise: 1.08,
  thornKeeperRise: 0.96,
  ironKeeperRise: 0.9,
  keeperFall: 0.92,
  sealLit: 0.88,
  sealCracked: 0.86,
  wardenRise: 1.0,
  hammerFall: 0.96,
  lash: 0.86,
  wardenReels: 0.92,
  wardenTurns: 0.88,
  shieldDown: 0.9,
  wardenFall: 0.98,
  stairOpens: 0.98,
  tier: 0.92,
  stepSoft: 0.42,
  stepHard: 0.4,
  stepWet: 0.45,
  sight: 0.5,
  insight: 0.78,
  // The howl starts over the fading scent warning, 700 ms into it.
  hound: 0.84,
  dread: 0.8,
  houndDead: 0.9,
});

const PITCH_JITTER_SOUNDS = new Set([
  'strike', 'heavy', 'block', 'guarded', 'parry', 'shatter',
  'status', 'bleed', 'dodge', 'draw', 'hurt', 'heavyHurt', 'down',
  'fire', 'arcane', 'lightning', 'burn',
  'stepSoft', 'stepHard', 'stepWet',
]);
const HEAVY_VARIANT_SOUNDS = new Set(['fire', 'arcane', 'lightning', 'burn']);

const MASTER = 0.4;

/**
 * @param {{ isOn?: () => boolean, context?: AudioContext | null, level?: () => number, output?: () => AudioNode | null }} [opts]
 *   `level`: the gain to play at now, 0 to 1 (the sounds' volume slider's, main.js).
 *   `context`: an audio context to use instead of making one (tests).
 */
export function createSfx({ isOn = () => true, context = null, level = () => 1, output = null } = {}) {
  let ctx = context;
  let out = null;
  /** Where the sound being scheduled goes: `out`, or a quieter way into it (`play`'s level). */
  let into = null;
  let noiseBuf = null;
  const buffers = new Map();
  let loading = null;
  const volume = () => isOn() ? MASTER * Math.max(0, Math.min(1, level())) : 0;

  function preload() {
    if (loading || !ctx || typeof fetch !== 'function' || typeof ctx.decodeAudioData !== 'function') return loading ?? Promise.resolve();
    loading = Promise.all(Object.entries(SAMPLE_SOUNDS).map(async ([name, file]) => {
      try {
        const res = await fetch(new URL(`./${file}`, import.meta.url).href);
        if (!res.ok) return;
        const arr = await res.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arr);
        buffers.set(name, decoded);
      } catch {
        // Offline/test environments fall back seamlessly to procedural synth.
      }
    }));
    return loading;
  }

  function playSample(name, t, variant) {
    const buf = buffers.get(name);
    if (!buf) return false;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    let gain = SAMPLE_GAINS[name] ?? 0.75;
    if (variant && HEAVY_VARIANT_SOUNDS.has(name)) {
      src.playbackRate.value = 0.9;
      gain *= 1.25;
    } else if (PITCH_JITTER_SOUNDS.has(name) && !ctx.startRendering) {
      src.playbackRate.value = 0.97 + Math.random() * 0.06;
    }
    g.gain.value = gain;
    src.connect(g).connect(into);
    src.start(t);
    return true;
  }

  function build() {
    const AC = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    const bus = output?.();
    ctx ??= bus?.context;
    if (!ctx) {
      if (!AC) return false;
      ctx = new AC();
    }
    out = ctx.createGain();
    out.gain.value = volume();
    out.connect(bus ?? ctx.destination);
    noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.6), ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    let s = 0x1f3a5c79;
    for (let i = 0; i < d.length; i++) {
      s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
      d[i] = ((s >>> 0) / 0xffffffff) * 2 - 1;
    }
    preload();
    return true;
  }

  /** A gain that is down before its sound starts. At its usual 1, a start that falls just short of `t` lets one full sample through: a click. */
  function quiet() {
    const g = ctx.createGain();
    g.gain.value = 0.0001;
    return g;
  }

  /** An oscillator sliding from `f0` to `f1` over `dur` seconds, with a fast attack and a decay. */
  function tone(type, f0, f1, t, dur, peak) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = quiet();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(into);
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
    const g = quiet();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(into);
    src.start(t);
    src.stop(t + dur + 0.03);
  }

  /** A held note that swells in over `rise` seconds and dies away over the rest of `dur` (a pad, a bell's bloom). */
  function swell(type, f0, f1, t, dur, peak, rise = 0.25) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = quiet();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + rise);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(into);
    o.start(t);
    o.stop(t + dur + 0.03);
  }

  /** Each sound, scheduled at time `t`. */
  const SOUNDS = {
    ...seaSounds({tone,hiss,swell}),
    // A blade: a bright cut of noise over a short falling tone.
    strike(t) { hiss('highpass', 2400, 900, t, 0.09, 0.5); tone('sawtooth', 340, 150, t, 0.07, 0.16); },
    heavy(t) { hiss('highpass', 1800, 500, t, 0.14, 0.6); tone('sawtooth', 260, 70, t, 0.16, 0.26); tone('sine', 90, 45, t, 0.2, 0.4); },
    // A blow turned: a dull knock with a little ring.
    guarded(t) { tone('triangle', 880, 660, t, 0.07, 0.14); hiss('bandpass', 1200, 900, t, 0.05, 0.25, 4); },
    // A counter or parry: a sharp metallic clash.
    parry(t) { tone('triangle', 1480, 1120, t, 0.14, 0.16); tone('sine', 2220, 1760, t + 0.01, 0.16, 0.1); hiss('bandpass', 3200, 1400, t, 0.09, 0.3, 3); },
    // A ward or guard shattered: bright crystalline break.
    shatter(t) {
      hiss('highpass', 2600, 1100, t, 0.16, 0.34);
      tone('triangle', 1175, 587, t, 0.14, 0.14);
      tone('sine', 1760, 1320, t + 0.03, 0.18, 0.1);
      tone('sine', 2349, 1760, t + 0.06, 0.16, 0.07);
    },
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

    // ---- The map (ui/worldFx.js). Quieter than a fight's: they are heard on every step. `v` is a
    // small whole number that varies a sound (which foot, which band); notes are in D, as the score is.
    // A footfall on grass or under trees: a soft thud, the two feet a little apart in pitch.
    stepSoft(t, v) { const k = v % 2 ? 1.12 : 1; hiss('lowpass', 520 * k, 180, t, 0.07, 0.11); tone('sine', 92 * k, 58, t, 0.06, 0.07); },
    // On rock, hills and old stone: shorter and brighter.
    stepHard(t, v) { const k = v % 2 ? 1.1 : 1; hiss('bandpass', 1500 * k, 700, t, 0.045, 0.1, 2); tone('triangle', 190 * k, 110, t, 0.04, 0.05); },
    // Through shallows: a small splash.
    stepWet(t, v) { const k = v % 2 ? 1.15 : 1; hiss('bandpass', 800 * k, 2000, t, 0.13, 0.1, 1.2); tone('sine', 320 * k, 520, t + 0.02, 0.07, 0.035); },
    // On a cave's floor: the hard step, and the rock giving it back twice, each time duller and fainter.
    stepCave(t, v) {
      const k = v % 2 ? 1.1 : 1;
      hiss('bandpass', 1500 * k, 700, t, 0.045, 0.1, 2); tone('triangle', 190 * k, 110, t, 0.04, 0.05);
      hiss('bandpass', 1100 * k, 520, t + 0.13, 0.06, 0.04, 1.6); tone('triangle', 170 * k, 100, t + 0.13, 0.05, 0.02);
      hiss('bandpass', 800 * k, 400, t + 0.27, 0.08, 0.016, 1.2);
    },
    // Going in, in the dark between the land and the cave: three steps, each with its echo, and one drop of water.
    caveIn(t) {
      [0, 0.34, 0.68].forEach((at, i) => SOUNDS.stepCave(t + at, i));
      hiss('lowpass', 240, 90, t, 1.1, 0.07);
      tone('sine', 1320, 990, t + 1.02, 0.07, 0.07); tone('sine', 1240, 930, t + 1.2, 0.07, 0.025); tone('sine', 1180, 890, t + 1.39, 0.07, 0.009);
    },
    // On a ruin's paving: the hard step, and the walls giving it back once, soon and short (a hall, not a cavern).
    stepHall(t, v) {
      const k = v % 2 ? 1.1 : 1;
      hiss('bandpass', 1700 * k, 800, t, 0.045, 0.1, 2); tone('triangle', 200 * k, 120, t, 0.04, 0.05);
      hiss('bandpass', 1300 * k, 650, t + 0.07, 0.05, 0.03, 1.6);
    },
    // Going into a ruin, in the dark of the crossing: three steps on stone, and the wind in the gaps of the wall.
    ruinIn(t) {
      [0, 0.34, 0.68].forEach((at, i) => SOUNDS.stepHall(t + at, i));
      hiss('bandpass', 380, 620, t, 1.2, 0.06, 0.9);
    },
    // A chamber opened: stone giving way under a low hum, then an open fifth left to ring in the space.
    // The heart (v 1): an octave lower, and a high shimmer over it.
    chamber(t, v) {
      const k = v ? 0.5 : 1;
      hiss('lowpass', 420, 110, t, 0.55, 0.12);
      tone('sine', 110 * k, 82 * k, t, 0.5, 0.16);
      hiss('bandpass', 900, 420, t + 0.04, 0.22, 0.05, 2.4);
      swell('sine', 294 * k, 294 * k, t + 0.16, 1.3, 0.07, 0.06);
      swell('sine', 440 * k, 440 * k, t + 0.24, 1.3, 0.06, 0.06);
      if (v) { swell('sine', 1175, 1175, t + 0.4, 1.3, 0.025, 0.2); swell('triangle', 1760, 1760, t + 0.55, 1.1, 0.012, 0.2); }
    },
    // The heart of a place first seen: a low bell, and a chord that breathes in over it (D, with the minor third:
    // something old down there), a high shimmer last.
    heartSeen(t) {
      tone('sine', 73.4, 72.8, t, 2.2, 0.16); tone('triangle', 147, 146.5, t, 1.2, 0.05);
      hiss('bandpass', 260, 900, t, 1.4, 0.05, 0.8);
      swell('sine', 294, 294, t + 0.12, 2.0, 0.065, 0.4);
      swell('sine', 349, 349, t + 0.3, 1.9, 0.05, 0.4);
      swell('sine', 440, 440, t + 0.48, 1.9, 0.05, 0.4);
      swell('sine', 1175, 1175, t + 0.8, 1.6, 0.018, 0.3); swell('sine', 1760, 1760, t + 1.0, 1.4, 0.01, 0.3);
    },
    // A nook searched. When something goes into the pack, a solid clack and two clear plucked notes.
    nook(t, taken) {
      hiss('highpass', 3600, 5200, t, 0.04, 0.06);
      if (taken) {
        tone('triangle', 330, 165, t, 0.1, 0.09);
        tone('triangle', 587, 587, t + 0.025, 0.34, 0.12);
        tone('sine', 880, 880, t + 0.12, 0.56, 0.11);
      } else {
        tone('sine', 1175, 1175, t + 0.02, 0.35, 0.05);
        tone('sine', 1760, 1760, t + 0.1, 0.45, 0.035);
      }
    },
    // A brazier or a crystal kindled: a breath of flame or cold light rising, and a warm fifth under it.
    kindle(t) {
      hiss('bandpass', 260, 2200, t, 0.55, 0.09, 0.9);
      for (const [at, f] of [[0.08, 3400], [0.17, 4800], [0.29, 3900]]) hiss('highpass', f, f * 1.3, t + at, 0.03, 0.06);
      swell('sine', 220, 220, t + 0.1, 1.1, 0.07, 0.2); swell('sine', 330, 330, t + 0.18, 1.0, 0.05, 0.2); swell('sine', 880, 880, t + 0.3, 0.8, 0.015, 0.15);
    },
    // Coming out: the air opens, and one bright note.
    caveOut(t) { hiss('bandpass', 420, 2600, t, 0.5, 0.06, 0.8); tone('sine', 587, 587, t + 0.18, 0.5, 0.05); tone('sine', 880, 880, t + 0.26, 0.6, 0.035); },
    // Gathering: two rustles and a small pluck.
    gather(t) { hiss('highpass', 2600, 4400, t, 0.08, 0.1); hiss('highpass', 3000, 5200, t + 0.09, 0.07, 0.08); tone('triangle', 392, 440, t + 0.05, 0.12, 0.05); },
    // A site spotted: a small, quiet two-note wooden/glass tick, brief and understated.
    sight(t) { tone('triangle', 587, 587, t, 0.12, 0.055); tone('sine', 880, 880, t + 0.055, 0.18, 0.045); },
    // Insight: a bright bell above a softer octave, resolving the notes of a sighting.
    insight(t) {
      tone('sine', 1175, 1175, t, 0.85, 0.115);
      tone('sine', 2349, 2349, t, 0.38, 0.032);
      tone('sine', 587, 587, t + 0.065, 1.05, 0.085);
    },
    // A site opened: something heavy gives.
    open(t) { tone('sine', 147, 104, t, 0.24, 0.2); hiss('lowpass', 620, 190, t, 0.16, 0.14); tone('triangle', 294, 277, t + 0.05, 0.16, 0.04); },
    bearing(t) { tone('triangle', 440, 441, t, 0.2, 0.06); tone('sine', 660, 660, t + 0.09, 0.54, 0.08); },
    // A reward taken: three quick notes up.
    reward(t) { tone('sine', 587, 587, t, 0.22, 0.09); tone('sine', 880, 880, t + 0.06, 0.24, 0.085); tone('sine', 1175, 1175, t + 0.12, 0.38, 0.08); },
    // A relic: the same, with a shimmer over it.
    relic(t) { SOUNDS.reward(t); tone('sine', 1760, 1865, t + 0.2, 0.5, 0.035); tone('sine', 2349, 2349, t + 0.28, 0.5, 0.02); },
    // Gear: metal set down (a bright clink, and its ring), then two notes up, lower and fuller than a reward's.
    gear(t) {
      hiss('bandpass', 3400, 2400, t, 0.05, 0.12, 3);
      tone('triangle', 1245, 1230, t, 0.3, 0.05);
      tone('sine', 1865, 1850, t + 0.01, 0.22, 0.025);
      tone('sine', 294, 294, t + 0.1, 0.3, 0.1);
      tone('sine', 440, 440, t + 0.2, 0.55, 0.095);
      tone('triangle', 880, 880, t + 0.2, 0.3, 0.02);
    },
    // Insight rising from the fire into the great stone: a climbing run of small bright notes over a breath, and the stone's low answer.
    riteBank(t) {
      hiss('bandpass', 300, 1800, t, 1.3, 0.05, 0.8);
      [294, 370, 440, 587, 740, 880, 1175].forEach((f, i) => tone('sine', f, f, t + 0.25 + i * 0.13, 0.5, 0.045));
      swell('sine', 147, 147, t + 1.15, 1.4, 0.09, 0.25); swell('sine', 294, 294, t + 1.2, 1.3, 0.05, 0.25);
    },
    // A stone of the ring lit: a deep struck bell (D), its fifth and octave blooming over it, and a high shimmer as the mark catches.
    stoneLit(t) {
      tone('sine', 73.4, 73, t, 2.6, 0.2); tone('triangle', 147, 146.6, t, 1.8, 0.07);
      hiss('highpass', 3000, 6000, t, 0.12, 0.05);
      swell('sine', 220, 220, t + 0.1, 2.2, 0.07, 0.35); swell('sine', 294, 294, t + 0.22, 2.2, 0.06, 0.35); swell('sine', 440, 440, t + 0.4, 2.0, 0.045, 0.35);
      tone('sine', 1175, 1175, t + 0.55, 1.2, 0.022); tone('sine', 1760, 1760, t + 0.75, 1.1, 0.014);
    },
    // A station uncovered: cloth drawn off, and two plain notes rising.
    uncover(t) { hiss('bandpass', 1800, 420, t, 0.5, 0.1, 0.7); tone('sine', 330, 330, t + 0.3, 0.6, 0.06); tone('sine', 494, 494, t + 0.42, 0.8, 0.05); },
    // A candle lit for a lord: the scratch of a light catching, and one small bell.
    candle(t) { hiss('highpass', 4200, 2600, t, 0.07, 0.07); hiss('bandpass', 500, 1400, t + 0.06, 0.3, 0.05, 0.9); tone('sine', 988, 988, t + 0.16, 0.9, 0.05); tone('sine', 1480, 1480, t + 0.24, 0.8, 0.025); },
    // A beat of the opening: a low breath of wind and one far, low note (`variant` picks which, so the beats climb).
    prologueBeat(t, variant = 0) {
      const f = [73.4, 82.4, 98, 110][variant % 4];
      hiss('lowpass', 500, 220, t, 1.8, 0.07, 0.6);
      swell('sine', f, f, t + 0.1, 3.0, 0.11, 0.9); swell('sine', f * 2, f * 2, t + 0.3, 2.6, 0.03, 0.9);
    },
    // The goal: the rune catches, and an open chord in D stands over a low bell.
    prologueGoal(t) {
      tone('sine', 73.4, 73, t, 3.2, 0.22); hiss('highpass', 2600, 6400, t, 0.18, 0.06);
      swell('sine', 147, 147, t + 0.05, 3.0, 0.08, 0.4); swell('sine', 220, 220, t + 0.2, 3.0, 0.07, 0.4);
      swell('sine', 294, 294, t + 0.35, 2.8, 0.06, 0.4); swell('sine', 440, 440, t + 0.5, 2.6, 0.045, 0.4); swell('sine', 587, 587, t + 0.7, 2.4, 0.03, 0.4);
      tone('sine', 1175, 1175, t + 0.9, 1.6, 0.02);
    },
    // Something kept for good: a warm major chord, opening upward.
    kept(t) { tone('sine', 294, 294, t, 0.8, 0.09); tone('sine', 370, 370, t + 0.07, 0.8, 0.075); tone('sine', 440, 440, t + 0.14, 0.9, 0.07); tone('sine', 587, 587, t + 0.21, 1.0, 0.055); },
    // The Wake crosses into a band: a toll, lower and longer the further it has gone (v: 1 Stirring … 4 Breaking).
    band(t, v) {
      const f = [98, 87.3, 73.4, 61.7][Math.max(0, Math.min(3, v - 1))];
      // (Small speakers carry little of the fundamental: the two partials above it are what a phone plays.)
      tone('sine', f, f * 0.985, t, 1.3 + 0.15 * v, 0.22);
      tone('triangle', f * 2.01, f * 2, t, 0.8, 0.07);
      tone('sine', f * 3, f * 2.97, t + 0.01, 0.5, 0.04);
      hiss('lowpass', 260, 90, t, 0.6, 0.1 + 0.03 * v);
    },
    // A new tier of the wilds: a slow rising call, root, fifth, octave.
    tier(t) { tone('triangle', 147, 147, t, 1.0, 0.1); tone('sine', 220, 220, t + 0.28, 1.0, 0.1); tone('sine', 294, 294, t + 0.56, 1.3, 0.1); hiss('bandpass', 400, 900, t, 0.9, 0.04, 0.7); },
    // Something has noticed you: a short sour sting.
    noticed(t) { tone('sawtooth', 220, 185, t, 0.2, 0.085); tone('square', 311, 294, t, 0.16, 0.035); hiss('bandpass', 900, 500, t, 0.08, 0.08, 2); },
    // A fire lit: a few crackles over a low warmth.
    camp(t) {
      for (const [at, f] of [[0, 3200], [0.07, 4600], [0.16, 3800], [0.22, 5400], [0.33, 4200]]) hiss('highpass', f, f * 1.3, t + at, 0.03, 0.09);
      tone('sine', 110, 104, t, 0.6, 0.07);
    },
    // Setting out: two notes up, the road ahead.
    setOut(t) { tone('sine', 294, 294, t, 0.4, 0.1); tone('sine', 440, 440, t + 0.16, 0.6, 0.1); hiss('bandpass', 700, 1500, t, 0.35, 0.03, 0.8); },
    // Home: the same two notes coming back down to rest.
    home(t) { tone('sine', 440, 440, t, 0.45, 0.1); tone('sine', 370, 370, t + 0.18, 0.5, 0.085); tone('sine', 294, 294, t + 0.36, 1.1, 0.1); tone('sine', 147, 147, t + 0.36, 1.2, 0.08); },
    // A stone thrown: the throw, then where it lands.
    probe(t) { hiss('bandpass', 600, 2200, t, 0.12, 0.08, 1.4); tone('triangle', 820, 480, t + 0.3, 0.05, 0.09); hiss('bandpass', 1500, 800, t + 0.3, 0.04, 0.1, 3); },
    // The Hound, far off: a terrifying spectral snarl-howl over a sub-bass growl and eerie tritone overtone.
    hound(t) {
      tone('sawtooth', 78, 52, t, 1.4, 0.14);
      hiss('bandpass', 420, 180, t, 1.25, 0.24, 2.2);
      swell('sawtooth', 262, 168, t + 0.04, 1.55, 0.13, 0.18);
      swell('sine', 268, 172, t + 0.05, 1.6, 0.18, 0.18);
      swell('triangle', 370, 238, t + 0.12, 1.3, 0.08, 0.25);
      hiss('bandpass', 1400, 620, t + 0.08, 1.1, 0.1, 4.5);
    },
    // The Hound has your scent: violent double heartbeat, screeching horror-string dissonance, and an abyssal sinking drone.
    dread(t) {
      tone('sine', 110, 38, t, 0.24, 0.38); tone('sine', 102, 34, t + 0.28, 0.28, 0.34);
      hiss('lowpass', 320, 75, t, 2.2, 0.22);
      tone('sawtooth', 58, 43, t, 2.5, 0.16);
      tone('sine', 55, 41, t, 2.6, 0.28);
      tone('triangle', 116, 87, t, 2.3, 0.14);
      swell('sawtooth', 1245, 1180, t + 0.06, 1.9, 0.055, 0.22);
      swell('sawtooth', 1318, 1260, t + 0.09, 1.85, 0.048, 0.25);
      hiss('bandpass', 2400, 1650, t + 0.08, 1.6, 0.08, 6);
    },
    // The Hound is dead: a heavy fading growl-thud resolving into a solemn low bell and open fifth.
    houndDead(t) {
      tone('sawtooth', 168, 74, t, 0.85, 0.1);
      tone('sine', 96, 48, t + 0.12, 0.55, 0.24);
      hiss('lowpass', 420, 110, t, 1.2, 0.14);
      tone('sine', 73.4, 73, t + 0.55, 2.1, 0.2);
      tone('sine', 147, 147, t + 0.58, 1.9, 0.12);
      tone('sine', 220, 220, t + 0.72, 1.7, 0.08);
    },
    // The pass opens: a wide chord, laid from the bottom up.
    pass(t) { [147, 220, 294, 370, 440, 587].forEach((f, i) => tone('sine', f, f, t + i * 0.13, 1.8, 0.085)); hiss('lowpass', 300, 120, t, 1.2, 0.12); },
    // A choice made in a scene: a soft tap.
    choose(t) { tone('triangle', 392, 370, t, 0.06, 0.05); hiss('highpass', 3200, 4200, t, 0.025, 0.05); },
    // Sanctuary upgrade, research or study: warm resonant rising fifth and octave in D.
    upgrade(t) { tone('sine', 294, 294, t, 0.32, 0.1); tone('sine', 440, 440, t + 0.08, 0.38, 0.1); tone('triangle', 587, 587, t + 0.17, 0.52, 0.09); },
    // Sanctuary craft: tactile double tap and soft chime.
    craft(t) { hiss('bandpass', 1600, 900, t, 0.04, 0.14, 2.5); tone('triangle', 260, 170, t, 0.05, 0.12); tone('sine', 587, 587, t + 0.08, 0.26, 0.09); tone('sine', 880, 880, t + 0.14, 0.32, 0.075); },

    // A breath, metal overtones, then a small choir under a song learned.
    wildNote(t, v) {
      const f = [294, 330, 349, 440, 466, 523, 587, 698, 880][v % 9];
      swell('sine', f * 0.986, f, t, 0.85, 0.095, 0.06);
      tone('sine', f * 2, f * 2, t + 0.04, 0.44, 0.026);
    },
    peal(t, v) {
      const f = [196, 294, 440][v % 3];
      tone('sine', f, f, t, 1.5, 0.16);
      tone('sine', 2.012 * f, 2 * f, t, 1.2, 0.06);
      tone('triangle', 4.19 * f, 4.19 * f, t, 0.31, 0.027);
    },
    choir(t) {
      for (const f of [147, 220, 294, 349, 440, 587]) {
        swell('sine', f * 0.98, f, t, 2.2, 0.05, 0.32);
        swell('triangle', f * 1.02, f * 1.003, t + 0.1, 1.8, 0.015, 0.48);
      }
    },

    // Elemental and spell combat (ui/battleFx.js). `v` is 1 for a heavy blow.
    // Fire: ignition whoosh, low flame body, three crisp ember crackles.
    fire(t, v) {
      hiss('bandpass', 220, 1450, t, 0.24, 0.56, 1.0);
      tone('sawtooth', 165, 82, t, 0.19, 0.26);
      tone('sine', 110, 58, t, 0.22, v ? 0.5 : 0.38);
      hiss('highpass', 3200, 4400, t + 0.03, 0.035, 0.24);
      hiss('highpass', 4600, 5800, t + 0.09, 0.03, 0.2);
      hiss('highpass', 3800, 5000, t + 0.16, 0.035, 0.18);
      if (v) tone('sine', 78, 42, t, 0.28, 0.38);
    },
    // Arcane spell: swept air, warden D root, and shimmering fifth/twilight harmonics.
    arcane(t, v) {
      hiss('bandpass', 600, 2800, t, 0.22, 0.28, 2.0);
      tone('sine', 294, 220, t, 0.2, 0.26);
      tone('sine', 587, 578, t, 0.26, 0.26);
      tone('triangle', 880, 910, t + 0.02, 0.24, 0.18);
      tone('sine', 1318, 1175, t + 0.04, 0.28, 0.11);
      if (v) {
        swell('sine', 147, 110, t, 0.36, 0.34, 0.04);
        tone('sine', 1760, 1740, t + 0.05, 0.32, 0.09);
      }
    },
    // Lightning: instant electric crack, staggered arc snap, rolling thunder body.
    lightning(t) {
      hiss('highpass', 4200, 1200, t, 0.07, 0.58);
      tone('sawtooth', 1800, 140, t, 0.075, 0.2);
      hiss('bandpass', 3600, 900, t + 0.055, 0.06, 0.36, 2.4);
      tone('square', 920, 210, t + 0.055, 0.05, 0.09);
      tone('sine', 95, 36, t + 0.03, 0.42, 0.44);
      hiss('lowpass', 480, 95, t + 0.04, 0.42, 0.38);
    },
    // Sleep: soft exhaled hush and descending lullaby bells in D minor.
    sleep(t) {
      hiss('lowpass', 950, 280, t, 0.45, 0.16);
      swell('sine', 659, 587, t, 0.48, 0.22, 0.08);
      swell('sine', 440, 392, t + 0.14, 0.56, 0.19, 0.1);
      swell('sine', 294, 294, t + 0.28, 0.65, 0.15, 0.12);
    },
    // Burn: dry ember sizzle, sharp pops, and warm low sear.
    burn(t) {
      hiss('bandpass', 2200, 900, t, 0.18, 0.42, 1.4);
      hiss('highpass', 4400, 5800, t + 0.02, 0.025, 0.22);
      hiss('highpass', 3600, 5000, t + 0.085, 0.03, 0.18);
      tone('sawtooth', 175, 105, t, 0.16, 0.18);
    },

    // ---- The country lords and the seal keepers.
    // A lord enters: dark ground-tremor breath and primal horn fifth with minor-sixth tension.
    lordRise(t) {
      hiss('lowpass', 280, 110, t, 0.9, 0.18);
      swell('sine', 55, 73.4, t, 0.85, 0.22, 0.35);
      swell('sawtooth', 147, 146, t + 0.12, 0.95, 0.075, 0.16);
      swell('triangle', 147, 146, t + 0.12, 0.95, 0.12, 0.16);
      swell('sine', 220, 218, t + 0.28, 0.9, 0.11, 0.18);
      swell('sine', 233, 220, t + 0.42, 0.75, 0.055, 0.15);
    },
    // A lord falls: heavy collapse and a solemn bell toll settling into an open fifth.
    lordFall(t) {
      tone('sine', 88, 34, t, 0.55, 0.34);
      hiss('lowpass', 620, 110, t, 0.45, 0.24);
      tone('sine', 147, 145.5, t + 0.18, 1.5, 0.16);
      tone('triangle', 294, 293, t + 0.18, 0.95, 0.055);
      swell('sine', 220, 220, t + 0.48, 1.35, 0.085, 0.28);
      swell('sine', 294, 294, t + 0.62, 1.3, 0.07, 0.28);
    },
    // A seal keeper enters: grinding stone, iron mail shifting, struck seal chord.
    keeperRise(t) {
      hiss('lowpass', 380, 150, t, 0.7, 0.2);
      hiss('bandpass', 1800, 950, t + 0.08, 0.12, 0.14, 3.5);
      hiss('bandpass', 1400, 800, t + 0.24, 0.12, 0.12, 3.5);
      tone('sine', 110, 108, t + 0.15, 1.15, 0.22);
      tone('triangle', 220, 219, t + 0.15, 0.85, 0.075);
      swell('sine', 330, 330, t + 0.32, 0.95, 0.07, 0.22);
    },
    // Stone-keeper enters: sustained dark organ chord in D minor with grinding stone slabs.
    stoneKeeperRise(t) {
      for (const [f, pk] of [[73.4, 0.18], [146.8, 0.11], [174.6, 0.08], [220, 0.08]]) swell('sawtooth', f, f * 0.996, t, 4.0, pk * 0.55, 0.04);
      for (const [f, pk] of [[146.8, 0.12], [293.7, 0.08]]) swell('triangle', f, f, t, 4.0, pk, 0.04);
      hiss('lowpass', 320, 120, t, 1.4, 0.22);
    },
    // Thorn-keeper enters: haunting organ chord with gnarled briar crack and creaking roots.
    thornKeeperRise(t) {
      for (const [f, pk] of [[73.4, 0.16], [138.6, 0.07], [174.6, 0.09], [220, 0.075]]) swell('sawtooth', f, f * 0.997, t, 4.0, pk * 0.55, 0.04);
      hiss('bandpass', 1900, 620, t, 0.16, 0.2, 2.2);
      hiss('lowpass', 540, 180, t + 0.12, 1.0, 0.14);
    },
    // Iron-keeper enters: monumental organ & brass chord with hollow plate clank and bell ring.
    ironKeeperRise(t) {
      for (const [f, pk] of [[73.4, 0.18], [110, 0.12], [146.8, 0.11], [220, 0.09]]) swell('sawtooth', f, f * 0.998, t, 4.0, pk * 0.58, 0.04);
      hiss('bandpass', 2200, 1050, t, 0.14, 0.18, 3.8);
      tone('triangle', 440, 438, t + 0.04, 2.4, 0.06);
    },
    // A seal keeper falls: stone and iron collapse, crystalline seal fracture, resonant release.
    keeperFall(t) {
      tone('sine', 76, 32, t, 0.5, 0.34);
      hiss('lowpass', 720, 130, t, 0.38, 0.28);
      hiss('bandpass', 2200, 1000, t + 0.08, 0.14, 0.18, 3);
      hiss('highpass', 2800, 1100, t + 0.24, 0.16, 0.22);
      tone('triangle', 587, 440, t + 0.24, 0.42, 0.11);
      tone('sine', 880, 880, t + 0.32, 0.9, 0.085);
      swell('sine', 147, 147, t + 0.3, 1.2, 0.12, 0.2);
    },

    // ---- The fight at the cliff stair. Low, and left to ring: stone, mail and cold air.
    // A seal taken up (v: which of the three): a struck stone with a note under it.
    sealLit(t, v) { const f = [196, 233, 294][v % 3]; hiss('bandpass', 1500, 700, t, 0.07, 0.14, 3); tone('sine', f, f * 0.995, t + 0.02, 0.9, 0.1); tone('triangle', f * 2.01, f * 2, t + 0.04, 0.5, 0.03); },
    // A cracked one: a dry split, and the note sour and short.
    sealCracked(t, v) { const f = [185, 220, 277][v % 3]; hiss('highpass', 2600, 900, t, 0.06, 0.2); hiss('bandpass', 700, 300, t + 0.05, 0.14, 0.16, 2); tone('triangle', f, f * 0.92, t + 0.02, 0.32, 0.07); },
    // It gets up: mail shifting, and weight coming onto stone.
    wardenRise(t) { for (let i = 0; i < 4; i++) hiss('bandpass', 2300 - i * 260, 1200, t + i * 0.17, 0.11, 0.07, 4); swell('sine', 49, 65, t, 1.2, 0.2, 0.7); tone('sine', 70, 40, t + 1.0, 0.4, 0.26); },
    // The hammer comes down.
    hammerFall(t) { tone('sine', 84, 30, t, 0.55, 0.46); tone('triangle', 130, 52, t, 0.2, 0.18); hiss('lowpass', 900, 120, t, 0.34, 0.4); hiss('bandpass', 2600, 1300, t + 0.02, 0.06, 0.16, 3); },
    // Thorn across the arm: quick and thin.
    lash(t) { hiss('highpass', 1500, 4200, t, 0.1, 0.26); hiss('bandpass', 3200, 1500, t + 0.07, 0.06, 0.2, 3); },
    // A phase falls in: a great bell gone wrong, and the mail shaken.
    wardenReels(t) { tone('sine', 73.4, 69, t, 1.5, 0.3); tone('triangle', 155, 139, t, 0.8, 0.1); tone('sine', 220, 208, t + 0.02, 0.6, 0.05); hiss('bandpass', 2400, 900, t + 0.05, 0.34, 0.16, 2); hiss('lowpass', 300, 90, t, 0.5, 0.2); },
    // It turns to what you did: mail, barely.
    wardenTurns(t) { hiss('bandpass', 1900, 1300, t, 0.09, 0.05, 4); hiss('bandpass', 1300, 1000, t + 0.07, 0.07, 0.035, 4); },
    // Its shield let go: iron on a step, and again, less.
    shieldDown(t) { for (const [at, k] of [[0, 1], [0.21, 0.5], [0.33, 0.25]]) { tone('triangle', 410, 330, t + at, 0.2, 0.13 * k); tone('sine', 121, 80, t + at, 0.18, 0.24 * k); hiss('bandpass', 1900, 1100, t + at, 0.07, 0.22 * k, 3); } },
    // It goes down on one knee.
    wardenFall(t) { tone('sine', 66, 31, t, 0.9, 0.4); hiss('lowpass', 500, 90, t, 0.5, 0.3); for (let i = 0; i < 5; i++) hiss('bandpass', 2500 - i * 300, 1100, t + 0.06 + i * 0.1, 0.09, 0.1 - i * 0.015, 4); },
    // The edge goes out of the air, and the stair is open: a fifth, opening upward, over a long breath.
    stairOpens(t) { swell('sine', 73.4, 73.4, t, 2.4, 0.16, 0.9); swell('sine', 110, 110, t + 0.3, 2.2, 0.1, 0.8); swell('sine', 220, 220, t + 0.7, 1.9, 0.05, 0.7); swell('triangle', 440, 440, t + 1.1, 1.5, 0.014, 0.6); },

    // ---- A find opened (ui/lootOpening.js). The seal is wood and wax; what is inside is told in D,
    // lower and slower than a reward taken, and longer the rarer it is.
    // A knock on a seal that holds: dull wood, and a small crack in the wax.
    sealTap(t) { tone('triangle', 240, 150, t, 0.07, 0.14); hiss('bandpass', 2600, 1500, t, 0.04, 0.12, 3); },
    // A lid shaking against its lock: six quick knocks.
    sealRattle(t) { for (let i = 0; i < 6; i++) { hiss('bandpass', 900, 600, t + i * 0.065, 0.03, 0.24, 2); tone('triangle', 180 + (i % 2) * 24, 140, t + i * 0.065, 0.03, 0.11); } },
    // The seal gives: the wax snaps, and the lid knocks back.
    sealBreak(t) { hiss('highpass', 3000, 1500, t, 0.05, 0.16); tone('sine', 150, 95, t + 0.03, 0.18, 0.2); hiss('lowpass', 600, 200, t + 0.03, 0.12, 0.14); },
    // Better than plain: one clear note.
    lootNote(t) { tone('sine', 587, 587, t, 0.4, 0.09); tone('triangle', 1175, 1175, t, 0.2, 0.015); },
    // Rare: three notes rising, root, fifth, octave, left to ring.
    lootRare(t) { tone('sine', 294, 294, t, 0.5, 0.09); tone('sine', 440, 440, t + 0.11, 0.5, 0.09); tone('sine', 587, 587, t + 0.22, 0.8, 0.095); tone('triangle', 1175, 1175, t + 0.22, 0.4, 0.02); },
    // Epic: a low bell, and a chord opening over it.
    lootEpic(t) {
      tone('sine', 73.4, 72.5, t, 1.5, 0.16); tone('triangle', 147.5, 147, t, 0.9, 0.06); tone('sine', 220, 218, t + 0.01, 0.6, 0.035);
      [294, 370, 440, 587, 740].forEach((f, i) => tone('sine', f, f, t + 0.12 + i * 0.07, 1.1, 0.07));
    },
    // Legendary: a bell tolled, then a horn's fifth under a high shimmer.
    lootLegend(t) {
      tone('sine', 147, 145, t, 1.9, 0.2); tone('triangle', 295.5, 294, t, 1.1, 0.07); tone('sine', 441, 437, t + 0.01, 0.7, 0.04);
      hiss('lowpass', 300, 110, t, 0.8, 0.1);
      tone('sawtooth', 147, 147, t + 0.55, 1.3, 0.035); tone('sine', 220, 220, t + 0.6, 1.3, 0.09); tone('sine', 294, 294, t + 0.7, 1.4, 0.09);
      tone('sine', 1175, 1175, t + 1.0, 1.0, 0.03); tone('sine', 1760, 1760, t + 1.12, 1.0, 0.02);
    },
  };

  return {
    /** The names it can play. */
    names: SOUND_NAMES,
    /** Preload and decode sampled MP3 SFX (returns a promise settling when all attempts finish). */
    ready() {
      if (!out && !build()) return Promise.resolve();
      return preload();
    },
    refresh() {
      if (out) out.gain.setTargetAtTime(volume(), ctx.currentTime, 0.025);
    },
    /**
     * Play sound `name`, `delayMs` from now. Does nothing (and returns
     * false) while sound is off, for an unknown name, or without Web Audio.
     * `variant`: a small whole number for the sounds that vary (which foot, which band, heavy hit).
     * `strength`: 0 to 1, how much of its usual loudness this one has.
     */
    play(name, delayMs = 0, variant = 0, strength = 1) {
      if (!isOn() || globalThis.document?.hidden || !Object.hasOwn(SOUNDS, name)) return false;
      if (!out && !build()) return false;
      // Offline checks schedule the sounds before startRendering() can run them.
      if (ctx.state !== 'running' && !ctx.startRendering) ctx.resume?.()?.catch?.(() => {}); // ('interrupted' too: a call, in Safari)
      out.gain.value = volume();
      const at = ctx.currentTime + Math.max(0, delayMs) / 1000 + 0.005;
      into = out;
      if (strength < 1) {
        into = ctx.createGain();
        into.gain.value = Math.max(0, strength);
        into.connect(out);
      }
      if (!playSample(name, at, variant)) SOUNDS[name](at, variant);
      return true;
    },
    /** Play a list of `{ at, name, variant? }` (ui/battleFx.js soundsOf, ui/worldFx.js worldSounds), `at` in ms from now. */
    playAll(list) {
      for (const s of list) this.play(s.name, s.at, s.variant ?? 0);
    },
  };
}
