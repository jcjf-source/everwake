/**
 * The battle scene's picture: you on the left and the enemies in a line on
 * the right, on a strip of the ground the fight is on, drawn with the same
 * hex and terrain renderer as the world map (gridRenderer.js drawGrid).
 * Where anyone stands means nothing in the rules (systems/battle.js): the
 * line is only a picture, and a way to point at an enemy.
 *
 * Over the line:
 *  - each enemy's intent, as an emblem over its head whose shape says what
 *    kind of turn it asks of you before its number is read: a red blade
 *    pointing at you for an attack (larger the more of your health it
 *    would take, and beating when the blow is a heavy one), a steel shield
 *    for a counter or a guard, a green burst for an enemy off balance, an
 *    amber ring that fills as a wait runs out. In 3D the enemies carry
 *    themselves to match (figurePlace.js BATTLE_POSES);
 *  - over your own head, what all of that comes to this turn past the
 *    block you hold (`threat`), and, while what is shown would be answered
 *    by a countering enemy, what that would cost you (`recoil`);
 *  - a gold rim on the enemies the current choice offers, and under each
 *    what the card in hand would do to it (`previews`: "−4"), brighter on
 *    the one pointed at (`aim`);
 *  - what just happened (`fx`, ui/battleFx.js visualsAt): numbers that
 *    rise and fade, and a figure lit for a moment when it is struck.
 *
 * With the WebGL terrain (`frame.gl`, glTerrain.js) the ground is drawn in
 * 3D under the tilted camera, as on the main map, and the figures stand on
 * it: the view is then a TiltView (`lineupTiltView`), which the rest of the
 * scene takes like the flat one. Reads state only.
 */
import { hexCorners, hexEquals, hexKey, hexToPixel } from '../world/hex.js';
import { fitView, hexToScreen } from './gridView.js';
import { drawGrid } from './gridRenderer.js';
import { BASE_HEX_SIZE } from './camera.js';
import { eyeOf } from './caveRock.js';
import { createTiltView, hexPolygon, project, terrainHeight, tiltVisibleHexes } from './tiltView.js';
import { battleBackdropFigures, battleFigures, BATTLE_SCALE, ENEMY_MODEL_TOP } from './figurePlace.js';
import { encounterArt } from './enemyArt.js';
import { LOOKS, riseAt, dressWarden, toStage } from './wardenStage.js';
import { chamberTiles, chamberFloor, chamberBackdrop, dressGiants, shadeChamber } from './giantBattle.js';

/** Largest hex size (CSS px): the line never grows beyond this on big screens. */
export const LINEUP_MAX_HEX = 80;

/** Enemy intents (systems/battle.js) as the enemy art's rings. */
const RING = Object.freeze({ attack: 'attack', wait: 'approach', counter: 'defend', guard: 'defend', ward: 'defend', roar: 'approach' });

/**
 * How much of a hex is kept clear beyond each end of the line when it is fitted across a narrow screen:
 * room for the outermost figures and their plates. (The tiles carry a whole spare hex of ground at each
 * end; on a phone held upright that width is better spent on larger figures.)
 */
export const LINEUP_END_ROOM = 0.75;

/** Dramatic 3D battle camera framing (angled low heroic perspective). */
export const BATTLE_CAMERA = Object.freeze({
  angle: (-45 * Math.PI) / 180,
  squash: 0.34,
  perspective: 1.8,
  zoomMul: 1.5,
  shiftY: 40,
});

/**
 * Enemy slots in the battle wedge formation (three abreast, then rear support). Spaced as the turned
 * camera sees them (BATTLE_CAMERA.angle): no one stands straight behind another, so a lord does not hide its company.
 */
const WEDGE_SLOTS = Object.freeze([
  Object.freeze({ q: 1.75, r: 0.05 }),
  Object.freeze({ q: 2.38, r: 0.5 }),
  Object.freeze({ q: 3.17, r: 0.77 }),
  // (The rear stands in the gaps of the front as that camera sees them, so a mark over a head is not over another's.)
  Object.freeze({ q: 3.48, r: -0.76 }),
  Object.freeze({ q: 4.1, r: -0.35 }),
  Object.freeze({ q: 2.78, r: -1.1 }),
]);

/** Where the player stands in the picture. */
export const LINEUP_PLAYER = Object.freeze({ q: 0, r: 0.15 });

/** Where the enemy in slot `i` stands in the picture (a staggered wedge facing the player). */
export const lineupHex = (i) => WEDGE_SLOTS[i] ?? { q: 3.9 + (i - WEDGE_SLOTS.length + 1) * 0.7, r: (i % 2 ? -0.6 : 0.6) };

/**
 * The picture's hexes for `count` slots: the wedge clearing and a border of ground around it.
 */
export function lineupTiles(count) {
  const last = Math.max(4, Math.ceil(lineupHex(Math.max(0, count - 1)).q) + 1);
  const out = [];
  for (let r = -2; r <= 2; r++) {
    for (let q = -1; q <= last; q++) out.push({ q, r });
  }
  return out;
}

/**
 * The view that fits the picture's `tiles` into a width × height canvas
 * (`cover`: CSS px at its foot that the hand and actions are drawn over;
 * the picture is fitted above them, and the ground still fills the canvas).
 * `below` (CSS px) is the room each figure needs under its hex's middle row
 * for its name and health (ui/battlePanel.js): when the hexes are too small
 * for the row of ground below to give it, the picture is fitted a little
 * higher up.
 */
export function lineupView(tiles, width, height, below = 0, cover = 0) {
  const fit = (h) => fitView(tiles, width, h, { margin: 10, maxSize: LINEUP_MAX_HEX });
  height = Math.max(120, height - cover);
  const view = fit(height);
  const short = below - view.size * 1.5;
  return short > 0 ? fit(Math.max(60, height - short)) : view;
}

/** The most hexes of ground drawn round the line. */
const GROUND_MAX = 700;

/**
 * The ground the fight stands on: every hex that shows in a width × height
 * canvas under `view`, so the picture fills the scene. Falls back to `tiles`
 * (the line's own strip) if that would be too many.
 */
export function lineupGround(view, width, height, tiles) {
  const s = view.size;
  const out = [];
  const r0 = Math.floor(-view.originY / (1.5 * s)) - 1;
  const r1 = Math.ceil((height - view.originY) / (1.5 * s)) + 1;
  for (let r = r0; r <= r1; r++) {
    const q0 = Math.floor(-view.originX / (Math.sqrt(3) * s) - r / 2) - 1;
    const q1 = Math.ceil((width - view.originX) / (Math.sqrt(3) * s) - r / 2) + 1;
    for (let q = q0; q <= q1; q++) out.push({ q, r });
    if (out.length > GROUND_MAX) return tiles;
  }
  return out;
}

/** How tall a figure that gets up on its hind legs to strike stands then (hex sizes, as ENEMY_MODEL_TOP). */
const REARED_TOP = Object.freeze({ bear: 1.5 });
/** How tall an enemy of `type` stands as it carries itself now (`pose`: figurePlace.js BATTLE_POSES). */
export const topOf = (type, pose) => ((pose === 'attack' || pose === 'heavy') && REARED_TOP[type]) || (ENEMY_MODEL_TOP[type] ?? encounterArt(type)?.top ?? 0.9);
/** How far over its hex's centre (CSS px) the top of a figure `top` tall is. */
export const crownOf = (s, top, tilt, scale = 1) => (tilt ? s * scale * top * BATTLE_SCALE : s * 0.62);

