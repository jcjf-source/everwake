/**
 * The fight at the cliff stair: what the Stair-warden's phases look like and how its moments run.
 * Pure: numbers only. render/glWarden.js draws the place from it, render/battleArt.js the figures,
 * ui/bossStage.js the titles and the bar.
 *
 * The place has axes of its own, squared to the screen (the battle's camera is turned an eighth of the
 * way round): `X` to the right, `Z` towards the viewer, `Y` up, in hex sizes, about the fight's own hex.
 * The wanderer stands on the lower floor; three worn steps go up, away from the viewer, to the landing
 * where the warden stands, before the two posts of the stair's gate.
 *
 * Everything is read from the fight (`wardenNow`), so a saved fight opened again is in the right phase at once.
 * What it asks of the rules: `phases[].below` (and `staged`, the phases' names, if it is there); the step shown
 * (`intent`: `name`, `aspect`, `cracked`, `answer`); the enemy's `block` and its list of `cracked` seals. Any of them may be missing.
 */
import { phaseOf } from '../data/enemies.js';

export const WARDEN = 'stairWarden';
/** The seals' marks, in the order the warden takes them up. */
export const SEALS = Object.freeze(['stone', 'thorn', 'iron']);
/** The phases' names, where the rules don't give them (data/enemies.js `staged`). */
export const PHASE_NAMES = Object.freeze(['The ward', 'The three seals', 'The last watch']);

/** Where each phase ends, as shares of its health, as the data has them. */
export const thresholdsOf = (def) => (def?.phases ?? []).map((ph) => ph.below);

// ---------------------------------------------------------------- the place

const S = Math.SQRT1_2;
/** A point of the place (X right, Z near) in the world's x and z, and back. */
export const toWorld = (X, Z) => ({ x: (X - Z) * S, z: (X + Z) * S });
export const toStage = (x, z) => ({ X: (x + z) * S, Z: (z - x) * S });

/** The steps: where each rises (Z, going away from the viewer) and by how much. */
export const STEPS = Object.freeze({ at: Object.freeze([-0.62, -0.98, -1.34]), rise: 0.135 });
/** How high the ground stands at a place's `Z`, over the lower floor. */
export const riseAt = (Z) => STEPS.at.reduce((y, at) => y + (Z < at ? STEPS.rise : 0), 0);
/** Where the warden stands, and the gate behind it: the posts' middles. */
export const WARDEN_AT = Object.freeze({ X: 2.22, Z: -2.12 });
export const GATE = Object.freeze({ X: 2.22, Z: -3.5, half: 1.5 });

// ---------------------------------------------------------------- the looks

/**
 * The light and air of each phase, and of the stair once it is open. Colours are sRGB, 0…255.
 *  - `high`, `low`: the sky's, at its head and where it meets the mist; `mist`; `slit`: a light along the far edge, by `slitK`;
 *  - `sun` (a cold light over the viewer's left shoulder) and `back` (from behind the gate: it edges what stands before it), each with its power;
 *  - `sky`, `ground`, `hemi`: the light from all round;
 *  - `split`: how far the mail has come apart with the light showing; `ward`: how strong the sheet between the posts is;
 *  - `flecks`: what drifts in the air: how much, which way (−1 down, as snow; 1 up, as embers) and its colour;
 *  - `stones`: how far the rune stones have come out about its head; `gate`: light up out of the stair below.
 */
const look = (o) => Object.freeze(Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Array.isArray(v) ? Object.freeze(v) : v])));
export const LOOKS = Object.freeze([
  look({ high: [44, 55, 66], low: [96, 112, 124], mist: [104, 120, 132], slit: [150, 168, 180], slitK: 0.35, sun: [206, 220, 232], sunK: 1.35, back: [150, 176, 198], backK: 0.7, sky: [140, 160, 178], ground: [44, 48, 54], hemi: 0.62, split: 0, ward: 1, flecks: 0.6, drift: -1, fleck: [214, 226, 234], stones: 0.35, gate: 0 }),
  look({ high: [30, 37, 46], low: [66, 77, 88], mist: [70, 82, 93], slit: [128, 146, 158], slitK: 0.5, sun: [186, 202, 218], sunK: 1.15, back: [134, 164, 190], backK: 1.0, sky: [112, 130, 148], ground: [36, 39, 44], hemi: 0.54, split: 0.16, ward: 0.6, flecks: 0.35, drift: -0.5, fleck: [190, 202, 210], stones: 1, gate: 0 }),
  look({ high: [13, 14, 18], low: [40, 37, 41], mist: [38, 37, 42], slit: [217, 104, 62], slitK: 0.9, sun: [146, 162, 184], sunK: 0.72, back: [226, 122, 78], backK: 0.95, sky: [74, 82, 98], ground: [38, 28, 26], hemi: 0.46, split: 1, ward: 0, flecks: 0.8, drift: 1, fleck: [238, 140, 92], stones: 0, gate: 0 }),
]);
/** The stair, open. */
export const OPEN_LOOK = look({ high: [32, 40, 49], low: [88, 102, 113], mist: [112, 128, 140], slit: [176, 194, 204], slitK: 0.6, sun: [180, 196, 210], sunK: 0.95, back: [176, 204, 222], backK: 1.25, sky: [112, 130, 146], ground: [40, 44, 50], hemi: 0.56, split: 0, ward: 0, flecks: 0.22, drift: -0.35, fleck: [206, 218, 226], stones: 0, gate: 1 });

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (a, b, v) => { const k = clamp01((v - a) / (b - a)); return k * k * (3 - 2 * k); };
/** A look part of the way (`k`) from `a` to `b`. */
export function mixLook(a, b, k) {
  const out = {};
  for (const key of Object.keys(a)) out[key] = Array.isArray(a[key]) ? a[key].map((v, i) => v + (b[key][i] - v) * k) : a[key] + (b[key] - a[key]) * k;
  return out;
}