/** How large the mark over a head is drawn (its radius, before what it shows scales it) at hex size `s`. */
export const emblemBase = (s) => Math.max(12, Math.min(26, s * 0.3));

/**
 * How far over its hex's centre (CSS px) the foot of an enemy's name stands: over its model (`tilt`: the 3D scene)
 * and over the largest mark drawn there, so the name keeps its place as what the enemy will do changes.
 */
export function nameLiftOf(s, type, tilt, scale = 1) {
  // Only the figure is foreshortened. The intent stays legible at the same
  // screen size across the line, including the rays of an off-balance mark.
  return crownOf(s, topOf(type, 'heavy'), tilt, scale) + 8 + 3.55 * emblemBase(s);
}

/**
 * How far down the picture what hangs over it reaches (CSS px) where a mark or a name `half` wide each side of `x`
 * would stand: `tops` are the boxes (the title, the Wake's bar, Flee: `{ left, right, bottom }`), and beside them the sky is free.
 */
export const topRoomAt = (tops, x, half = 0) => (tops ?? []).reduce((y, b) => (x + half > b.left && x - half < b.right ? Math.max(y, b.bottom) : y), 0);

/**
 * Where the mark of radius `r` over a head stands: `{ x, y }`, its centre. `crown` is the top of the figure, `room` how far
 * down the picture is taken there. Where there is no height for it (a phone on its side, a bear up on its hind legs)
 * it goes beside the head, on the side the figures face each other across, not over the face (and not past `left`,
 * the mark of who stands there). In a `crowd` there is always a neighbour beside it: it stays over its own head.
 */
export function markSpot(x, crown, r, room, girth, { left = -Infinity, crowd = false } = {}) {
  const want = crown - r * 1.35 - 4;
  const least = room + r * 1.4 + 2;
  if (crowd || least - want <= r * 0.75) return { x, y: Math.max(want, least) };
  return { x: Math.max(x - girth - r * 1.15, Math.min(x, left + r * 1.75)), y: Math.max(least, crown + r * 0.4) };
}

/** The most marks side by side before they are drawn smaller where there is no height to raise one over another. */
const CROWD = 4;

/**
 * Marks drawn at one height must not lie over each other either: those that do are moved apart along the line, each
 * as little as will do. `marks` are `{ x, y, r }` (a blade's point reaches further left); `left`: no further that way. Changes them.
 */
export function spreadMarks(marks, left = -Infinity) {
  const line = [...marks].sort((a, b) => a.x - b.x);
  for (let pass = 0; pass < 8; pass++) {
    let moved = false;
    for (let i = 0; i + 1 < line.length; i++) {
      for (let k = i + 1; k < line.length; k++) {
        const a = line[i]; const b = line[k];
        if (Math.abs(a.y - b.y) > (a.r + b.r) * 0.95) continue;
        const short = a.r * 1.1 + b.r * 1.5 - (b.x - a.x);
        if (short <= 0.5) continue;
        a.x -= short / 2; b.x += short / 2;
        moved = true;
      }
    }
    for (const m of line) m.x = Math.max(m.x, left + m.r * 1.6);
    if (!moved) break;
  }
  return marks;
}

/**
 * How much higher each enemy's mark and name are drawn than over its head (CSS px), so that those of one standing behind
 * another clear what is in front: `marks`, the nearest first, are `{ x, crown, half, nameHalf }` (`half`: the mark's
 * half width; `nameHalf`: the name's, 0 where names stand with the health). `ceiling(x, half)`: the highest they may go.
 * `{ ups, clear }`: `clear` is false when one could not go high enough.
 */
export function raisesOf(marks, base, ceiling = () => 0) {
  const NAME = 20; // a name's line
  const placed = [];
  let clear = true;
  const ups = marks.map((m) => {
    const boxes = (up) => {
      const foot = m.crown - up;
      const out = [{ l: m.x - m.half * 1.25, r: m.x + m.half, t: foot - 2.8 * base - 6, b: foot }];
      if (m.nameHalf > 0) { const n = foot - 8 - 3.55 * base; out.push({ l: m.x - m.nameHalf, r: m.x + m.nameHalf, t: n - NAME, b: n }); }
      return out;
    };
    let up = 0;
    for (let pass = 0; pass < 12; pass++) {
      const hit = boxes(up).flatMap((a) => placed.filter((b) => a.l < b.r - 1 && a.r > b.l + 1 && a.t < b.b - 1 && a.b > b.t + 1).map((b) => a.b - b.t));
      if (!hit.length) break;
      up += Math.max(1, Math.min(...hit)) + 1;
    }
    const top = Math.min(...boxes(up).map((b) => b.t));
    const over = ceiling(m.x, m.half) - top;
    if (over > 0 && up > 0) { up = Math.max(0, up - over); clear = false; }
    placed.push(...boxes(up));
    return up;
  });
  return { ups, clear };
}

/** How far a line of three or more is moved to the right on a wide screen (CSS px). */
const LINE_SHIFT = 100;

/**
 * The tilted view of the picture, for the WebGL ground: angled low heroic
 * perspective (`BATTLE_CAMERA`) framed on the wanderer and the active wedge
 * slots, fitted above `cover` (the hand and actions at the foot) and under
 * `top` (the battle title). When `tileAt` is provided, surrounding hexes
 * outside the fighting clearing take their real world elevation.
 */
export function lineupTiltView(tiles, width, height, below = 0, terrain = 'grassland', cover = 0, top = 0, count = null, tileAt = null) {
  const all = Math.max(120, height - cover);
  const seen = Math.max(120, all - top);
  const n = Math.max(1, count ?? 3);
  const active = [LINEUP_PLAYER, ...Array.from({ length: n }, (_, i) => lineupHex(i))];
  const pts = active.map((h) => hexToPixel(h, BASE_HEX_SIZE));
  const minX = Math.min(...pts.map((p) => p.x));
  const maxX = Math.max(...pts.map((p) => p.x));
  const minY = Math.min(...pts.map((p) => p.y));
  const maxY = Math.max(...pts.map((p) => p.y));
  const midX = (minX + maxX) / 2;
  const midY = (minY + maxY) / 2;

  const spanX = Math.max(BASE_HEX_SIZE * 4.2, maxX - minX + BASE_HEX_SIZE * 2.2);
  const baseZoom = Math.min(LINEUP_MAX_HEX / BASE_HEX_SIZE, (width - 60) / spanX, (seen - 40) / (BASE_HEX_SIZE * 3.6));
  // Apply BATTLE_CAMERA.zoomMul, keeping a gentle ceiling on narrow viewports so everyone stays in frame.
  const narrow = width < 640;
  const short = seen < 305;
  const zoom = Math.max(0.25, short
    ? Math.min(2.05, seen / 112, (width - 40) / spanX)
    : baseZoom * (narrow ? Math.min(BATTLE_CAMERA.zoomMul, 1.25) : BATTLE_CAMERA.zoomMul));

  const z = terrainHeight(terrain);
  const { squash, shiftY } = BATTLE_CAMERA;
  // A shallower turn on a short screen lets the line use its width. The
  // flatter perspective keeps the front figure out of the hand of cards.
  // (Four or more need the turn the rear rank was placed for: WEDGE_SLOTS.)
  const angle = short && n < 4 ? -Math.PI / 6 : BATTLE_CAMERA.angle;
  const perspective = short ? 3.6 : BATTLE_CAMERA.perspective;
  const ca = Math.cos(angle);
  const sa = Math.sin(angle);
  // Place the formation midpoint in the visible band above the hand/bar, plus BATTLE_CAMERA.shiftY.
  const targetY = top + seen * 0.52 + (short ? 0 : narrow ? shiftY * 0.45 : shiftY) - Math.min(28, Math.max(0, below - 88) * 0.65);
  const clampedY = Math.max(top + seen * 0.34, Math.min(all - below * (short ? 0.85 : 0.72), targetY));
  // Shift camera along screen-vertical axis (accounting for view rotation) so midpoint lands at clampedY.
  const deltaScreenY = clampedY - height / 2;
  // Invert the perspective projection for the target row on a short screen.
  // A purely orthographic shift misses by a whole health bar here.
  const factor = short ? squash + deltaScreenY / (perspective * Math.max(height, 320)) : squash;
  const dY = (deltaScreenY + z * zoom) / (factor * zoom);
  // A long line reaches to the weapon card at the left of a wide screen: it is moved over, clear of it.
  const dX = n >= 3 && width >= 900 ? LINE_SHIFT / zoom : 0;
  const cam = {
    x: midX - dY * sa - dX * ca,
    y: midY - dY * ca + dX * sa,
    zoom,
    angle,
    squash,
    perspective,
  };
  const heightAt = tileAt
    ? (h) => {
        const ih = { q: Math.round(h.q), r: Math.round(h.r) };
        if (lineupBare(ih)) return z;
        const t = tileAt(ih);
        return t ? terrainHeight(t.terrain, t.elevation) : z;
      }
    : () => z;
  return createTiltView(cam, width, height, heightAt);
}

/** Ground that stands high enough to hide a figure behind it. */
const TALL = new Set(['mountains', 'forest', 'denseForest']);

/**
 * Whether hex `h` lies between a fighter and the camera, near enough that what stands on it would hide them: the
 * camera looks along (1, -1) on the ground, so nearer is the other way.
 */
export function screensFighter(h) {
  const p = hexToPixel(h, 1);
  return [LINEUP_PLAYER, ...[0, 1, 2, 3, 4, 5].map(lineupHex)].some((f) => {
    const c = hexToPixel(f, 1);
    const near = (p.y - c.y - (p.x - c.x)) * Math.SQRT1_2;
    return near > 0 && near < 7 && Math.abs(p.x - c.x + p.y - c.y) * Math.SQRT1_2 < 1.7;
  });
}

/**
 * Tile lookup for a battle arena: keeps the fighting clearing (`lineupBare`) on
 * the encounter's own `ground`, while sampling real surrounding world hexes
 * around `origin` for everything beyond it (but no peak or wood between the
 * camera and the fighters).
 */
export function battleTileAt(ground, origin = null, worldTileAt = null, worldHas = null) {
  return (h) => {
    if (!lineupBare(h) && origin && worldTileAt) {
      const w = { q: origin.q + h.q, r: origin.r + h.r };
      if (!worldHas || worldHas(w)) {
        const real = worldTileAt(w);
        if (real && !(TALL.has(real.terrain) && screensFighter(h))) return { ...real, q: h.q, r: h.r };
      }
    }
    return { ...ground, q: h.q, r: h.r };
  };
}

/**
 * How far out the 3D ground is drawn, as a share of the perspective distance: the clip range ends at 1
 * (glCamera.js), and nothing past it shows, however much of it there is. (The little over is a hill's height.)
 */
const GROUND_FAR = 1.06;

/**
 * The ground under a tilted view of the picture: every hex that shows, or `tiles` if that would be too many.
 * Hexes past the far end of the ground are left out: on a tall or a large screen they were most of them, and past
 * the limit the fight stood on its own strip of ground, a slab hung over the painted land.
 */
export function lineupTiltGround(view, tiles) {
  if (view.giant) return chamberTiles;
  const { cam, zoom, P, sa, ca } = view;
  const far = -P * GROUND_FAR;
  const near = (h) => {
    const p = hexToPixel(h, BASE_HEX_SIZE);
    return ((p.x - cam.x) * sa + (p.y - cam.y) * ca + BASE_HEX_SIZE) * zoom >= far;
  };
  const out = tiltVisibleHexes(view, near);
  return out.length > GROUND_MAX * 3 ? tiles : out;
}

/** The picture's own hexes have no edge (one function, not a new one a repaint: glTerrain.js keeps its meshes by it). */
const EVERYWHERE = () => true;
/** Ground the WebGL scene keeps clear: the wedge clearing the figures stand on. */
const lineupBare = (h) => Math.abs(h.r) <= 1 && h.q >= -1 && h.q <= 4;

/** How high the lower floor of the cliff stair stands (world units): where the ground it is fought on does. */
const stageBase = (ground) => terrainHeight(ground?.terrain ?? 'grassland');
/**
 * The view for the fight at the cliff stair (wardenStage.js), from the usual one (`view`): the steps rise to the
 * landing where the warden stands, and the picture is fitted so that all of it, from the warden's head to your
 * own feet, stands between `top` and `foot` (CSS px down the canvas). `near` (0…1): how far past the usual size
 * the camera may come in.
 */
export function stairView(view, ground, width, height, top, foot, near = 0) {
  const z = stageBase(ground);
  const heightAt = (h) => { const p = hexToPixel(h, BASE_HEX_SIZE); return z + BASE_HEX_SIZE * riseAt(toStage(p.x / BASE_HEX_SIZE, p.y / BASE_HEX_SIZE).Z); };
  const you = hexToPixel(LINEUP_PLAYER, BASE_HEX_SIZE);
  const it = hexToPixel(lineupHex(0), BASE_HEX_SIZE);
  const head = heightAt(lineupHex(0)) + ENEMY_MODEL_TOP.stairWarden * BATTLE_SCALE * BASE_HEX_SIZE;
  const cam = { ...view.cam, angle: view.angle, squash: view.squash, perspective: view.P / Math.max(height, 320) };
  let out = view;
  // (The far figure shrinks as the camera moves, so the fit is closed in on.)
  for (let i = 0; i < 8; i++) {
    out = createTiltView(cam, width, height, heightAt);
    const high = project(out, it.x, it.y, head).y - out.size * 0.2; // (and a little over it, for the hammer)
    const low = project(out, you.x, you.y, z).y + out.size * 0.45;
    const room = Math.max(60, foot - top);
    const k = Math.min(1.12, Math.max(0.6, room / (low - high)));
    cam.zoom = Math.min(Math.max(view.cam.zoom, 0.9) * (1 + 0.5 * near), cam.zoom * k);
    const down = ((top + foot) / 2 - (low + high) / 2) / (out.squash * cam.zoom) * 0.8;
    cam.x -= down * out.sa;
    cam.y -= down * out.ca;
  }
  return createTiltView(cam, width, height, heightAt);
}
const FLAT_MARKS = Object.freeze({ stone: '214,226,234', thorn: '160,194,120', iron: '240,132,84' });
/** Without WebGL: the light of the phase over the flat picture, and the three marks beside the warden (at `c`). */
function drawWardenFlat(ctx, frame, stage, c) {
  const { width, height, view } = frame;
  const look = stage.look ?? LOOKS[stage.phase];
  const g = ctx.createLinearGradient(0, 0, 0, height);
  g.addColorStop(0, `rgba(${look.high.map(Math.round).join()},0.72)`);
  g.addColorStop(0.75, `rgba(${look.low.map(Math.round).join()},${stage.phase === 2 ? 0.5 : 0.3})`);
  ctx.save();
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, height);
  const r = view.size * 0.13;
  if (look.stones >= 0.1) stage.seals.forEach((seal, i) => {
    const x = c.x - view.size * 0.95;
    const y = c.y - view.size * (0.5 - i * 0.36);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    if (seal.cracked) { ctx.moveTo(x - r, y - r * 0.5); ctx.lineTo(x, y + r * 0.1); ctx.lineTo(x + r, y + r * 0.5); }
    ctx.fillStyle = 'rgba(38,43,49,0.9)';
    ctx.fill();
    ctx.lineWidth = Math.max(1.5, r * 0.24);
    ctx.strokeStyle = `rgba(${FLAT_MARKS[seal.id]},${(0.25 + 0.75 * seal.lit).toFixed(2)})`;
    ctx.stroke();
  });
  ctx.restore();
}