// ---------------------------------------------------------------- what it is doing

/** The warden among `enemies` (`battle.enemies()`), or null. */
export const wardenIn = (enemies) => enemies?.find((e) => e.type === WARDEN) ?? null;

/**
 * The warden as the fight has it: `{ phase, names, thresholds, aspect, worn, cracked, ward, reeling, step, answer }`.
 * `worn`: the mark it wears now is a cracked one. `ward`: how much of its ward stands (0…1). `step`: the name of what it shows.
 */
export function wardenNow(e, def) {
  const it = e.intent ?? null;
  const aspect = SEALS.includes(it?.aspect) ? it.aspect : null;
  const cracked = SEALS.filter((id) => e.cracked?.includes(id) || (aspect === id && it.cracked));
  return {
    phase: Math.min(2, phaseOf(def, e.health, e.maxHealth)),
    names: def.staged ?? PHASE_NAMES.slice(0, (def.phases?.length ?? 0) + 1),
    thresholds: thresholdsOf(def),
    aspect,
    cracked,
    worn: aspect !== null && cracked.includes(aspect),
    ward: clamp01((e.block ?? 0) / 18),
    reeling: it?.name === 'reeling',
    step: it?.name ?? it?.kind ?? null,
    answer: it?.answer ?? null,
  };
}

/** Each seal as it should be drawn: `{ id, lit, cracked }`, `lit` 0…1. */
export function sealsOf(now) {
  return SEALS.map((id) => {
    const cracked = now.cracked.includes(id);
    // At rest they smoulder. Worn, one is lit and the others go dim; a cracked one never burns as bright.
    const lit = now.phase === 2 ? 0 : now.aspect === id ? (cracked ? 0.6 : 1) : now.aspect ? 0.1 : cracked ? 0.12 : 0.32;
    return { id, lit, cracked };
  });
}

/**
 * Where on its track (figureModels.js `STANCES.stairWarden`) the warden stands for the step it shows; null: the
 * stance its battle pose has anyway. Watching, it answers in its bearing: the hammer up at a blow, levelled at a guard, let hang for breath.
 */
const STEP_STANCE = Object.freeze({ lash: 0.8, breakGuard: 0.39, drawBreath: 0, reeling: 0, longBlow: 1 });
export const stanceOf = (now) => STEP_STANCE[now.step] ?? null;

/** The poses held over whatever else it does (glFigures.js `hold`), for the phase alone: `{ pose: share }`. */
export function holdOf(now, phase = now.phase) {
  if (now.reeling) return { stagger: 0.6 };
  return phase === 2 ? { bared: 1 } : null;
}

// ---------------------------------------------------------------- its moments

/** How long each runs, ms. */
export const MOMENTS = Object.freeze({ intro: 3400, change: 2300, end: 5600 });

/** 0…1…0: up over `a`…`b`, down over `c`…`d`. */
const hump = (a, b, c, d, v) => smooth(a, b, v) * (1 - smooth(c, d, v));

/**
 * The opening, `t` ms in: it has been kneeling at its hammer; it gets up. `seals`: how many of the post's three
 * have kindled; `up`: how far it has risen.
 */
export function introAt(t) {
  const down = 1 - smooth(1100, 2300, t);
  const half = 4 * down * (1 - down);
  return { seals: SEALS.map((_, i) => smooth(250 + i * 330, 650 + i * 330, t)), up: 1 - down, hold: down > 0.001 ? { kneel: down * (1 - half * 0.6), kneel1: half * 0.7 } : null };
}

/**
 * A phase falling in on the last, `t` ms after the blow that did it: the warden reels and comes upright; the
 * light turns under it. `turned`: how far the new phase's look has come; `flare`: the burst of light as the seals answer.
 */
export function changeAt(t) {
  const reel = hump(40, 260, 1250, 2050, t);
  return { turned: smooth(180, 1500, t), flare: hump(120, 320, 420, 1300, t), reel, hold: reel > 0.001 ? { stagger: reel } : null };
}