/** The slot drawn at hex `h` (of `count` slots), or -1. */
export function lineupIndexAt(h, count) {
  if (!h) return -1;
  for (let i = 0; i < count; i++) {
    const s = lineupHex(i);
    if (Math.round(s.q) === h.q && Math.round(s.r) === h.r) return i;
  }
  return -1;
}

/** What a floating number is coloured, by tone. */
const TONES = Object.freeze({
  damage: 'rgb(244,120,104)', heavy: 'rgb(255,222,138)', block: 'rgb(156,196,228)', break: 'rgb(168,240,220)', heal: 'rgb(156,214,150)', status: 'rgb(232,200,128)', miss: 'rgb(214,214,206)',
  affix: 'rgb(255,206,96)', // an elite's affix at work (ui/battleFx.js)
});

/** Draw a crisp transient impact burst (slash, heavy, parry, ward shatter, or the ground jarred: quake) centred at (x, y). */
function drawBurst(ctx, x, y, s, style, p) {
  const a = Math.max(0, 1 - p);
  ctx.save();
  ctx.translate(x, y - s * 0.35);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (style === 'slash' || style === 'heavy') {
    const big = style === 'heavy';
    const len = s * (big ? 0.95 : 0.72) * (0.55 + 0.55 * p);
    const w = Math.max(2, s * (big ? 0.1 : 0.07) * a);
    ctx.strokeStyle = big ? `rgba(255,226,154,${a.toFixed(3)})` : `rgba(255,244,228,${a.toFixed(3)})`;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(-len * 0.65, -len * 0.45);
    ctx.quadraticCurveTo(0, -len * 0.08, len * 0.65, len * 0.45);
    ctx.stroke();
    if (big) {
      ctx.strokeStyle = `rgba(244,132,102,${(a * 0.85).toFixed(3)})`;
      ctx.lineWidth = w * 0.7;
      ctx.beginPath();
      ctx.moveTo(-len * 0.45, len * 0.4);
      ctx.quadraticCurveTo(0, 0, len * 0.5, -len * 0.35);
      ctx.stroke();
    }
    const rays = big ? 6 : 4;
    ctx.lineWidth = Math.max(1.5, s * 0.035 * a);
    for (let i = 0; i < rays; i++) {
      const ang = (i / rays) * Math.PI * 2 + 0.35;
      const r0 = s * (0.18 + 0.45 * p);
      const r1 = r0 + s * (big ? 0.32 : 0.2) * a;
      ctx.beginPath();
      ctx.moveTo(Math.cos(ang) * r0, Math.sin(ang) * r0);
      ctx.lineTo(Math.cos(ang) * r1, Math.sin(ang) * r1);
      ctx.stroke();
    }
  } else if (style === 'parry') {
    const r = s * (0.3 + 0.5 * p);
    ctx.strokeStyle = `rgba(220,236,255,${a.toFixed(3)})`;
    ctx.lineWidth = Math.max(2, s * 0.06 * a);
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2 + Math.PI / 4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(ang) * r * 0.25, Math.sin(ang) * r * 0.25);
      ctx.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.16 * (1 - p * 0.4), 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255,250,236,${(a * 0.85).toFixed(3)})`;
    ctx.fill();
  } else if (style === 'brace') {
    // Block or Ward taken up: three plates of steel close in before the figure and lock.
    const k = 1 - (1 - Math.min(1, p / 0.45)) ** 3;
    const r = s * (1.05 - 0.45 * k);
    const fade = p < 0.45 ? 0.35 + 0.65 * k : 1 - (p - 0.45) / 0.55;
    ctx.lineWidth = Math.max(2, s * 0.06);
    for (let i = -1; i <= 1; i++) {
      const mid = i * 0.72;
      ctx.beginPath();
      ctx.arc(0, -s * 0.2, r, mid - 0.3, mid + 0.3);
      ctx.strokeStyle = `rgba(${i ? '156,196,228' : '214,230,242'},${(0.85 * fade).toFixed(3)})`;
      ctx.stroke();
    }
  } else if (style === 'quake') {
    // The Stair-warden's hammer on the stone at your feet: a flat ring going out, and chips thrown up from it.
    const r = s * (0.3 + 0.95 * (1 - (1 - p) ** 2));
    ctx.translate(0, s * 0.42);
    ctx.lineWidth = Math.max(2, s * 0.11 * a);
    ctx.strokeStyle = `rgba(226,232,236,${(a * 0.8).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, r, r * 0.34, 0, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 9; i++) {
      const ang = (i / 9) * Math.PI * 2 + 0.3;
      const d = r * (0.55 + 0.12 * (i % 3));
      const sz = s * (0.1 - 0.05 * p) * (1 + (i % 2) * 0.5);
      const up = s * (0.75 + 0.3 * (i % 3)) * (p - p * p) * 2.6;
      ctx.fillStyle = i % 2 ? `rgba(168,178,186,${a.toFixed(3)})` : `rgba(116,126,135,${a.toFixed(3)})`;
      ctx.fillRect(Math.cos(ang) * d - sz / 2, Math.sin(ang) * d * 0.34 - up - sz / 2, sz, sz);
    }
  } else if (style === 'shatter') {
    // Outward-flying faceted shards in pale teal and gold.
    for (let i = 0; i < 7; i++) {
      const ang = (i / 7) * Math.PI * 2 - 0.4;
      const dist = s * (0.16 + 0.72 * p);
      const sz = s * (0.14 - 0.06 * p);
      const sx = Math.cos(ang) * dist;
      const sy = Math.sin(ang) * dist + p * p * s * 0.25;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(ang + p * 2.2);
      ctx.beginPath();
      ctx.moveTo(-sz, 0);
      ctx.lineTo(0, -sz * 0.6);
      ctx.lineTo(sz, 0);
      ctx.lineTo(0, sz * 0.55);
      ctx.closePath();
      ctx.fillStyle = i % 2 ? `rgba(244,218,146,${a.toFixed(3)})` : `rgba(156,232,216,${a.toFixed(3)})`;
      ctx.fill();
      ctx.restore();
    }
  }
  ctx.restore();
}

/** Ash rising from where something fell: a ring of dust along the ground, and flakes that lift and drift (`p` 0…1). */
function drawAsh(ctx, x, y, s, p) {
  const a = (1 - p) ** 1.4;
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.ellipse(0, 0, s * (0.3 + 0.75 * p), s * (0.11 + 0.26 * p), 0, 0, Math.PI * 2);
  ctx.lineWidth = Math.max(1.5, s * 0.1 * (1 - p));
  ctx.strokeStyle = `rgba(214,220,224,${(0.4 * a).toFixed(3)})`;
  ctx.stroke();
  for (let i = 0; i < 11; i++) {
    const turn = (i * 2.399) % (Math.PI * 2); // evenly strewn, and the same each time
    const out = s * (0.12 + 0.4 * ((i * 0.37) % 1)) * (1 + 0.7 * p);
    const up = s * (0.15 + (0.6 + 0.7 * ((i * 0.61) % 1)) * (1 - (1 - p) ** 2));
    const r = Math.max(1, s * (0.022 + 0.02 * ((i * 0.83) % 1)));
    ctx.fillStyle = i % 4 === 0 ? `rgba(236,164,120,${a.toFixed(3)})` : `rgba(206,213,218,${(0.85 * a).toFixed(3)})`;
    ctx.fillRect(Math.cos(turn) * out - r, Math.sin(turn) * out * 0.4 - up - r, r * 2, r * 2);
  }
  ctx.restore();
}

/** A hex's outline at a fraction of its size: on its slab's top in a tilted view. */
function tracePoly(ctx, view, h, scale) {
  const c = hexToScreen(view, h);
  const pts = view.kind === 'tilt' ? hexPolygon(view, h, view.heightAt(h), scale) : hexCorners(c.x, c.y, view.size * scale);
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < 6; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
}

/** What each emblem is filled with (semantic key for palette lookup). */
const EMBLEM = Object.freeze({
  attack: 'rgb(178,56,44)', heavy: 'rgb(208,44,34)', steel: 'rgb(70,104,140)', open: 'rgb(62,132,80)', wait: 'rgb(168,114,48)', safe: 'rgb(70,104,140)',
});

/** A plate with its corners cut, as the painted kit's stone plaques (css/ui-kit.css). */
function cutRectPath(ctx, x, y, w, h, cut) {
  const c = Math.min(cut, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + c, y);
  ctx.lineTo(x + w - c, y);
  ctx.lineTo(x + w, y + c);
  ctx.lineTo(x + w, y + h - c);
  ctx.lineTo(x + w - c, y + h);
  ctx.lineTo(x + c, y + h);
  ctx.lineTo(x, y + h - c);
  ctx.lineTo(x, y + c);
  ctx.closePath();
}

/** Semantic cleaved-basalt palette for an intent's plaque. */
function emblemPalette(fill) {
  if (fill === EMBLEM.heavy) return { bgTop: '#351c19', bgBot: '#140c0b', rim: '#f06854', icon: '#ff9682', iconShade: '#b83c2e', glow: 'rgba(240,104,84,' };
  if (fill === EMBLEM.attack) return { bgTop: '#2b1e1d', bgBot: '#121012', rim: '#e2584e', icon: '#ee8c6f', iconShade: '#a64336', glow: 'rgba(226,88,78,' };
  if (fill === EMBLEM.steel) return { bgTop: '#222931', bgBot: '#111419', rim: '#9cc0e0', icon: '#c2dbf0', iconShade: '#6284a3', glow: 'rgba(156,192,224,' };
  if (fill === EMBLEM.open) return { bgTop: '#1e2b23', bgBot: '#101512', rim: '#7ec48c', icon: '#a6dfb0', iconShade: '#4a8559', glow: 'rgba(126,196,140,' };
  if (fill === EMBLEM.wait) return { bgTop: '#2d261b', bgBot: '#14120e', rim: '#f2d68e', icon: '#f4d993', iconShade: '#9e7a3c', glow: 'rgba(242,214,142,' };
  if (fill === 'rgb(84,88,128)') return { bgTop: '#222432', bgBot: '#111218', rim: '#a2a8dc', icon: '#c2c8f0', iconShade: '#666b9c', glow: 'rgba(162,168,220,' };
  return { bgTop: '#252a31', bgBot: '#111317', rim: '#9db4c0', icon: '#d5dfe5', iconShade: '#6c7e89', glow: 'rgba(157,180,192,' };
}

/** Crisp mini faceted vector icon drawn inside an intent pill, centred at (cx, cy). */
function drawIntentIcon(ctx, cx, cy, size, shape, pal, spin = 0, text = '') {
  const s = size * 0.5;
  ctx.save();
  ctx.translate(cx, cy);
  if (shape === 'blade') {
    // Diagonal faceted sword (matches battleIcons.js).
    ctx.beginPath();
    ctx.moveTo(s * 0.85, -s * 0.85);
    ctx.lineTo(s * 0.18, -s * 0.62);
    ctx.lineTo(-s * 0.42, s * 0.02);
    ctx.lineTo(-s * 0.12, s * 0.32);
    ctx.lineTo(s * 0.55, -s * 0.25);
    ctx.closePath();
    ctx.fillStyle = pal.icon;
    ctx.fill();
    // Darker lower bevel facet
    ctx.beginPath();
    ctx.moveTo(s * 0.85, -s * 0.85);
    ctx.lineTo(-s * 0.12, s * 0.32);
    ctx.lineTo(s * 0.55, -s * 0.25);
    ctx.closePath();
    ctx.fillStyle = pal.iconShade;
    ctx.fill();
    // Crossguard & hilt
    ctx.strokeStyle = '#d8dee2';
    ctx.lineWidth = Math.max(1.5, size * 0.13);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-s * 0.62, -s * 0.16);
    ctx.lineTo(s * 0.12, s * 0.58);
    ctx.moveTo(-s * 0.3, s * 0.24);
    ctx.lineTo(-s * 0.72, s * 0.66);
    ctx.stroke();
  } else if (shape === 'shield') {
    // Two-facet heater shield
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.9);
    ctx.lineTo(-s * 0.78, -s * 0.58);
    ctx.lineTo(-s * 0.66, s * 0.24);
    ctx.lineTo(0, s * 0.92);
    ctx.closePath();
    ctx.fillStyle = pal.icon;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.9);
    ctx.lineTo(s * 0.78, -s * 0.58);
    ctx.lineTo(s * 0.66, s * 0.24);
    ctx.lineTo(0, s * 0.92);
    ctx.closePath();
    ctx.fillStyle = pal.iconShade;
    ctx.fill();
  } else if (shape === 'burst') {
    ctx.rotate(spin);
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const d = i % 2 === 0 ? s * 0.95 : s * 0.42;
      if (i === 0) ctx.moveTo(Math.cos(a) * d, Math.sin(a) * d);
      else ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d);
    }
    ctx.closePath();
    ctx.fillStyle = pal.icon;
    ctx.fill();
  } else if (text === 'z') {
    // Crescent moon for sleeping foes
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.78, 0.45, Math.PI * 1.65, false);
    ctx.quadraticCurveTo(-s * 0.2, 0, Math.cos(0.45) * s * 0.78, Math.sin(0.45) * s * 0.78);
    ctx.closePath();
    ctx.fillStyle = pal.icon;
    ctx.fill();
  } else {
    // Faceted hourglass for waiting/charging foes
    ctx.beginPath();
    ctx.moveTo(-s * 0.65, -s * 0.85);
    ctx.lineTo(s * 0.65, -s * 0.85);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fillStyle = pal.icon;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(s * 0.65, s * 0.85);
    ctx.lineTo(-s * 0.65, s * 0.85);
    ctx.closePath();
    ctx.fillStyle = pal.iconShade;
    ctx.fill();
  }
  ctx.restore();
}

/**
 * An intent's cleaved-basalt plaque centred at (x, y): dark slate with its
 * corners cut, set in an iron edge, a crisp semantic rim inside it, mini faceted icon, and bold tabular numeral.
 * `glow` (0…1) pulses an ember halo for heavy blows; `fillTo` (0…1) draws a
 * thin gold progress bar along the bottom edge for timed waits.
 */