/**
 * Its end, `t` ms after the last blow: it reels, goes down on one knee, and its light goes out; the seals on the
 * post go out one after another; a quiet; then the gate stands open and a cold light comes up the stair.
 */
export function endAt(t) {
  const reel = hump(0, 220, 520, 1050, t);
  const k1 = hump(560, 1050, 1150, 1750, t);
  const k = smooth(1150, 1850, t);
  return {
    hold: { stagger: reel, kneel1: k1, kneel: k },
    // The light in it flares once, and goes.
    split: hump(0, 160, 380, 1000, t) * 0.5 + 1 - smooth(1500, 2700, t),
    seals: SEALS.map((_, i) => 1 - smooth(1900 + i * 330, 2300 + i * 330, t)),
    still: smooth(1300, 3000, t), // how far the air has gone quiet
    open: smooth(3300, 5000, t), // how far the gate has opened
  };
}

/**
 * What the scene shows of the warden: `now` (wardenNow), dressed by the moment under way (`moment`:
 * `{ kind: 'intro' | 'change' | 'end', t, from? }`, `t` in ms; `from`: the phase before), as
 * `{ phase, look, seals, aspect, worn, ward, hold, stance, flare, shed, ended, bare, near, step }` for glWarden.js and battleArt.js.
 * `look` null: ease to the phase's own; else exactly that. `shed`: it has let its shield go. `bare`: no marks over
 * the figures; `near`: how far the camera has come in (0…1), while nothing is held under the picture.
 */
export function stageOf(now, moment = null) {
  const out = { phase: now.phase, look: null, seals: sealsOf(now), aspect: now.aspect, worn: now.worn, ward: now.ward, hold: holdOf(now), stance: stanceOf(now), flare: 0, shed: now.phase === 2, ended: false, bare: false, near: 0, step: now.step };
  if (!moment) return out;
  if (moment.kind === 'intro') {
    const m = introAt(moment.t);
    out.seals = out.seals.map((s, i) => ({ ...s, lit: s.lit * m.seals[i] }));
    out.ward *= m.up;
    out.bare = true;
    out.near = 1 - smooth(2100, MOMENTS.intro, moment.t);
    if (m.hold) { out.hold = m.hold; out.stance = 0; }
  } else if (moment.kind === 'change') {
    const m = changeAt(moment.t);
    out.look = mixLook(LOOKS[moment.from ?? Math.max(0, now.phase - 1)], LOOKS[now.phase], m.turned);
    out.flare = m.flare;
    out.bare = moment.t < 1500;
    out.shed = now.phase === 2 && m.turned > 0.3;
    out.ward *= 1 - m.reel;
    // (The new phase's bearing comes in as the reeling leaves.)
    const rest = holdOf(now);
    if (m.hold) { out.hold = rest?.stagger ? { stagger: Math.max(rest.stagger * m.turned, m.reel) } : rest ? { ...Object.fromEntries(Object.entries(rest).map(([p, w]) => [p, w * (1 - m.reel) * m.turned])), ...m.hold } : m.hold; out.stance = 0; }
  } else if (moment.kind === 'end') {
    const m = endAt(moment.t);
    const closing = { ...LOOKS[2], split: m.split };
    out.phase = 2;
    out.look = { ...mixLook(mixLook(closing, { ...OPEN_LOOK, slitK: 0.2, backK: 0.4, gate: 0 }, m.still * 0.75), OPEN_LOOK, m.open), split: m.split };
    out.seals = SEALS.map((id, i) => ({ id, lit: 0.5 * m.seals[i], cracked: now.cracked.includes(id) }));
    Object.assign(out, { aspect: null, ward: 0, hold: m.hold, stance: 0, shed: true, ended: true, bare: true, near: smooth(500, 3000, moment.t) });
  }
  return out;
}

/**
 * Sets the warden's figure (figurePlace.js battleFigures) as the stage has it: the poses it holds, its stance, and
 * the light it gives once its mail is split. It kneels and stays: it does not sink as other foes do.
 */
export function dressWarden(figures, stage, lunges = []) {
  const f = figures.find((x) => x.key === WARDEN);
  if (!f) return figures;
  const blow = lunges?.find((l) => l.who !== 'player');
  if (blow) f.pace = blow.pace ?? 1; else if (stage.stance !== null) f.stance = stage.stance;
  if (stage.fresh) f.snap = true;
  f.hold = stage.hold;
  const split = stage.look ? stage.look.split : LOOKS[stage.phase].split;
  if (split > 0.2) f.light = { color: 0xff8a4c, power: 2.4 * Math.min(1.4, split), reach: 2.1, y: 1.5, pulse: 'breathe', byDay: 1 };
  // (The stair open: the light that comes up it, from behind the one that kneels there.)
  else if (stage.ended && stage.look.gate > 0.01) f.light = { color: 0xc4e2f4, power: 5 * stage.look.gate, reach: 3.4, y: 1.1, z: -1.1, pulse: 'steady', byDay: 1 };
  return figures;
}