function drawEmblem(ctx, x, y, r, shape, text, fill, { glow = 0, spin = 0, fillTo = null } = {}) {
  ctx.save();
  ctx.translate(x, y);
  const pal = emblemPalette(fill);
  const h = Math.max(20, Math.round(r * 1.18));
  const rad = Math.min(7, h * 0.28);
  const ic = h * 0.56;
  const px = Math.max(11, Math.round(h * (text.length > 3 ? 0.48 : 0.56)));
  ctx.font = `800 ${px}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  const hasText = text.length > 0;
  const tw = hasText ? ctx.measureText(text).width : 0;
  const padX = h * 0.28;
  const gap = h * 0.16;
  const w = hasText ? Math.max(h * 1.5, Math.ceil(padX * 2 + ic + gap + tw)) : Math.round(h * 1.12);
  const halfW = w / 2;
  const halfH = h / 2;

  if (glow > 0) {
    cutRectPath(ctx, -halfW - 5, -halfH - 5, w + 10, h + 10, rad + 3);
    ctx.fillStyle = `${pal.glow}${(0.28 * glow).toFixed(3)})`;
    ctx.fill();
  }

  // Cleaved-basalt slate body with subtle drop shadow
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.82)';
  ctx.shadowBlur = 7;
  ctx.shadowOffsetY = 2;
  // (The iron it is set in: a dark band with a worn, lit outer edge.)
  cutRectPath(ctx, -halfW - 2.5, -halfH - 2.5, w + 5, h + 5, rad + 1.5);
  ctx.fillStyle = '#2b3036';
  ctx.fill();
  ctx.restore();
  ctx.save();
  cutRectPath(ctx, -halfW - 2.5, -halfH - 2.5, w + 5, h + 5, rad + 1.5);
  ctx.lineWidth = 1;
  ctx.strokeStyle = '#6b7680';
  ctx.stroke();
  cutRectPath(ctx, -halfW, -halfH, w, h, rad);
  const grad = ctx.createLinearGradient(0, -halfH, 0, halfH);
  grad.addColorStop(0, pal.bgTop);
  grad.addColorStop(1, pal.bgBot);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();

  // Top inner bevel highlight
  ctx.beginPath();
  ctx.moveTo(-halfW + rad, -halfH + 1.25);
  ctx.lineTo(halfW - rad, -halfH + 1.25);
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Thin gold progress bar along the bottom inside edge for timed waits
  if (fillTo !== null) {
    const progW = Math.max(3, (w - 6) * Math.max(0.04, Math.min(1, fillTo)));
    ctx.fillStyle = '#f2d68e';
    ctx.fillRect(-halfW + 3, halfH - 3.5, progW, 2);
  }

  // Crisp semantic rim
  cutRectPath(ctx, -halfW, -halfH, w, h, rad);
  ctx.lineWidth = glow > 0 ? 1.8 : 1.5;
  ctx.strokeStyle = glow > 0 ? `rgba(255,214,192,${(0.7 + 0.3 * glow).toFixed(3)})` : pal.rim;
  ctx.stroke();

  // Mini faceted icon + bold tabular numeral
  const iconX = hasText ? -halfW + padX + ic * 0.5 : 0;
  drawIntentIcon(ctx, iconX, 0, ic, shape, pal, spin, text);

  if (hasText) {
    const textX = iconX + ic * 0.5 + gap + tw * 0.5;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(2, px * 0.16);
    ctx.strokeStyle = 'rgba(8,10,12,0.85)';
    ctx.strokeText(text, textX, 0.5);
    ctx.fillStyle = '#f3f6f8';
    ctx.fillText(text, textX, 0.5);
  }
  ctx.restore();
  return { x, y, halfW, halfH };
}

/** Outlined text centred at (x, y). */
function drawLabel(ctx, text, x, y, px, fill, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `700 ${Math.round(px)}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(2.5, px * 0.22);
  ctx.strokeStyle = 'rgba(10,14,12,0.9)';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
  ctx.restore();
}

/** Scenery around a fixed fighting line. Animated combatants are added separately. */
export function lineupBackdrop(view, tiles, frame, tileAt = frame.tileAt) {
  return battleBackdropFigures(tiles, (h) => view.heightAt(h) / BASE_HEX_SIZE, {
    origin: frame.worldOrigin ?? null,
    poiAt: frame.poiAt ?? null,
    sanctuary: frame.sanctuary ?? null,
    ground: frame.ground,
    bare: lineupBare,
    tileAt: frame.inside ? tileAt : null,
    eye: eyeOf(view),
  });
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ width: number, height: number, view: object,
 *   tiles: Array<{ q: number, r: number }>, ground: object | null,
 *   enemies: Array<{ id: number, type: string, health: number, maxHealth: number, intent: string | null, damage?: string | null, counter?: string | null, open?: number | null,
 *     pose?: string, heavy?: boolean, weight?: number, wait?: number | null, progress?: number }>,
 *   threat?: { raw: number, taken: number, lethal: boolean, health?: number } | null, recoil?: number, motion?: boolean,
 *   slots?: Array<number | null>, targets: number[], hovered: { q: number, r: number } | null,
 *   previews?: Array<{ id: number, text: string, kills?: boolean }>, aim?: number | null,
 *   tops?: Array<{ left: number, right: number, bottom: number }>, raises?: Map<number, number>, unanswered?: Set<number>,
 *   fx?: { floats: Array<{ who: number | 'player', text: string, tone: string, p: number, n: number }>,
 *     flashes: Array<{ who: number | 'player', p: number }> } | null }} frame
 *   `ground`: the world tile the battle is fought on (every hex of the picture is drawn as it);
 *   `enemies`: the living enemies; `slots`: which enemy id stands in each place (null: an empty
 *   place), in line order when left out; `targets`: the ids the current choice offers;
 *   `tops`: what hangs over the picture (topRoomAt); `raises`: how much higher an enemy's mark goes (raisesOf);
 *   `marks`: how plainly the marks over the heads show (0…1);
 *   `unanswered`: the countering enemies that what is shown strikes without being answered.
 * @returns {Array<{id:number,x:number,y:number,halfW:number,halfH:number}>} Visible intent badges in canvas CSS pixels.
 */
export function drawBattle(ctx, frame) {
  const { width, height, view, tiles, ground } = frame;
  const s = view.size;
  const slots = frame.slots ?? frame.enemies.map((e) => e.id);
  const slotOf = (id) => slots.indexOf(id);
  const spots = frame.enemies.filter((e) => slotOf(e.id) >= 0).map((e) => ({ ...e, at: lineupHex(slotOf(e.id)) }));
  /** Where a figure stands on screen: an enemy by id (even one that has fallen: its slot), or the player. */
  const placeOf = (who) => {
    if (who === 'player') return hexToScreen(view, LINEUP_PLAYER);
    const i = slotOf(who);
    return i >= 0 ? hexToScreen(view, lineupHex(i)) : null;
  };
  const hexOf = (who) => (who === 'player' ? LINEUP_PLAYER : slotOf(who) >= 0 ? lineupHex(slotOf(who)) : null);
  const t = frame.t ?? 0;
  const motion = !!frame.motion;
  /** A slow beat (0…1…0) for things that should draw the eye. */
  const beat = (rate) => (motion ? 0.5 + 0.5 * Math.sin(t * rate) : 0.6);
  const hoveredSpot = frame.hovered
    ? spots.find((e) => Math.round(e.at.q) === frame.hovered.q && Math.round(e.at.r) === frame.hovered.r) ?? null
    : null;
  const hovered = hoveredSpot ? hoveredSpot.at : null;
  const tileAt = frame.tileAt ?? battleTileAt(ground, frame.worldOrigin, frame.worldTileAt, frame.worldHas);
  const stage = frame.stage ?? null; // the fight at the cliff stair (wardenStage.js)
  if (frame.gl) {
    // The ground and the figures in 3D (real surrounding terrain & landmarks around the cleared
    // combat stage); over them only the marks: rims, rings and health bars. A figure just struck
    // is lit and knocked back a little; an attacker lunges forward and a fallen foe sinks.
    const groundY = (h) => view.heightAt(h) / BASE_HEX_SIZE;
    const struck = new Map((frame.fx?.flashes ?? []).map((f) => [f.who, f.p]));
    const lunges = new Map((frame.fxExtra?.lunges ?? []).map((l) => [l.who, l.p]));
    const falls = new Map((frame.fxExtra?.falls ?? []).map((f) => [f.who, f.p]));
    const figures3d = battleFigures(groundY, LINEUP_PLAYER, spots, struck, { t, motion, lunges, falls, guard: !!frame.guard });
    if (view.giant) dressGiants(figures3d, view.giant);
    if (stage) dressWarden(figures3d, stage, frame.fxExtra?.lunges);
    const chamber = !!view.giant?.hall;
    const causeway = view.giant && frame.arena;
    const backdrop = causeway ? causeway.backdrop(view,groundY(lineupHex(0))) :
      chamber ? chamberBackdrop(view, groundY(lineupHex(0))) : stage ? { figures: [], clearings: [] } : frame.backdrop ?? lineupBackdrop(view, tiles, frame, tileAt);
    frame.gl.draw({
      width,
      height,
      view,
      // (The stair is a place of its own, with no land drawn round it: glWarden.js.)
      cells: stage ? [] : tiles,
      stage,
      stageY: stageBase(ground) / BASE_HEX_SIZE,
      tileAt: chamber || causeway ? chamberFloor : tileAt,
      has: EVERYWHERE,
      bare: chamber || causeway ? EVERYWHERE : lineupBare,
      tide: frame.arena,
      clearings: backdrop.clearings,
      figures: [...backdrop.figures, ...figures3d],
      horizon: chamber ? null : frame.horizon,
      weather: chamber ? 'clear' : frame.weather ?? 'clear',
      wakeBand: frame.wakeBand ?? 0,
      turn: frame.turn,
      // Under ground (a fight inside a cave): the day's light shut out, the lantern the light to see by.
      inside: chamber ? 0.771 : frame.inside ?? 0,
      lamp: frame.lamp ?? null,
    }, frame.t ?? 0, chamber ? null : frame.weatherState ?? null);
    ctx.clearRect(0, 0, width, height);
    if (view.giant) shadeChamber(ctx, view);
    if (view.giant?.drop < 1) return [];
    if (hovered) {
      ctx.beginPath();
      tracePoly(ctx, view, hovered, 0.86);
      ctx.fillStyle = 'rgba(228,220,198,0.08)';
      ctx.fill();
      ctx.lineWidth = Math.max(1, s * 0.025);
      ctx.strokeStyle = 'rgba(228,220,198,0.32)';
      ctx.stroke();
    }
  } else {
    const keys = new Set(tiles.map(hexKey));
    const figures = spots.map((e) => ({ position: e.at, type: e.type, health: e.health, maxHealth: e.maxHealth, intent: RING[e.intent] ?? 'idle', elite: e.rank ?? null }));
    drawGrid(ctx, {
      width, height, view,
      cells: tiles,
      has: (h) => keys.has(hexKey(h)),
      tileAt,
      sanctuary: null,
      ui: { hovered, selected: null, showCoords: false },
      player: LINEUP_PLAYER,
      enemies: figures,
    });
  }
  if (stage && !frame.gl && spots.length) drawWardenFlat(ctx, frame, stage, placeOf(spots[0].id));

  // Intents: an emblem over each enemy's head (in 3D, over its model scaled by perspective; flat, over its hex).
  const projOf = (h) => {
    if (view.kind !== 'tilt') return { ...hexToScreen(view, h), s: 1 };
    const pix = hexToPixel(h, BASE_HEX_SIZE);
    return project(view, pix.x, pix.y, view.heightAt(h));
  };
  const crowd = spots.length >= CROWD;
  const base = view.giant ? Math.min(emblemBase(s), Math.max(13, view.giant.figH * 0.118)) : emblemBase(s) * (crowd && height < 500 ? 0.8 : 1);
  const you = projOf(LINEUP_PLAYER);
  // (`up`: raised clear of one in front, raisesOf.)
  const headOf = (c, top, r, up = 0) => {
    const sc = c.s ?? 1;
    if (view.giant) {
      const { playerH, figH, top: ceiling, hall, warden, sides } = view.giant;
      if (c === you) return { x: c.x, y: Math.max(ceiling + 1.2 * r, c.y - playerH - 1.51 * r - 3) };
      if (view.giant.group) {
        const above = c.giant ? figH + r : playerH * 1.45;
        return { x: c.x, y: Math.max(ceiling + r * 1.4, c.y - above - r * 1.33) };
      }
      const reach = figH * (hall === 'thorn' ? 0.561 : 0.461);
      const side = !sides && c.x + reach + r * 1.45 < width - 1.4 * r ? 1 : -1;
      const x = Math.max(1.4 * r, Math.min(width - 1.4 * r, c.x + side * (reach + r * 0.9)));
      if (width < 630 && warden && !sides) return { x: width * 0.224, y: ceiling + r * 1.238 + 2 };
      return { x, y: Math.max(topRoomAt(frame.tops, x, r * 1.4) + r * 1.35 + 2, ceiling + r * 1.46, c.y - figH * (width < 630 ? 0.946 : 0.806)) };
    }
    // (The Stair-warden stands alone, and its mark has a place of its own: below.)
    if (stage && c !== you) return { x: c.x, y: Math.max(topRoomAt(frame.tops, c.x, r * 1.2) + r * 1.4 + 2, c.y - crownOf(s, top, !!frame.gl, sc) - r * 1.35 - 4) };
    return markSpot(c.x, c.y - crownOf(s, top, !!frame.gl, sc) - up, r, topRoomAt(frame.tops, c.x, r * 1.2), s * sc * 0.28, c === you ? {} : { left: you.x + base * 1.6, crowd });
  };
  /** The marks to draw: gathered, moved apart where two would meet, then drawn. */
  const marks = [];
  let faint = false;
  for (const e of stage?.bare ? [] : spots) {
    const put = (at, r, shape, text, fill, more) => marks.push({ id: e.id, ...at, r, draw: [shape, text, fill, more], faint });
    const c = projOf(e.at);
    if (view.giant) c.giant = e.type === view.giant.type;
    // (Beside the Stair-warden's head, not over it: the head of that picture is its health. A blow's clear of the hammer it lifts.)
    if (stage && frame.gl && !view.giant) { const blow = e.intent === 'attack'; c.x += s * (c.s ?? 1) * (blow ? 1.0 : 0.9) + base * (blow ? 0.75 : 0.2); c.y += base * (blow ? 7.4 : 2.9); }
    const top = topOf(e.type, e.pose);
    const up = frame.raises?.get(e.id) ?? 0;
    // Its answer, which what is shown would not draw (a spell, a blow with Reach): there still, but faint.
    faint = e.intent === 'counter' && !!frame.unanswered?.has(e.id);
    if (e.intent === 'attack' && e.damage) {
      // The more of your health it would take, the larger; a heavy blow beats.
      const r = base * (1 + 0.4 * (e.weight ?? 0)) * (e.heavy ? 1 + 0.07 * (beat(6) - 0.5) : 1);
      put(headOf(c, top, r, up), r, 'blade', String(e.damage), e.heavy ? EMBLEM.heavy : EMBLEM.attack, { glow: e.heavy ? 0.4 + 0.6 * beat(6) : 0 });
    } else if (e.intent === 'counter') {
      const r = base * 1.1;
      // What its answer would cost you with the block you hold: all of it (steel), or less; nothing at all is green.
      const taken = e.counterTaken ?? null;
      const covered = taken !== null && taken < Number(e.counter);
      put(headOf(c, top, r, up), r, 'shield', `↩${covered ? taken : e.counter ?? ''}`, covered && taken === 0 ? EMBLEM.open : EMBLEM.steel);
    } else if (e.intent === 'wait' && e.pose === 'asleep') {
      put(headOf(c, top * 0.74, base * 0.9, up), base * 0.9, 'disc', 'z', 'rgb(84,88,128)');
    } else if (e.intent === 'wait' && e.open) {
      // Off balance: what your blows gain, turning slowly.
      const r = base * (1 + 0.06 * (beat(3) - 0.5));
      put(headOf(c, top, r * 1.3, up), r, 'burst', `+${e.open}`, EMBLEM.open, { spin: motion ? t * 0.5 : 0 });
    } else if (e.intent === 'wait') {
      // A wait before a blow: a ring that fills as it runs out, and the turns left.
      const r = base * (0.9 + 0.25 * (e.progress ?? 0));
      put(headOf(c, top, r * 1.22, up), r, 'disc', e.wait ? String(e.wait) : '…', EMBLEM.wait, { fillTo: e.wait ? e.progress ?? 0 : null, glow: (e.progress ?? 0) >= 1 ? beat(5) : 0 });
    } else if (e.intent === 'roar') {
      const r = base * (1 + 0.08 * (beat(7) - 0.5));
      put(headOf(c, top, r * 1.3, up), r, 'burst', '!', EMBLEM.wait);
    } else if (e.intent === 'guard' || e.intent === 'ward') {
      put(headOf(c, top, base, up), base, 'shield', '', EMBLEM.steel);
    }
  }
  // In a duel at boot height the two symbols sit at different heights.
  // Forcing the upper one to the right would cover the Warden's worn seal.
  if (!view.giant || marks.length > 1) spreadMarks(marks, you.x + base);
  faint = false;

  // Player incoming threat now docks directly onto the Wanderer's HP bar (ui/battlePanel.js), keeping their head uncluttered.
  const badges = [];
  for (const m of marks) {
    ctx.globalAlpha = (m.faint ? 0.35 : 1) * (frame.marks ?? 1);
    const bounds = drawEmblem(ctx, m.x, m.y, m.r, ...m.draw);
    if (ctx.globalAlpha > 0) badges.push({ id: m.id, ...bounds });
  }
  ctx.globalAlpha = 1;
  // Marks sit on the hex's near edge, clear of the plate under it (a tilted hex is shallower on screen).
  const markY = view.giant ? -8 : s * (view.kind === 'tilt' ? 0.44 : 0.78);
  // What is shown would be answered by a countering enemy: what its answer would cost you.
  if (frame.recoil > 0) drawLabel(ctx, `↩ −${frame.recoil}`, you.x, you.y + markY, Math.max(12, Math.min(view.giant ? 25 : Infinity, s * 0.4)), 'rgb(244,150,130)');

  // Whom the current choice offers.
  const offered = spots.filter((e) => frame.targets.includes(e.id));
  if (offered.length) {
    ctx.beginPath();
    for (const e of offered) tracePoly(ctx, view, e.at, 0.82);
    ctx.fillStyle = 'rgba(232,200,128,0.09)';
    ctx.fill();
    ctx.lineWidth = Math.max(1.5, s * 0.032);
    ctx.strokeStyle = 'rgba(232,200,128,0.55)';
    ctx.stroke();
  }
  // The one pointed at: a subtle warm rim.
  const aimed = frame.aim === null || frame.aim === undefined ? null : spots.find((e) => e.id === frame.aim);
  if (aimed) {
    ctx.beginPath();
    tracePoly(ctx, view, aimed.at, 0.86);
    ctx.fillStyle = 'rgba(250,226,160,0.08)';
    ctx.fill();
    ctx.lineWidth = Math.max(1.8, s * 0.042);
    ctx.strokeStyle = 'rgba(250,226,160,0.75)';
    ctx.stroke();
  }
  // What is shown (a card, the Attack button) would do to each, from its preview.
  for (const p of frame.previews ?? []) {
    const c = placeOf(p.id);
    if (!c) continue;
    const on = aimed && aimed.id === p.id;
    const size = Math.max(11, s * (on ? 0.42 : 0.34));
    drawLabel(ctx, p.kills ? `${p.text} ✕` : p.text, c.x, c.y + markY - (view.kind === 'tilt' ? s * 0.12 : 0), view.giant ? Math.min(size, 30) : size, p.kills ? 'rgb(250,226,160)' : 'rgb(240,232,214)', on || !aimed ? 1 : 0.7);
  }

  // What just happened: figures lit as they are struck, impact bursts, and numbers that rise and fade.
  const fx = frame.fx;
  if (!fx) return badges;
  for (const f of fx.flashes) {
    const at = hexOf(f.who);
    if (!at) continue;
    ctx.beginPath();
    tracePoly(ctx, view, at, 0.86);
    ctx.fillStyle = `rgba(255,244,226,${(0.55 * (1 - f.p)).toFixed(3)})`;
    ctx.fill();
  }
  for (const b of frame.fxExtra?.bursts ?? []) {
    const c = placeOf(b.who);
    if (c) drawBurst(ctx, c.x, c.y, s * (0.9 + 0.4 * (b.size ?? 0)), b.style, b.p);
  }
  // A foe that has fallen: ash goes up from where it stood as it sinks.
  for (const f of frame.fxExtra?.falls ?? []) {
    const c = f.p < 1 ? placeOf(f.who) : null;
    if (c) drawAsh(ctx, c.x, c.y, s, f.p);
  }
  for (const f of fx.floats) {
    const c = placeOf(f.who);
    if (!c) continue;
    // Rise quickly, then drift; fade over the last third. Later numbers on the same figure start a little lower and to the side.
    const rise = 1 - (1 - f.p) ** 2;
    const y = c.y - s * 0.35 - rise * s * 0.95 + f.n * s * 0.34;
    const x = c.x - s * 0.18 + (f.n % 2 ? 1 : -1) * Math.ceil(f.n / 2) * s * 0.3; // a little left, clear of the intent badge
    const alpha = f.p < 0.66 ? 1 : Math.max(0, 1 - (f.p - 0.66) / 0.34);
    const pop = f.p < 0.14 ? 1 + (0.14 - f.p) * (f.heavy ? 4.2 : 3) : 1;
    const scale = f.size ? 0.5 + 0.38 * f.size + (f.heavy ? 0.06 : 0) : f.heavy ? 0.72 : 0.56; // the harder the blow, the larger
    const tone = f.heavy && f.tone === 'damage' ? TONES.heavy : (TONES[f.tone] ?? TONES.miss);
    // A number may be large; words, on a large screen, only as large as reads at a glance.
    const most = /^[−+]?\d+$/.test(f.text) ? 44 + 44 * (f.size ?? (f.heavy ? 0.5 : 0)) : f.heavy ? 34 : 27;
    drawLabel(ctx, f.text, x, y, Math.min(most, Math.max(f.heavy ? 18 : 14, s * scale)) * pop, tone, alpha);
  }
  return badges;
}
