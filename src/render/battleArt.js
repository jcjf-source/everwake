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
import { createTiltView, hexPolygon, terrainHeight, tiltVisibleHexes, TILT_SQUASH } from './tiltView.js';
import { drawEnemies } from './enemyArt.js';
import { battleFigures, BATTLE_SCALE, ENEMY_MODEL_TOP } from './figurePlace.js';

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

/** Where the player stands in the picture. */
export const LINEUP_PLAYER = Object.freeze({ q: 0, r: 0 });

/** Where the enemy in slot `i` stands in the picture (a gap of one hex from the player). */
export const lineupHex = (i) => ({ q: 2 + i, r: 0 });

/**
 * The picture's hexes for `count` slots: the row everyone stands on, and a
 * row of ground above and below it.
 */
export function lineupTiles(count) {
  const last = 2 + Math.max(1, count); // one spare hex past the last enemy
  const out = [];
  for (let q = -1; q <= last; q++) out.push({ q, r: 0 });
  for (let q = 0; q <= last; q++) out.push({ q, r: -1 });
  for (let q = -1; q < last; q++) out.push({ q, r: 1 });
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

/** How large the mark over a head is drawn (its radius, before what it shows scales it) at hex size `s`. */
const emblemBase = (s) => Math.max(12, Math.min(26, s * 0.3));

/**
 * How far over its hex's centre (CSS px) the foot of an enemy's name stands: over its model (`tilt`: the 3D scene)
 * and over the largest mark drawn there, so the name keeps its place as what the enemy will do changes.
 */
export function nameLiftOf(s, type, tilt) {
  const top = ENEMY_MODEL_TOP[type] ?? 0.9;
  return (tilt ? s * top * BATTLE_SCALE : s * 0.62) + 6 + 2.45 * emblemBase(s) * 1.2;
}

/** The figure the room over the heads is kept for, the height a name takes there (CSS px), and the smallest the figures are made for it. */
const TALL = 'skeleton';
const NAME_ROOM = 18;
const NAME_SHRINK = 0.8;

/**
 * The tilted view of the picture, for the WebGL ground: the line across the
 * middle, as large as fits (up to LINEUP_MAX_HEX), with `below` (CSS px) of
 * room under the figures for their plates. `terrain`: the ground fought on,
 * for its height. `cover`: CSS px at the foot that the hand and actions are
 * drawn over: the line is placed in the height above them. `top`: CSS px at
 * the head that the title is drawn over: the figures are fitted under it, and
 * only the names over their heads stand in it.
 */
export function lineupTiltView(tiles, width, height, below = 0, terrain = 'grassland', cover = 0, top = 0) {
  const all = Math.max(120, height - cover);
  const seen = Math.max(120, all - top);
  const xs = tiles.map((h) => hexToPixel(h, BASE_HEX_SIZE).x);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const hexW = Math.sqrt(3) * BASE_HEX_SIZE;
  // Across: everyone standing in the line (the tiles' middle row without its spare hex at each end) and the room at its ends.
  const across = Math.max(hexW, maxX - minX - 2 * hexW) + 2 * LINEUP_END_ROOM * hexW;
  const widest = Math.max(0.2, Math.min(LINEUP_MAX_HEX / BASE_HEX_SIZE, (width - 20) / across, seen / (BASE_HEX_SIZE * 4.4)));
  // Room over the heads for the names: the figures a little smaller (never by more than a fifth) where that gives it.
  // Where it can't, they stay their size and the names go under them (ui/battlePanel.js placePlates).
  const fits = (zm) => nameLiftOf(BASE_HEX_SIZE * zm, TALL, true) + NAME_ROOM + BASE_HEX_SIZE * zm * 0.8 + below <= all;
  let zoom = widest;
  if (!fits(zoom) && fits(widest * NAME_SHRINK)) {
    let lo = widest * NAME_SHRINK;
    for (let i = 0; i < 12; i++) { const mid = (lo + zoom) / 2; if (fits(mid)) lo = mid; else zoom = mid; }
    zoom = lo;
  }
  const z = terrainHeight(terrain);
  // Where the line's row is shown: the middle, or higher if the plates need the room.
  const size = BASE_HEX_SIZE * zoom;
  // And low enough that a name over a head is on the canvas, where the room under the figures allows.
  const head = nameLiftOf(size, TALL, true) + NAME_ROOM;
  // Where the width, not the height, sets the figures' size (a phone held upright), the room left over is sky over them,
  // not bare ground between them and the controls: the line stands as low as its plates allow.
  const narrow = (width - 20) / across < seen / (BASE_HEX_SIZE * 4.4);
  const rowY = top + Math.max(seen * 0.3, Math.min(Math.max(narrow ? seen : seen * 0.52, head - top), seen - below - size * 0.8));
  const cam = { x: (minX + maxX) / 2, y: -(rowY - height / 2 + z * zoom) / (TILT_SQUASH * zoom), zoom };
  return createTiltView(cam, width, height, () => z);
}

/** The ground under a tilted view of the picture: every hex that shows, or `tiles` if that would be too many. */
export function lineupTiltGround(view, tiles) {
  const out = tiltVisibleHexes(view, () => true);
  return out.length > GROUND_MAX * 3 ? tiles : out;
}

/** Ground the WebGL scene keeps clear: the row the figures stand on, and the one in front of it. */
const lineupBare = (h) => h.r === 0 || h.r === 1;

/** The slot drawn at hex `h` (of `count` slots), or -1. */
export const lineupIndexAt = (h, count) => (h && h.r === 0 && h.q >= 2 && h.q < 2 + count ? h.q - 2 : -1);

/** What a floating number is coloured, by tone. */
const TONES = Object.freeze({
  damage: 'rgb(244,120,104)', heavy: 'rgb(255,222,138)', block: 'rgb(156,196,228)', break: 'rgb(168,240,220)', heal: 'rgb(156,214,150)', status: 'rgb(232,200,128)', miss: 'rgb(214,214,206)',
  affix: 'rgb(255,206,96)', // an elite's affix at work (ui/battleFx.js)
});

/** Draw a crisp transient impact burst (slash, heavy, parry, or ward shatter) centred at (x, y). */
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

/** A hex's outline at a fraction of its size: on its slab's top in a tilted view. */
function tracePoly(ctx, view, h, scale) {
  const c = hexToScreen(view, h);
  const pts = view.kind === 'tilt' ? hexPolygon(view, h, view.heightAt(h), scale) : hexCorners(c.x, c.y, view.size * scale);
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < 6; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
}

/** What each emblem is filled with. */
const EMBLEM = Object.freeze({
  attack: 'rgb(178,56,44)', heavy: 'rgb(208,44,34)', steel: 'rgb(70,104,140)', open: 'rgb(62,132,80)', wait: 'rgb(168,114,48)', safe: 'rgb(70,104,140)',
});

/** The outline of an emblem of radius `r` about the origin. */
function emblemPath(ctx, shape, r, spin = 0) {
  ctx.beginPath();
  if (shape === 'blade') {
    // A disc drawn out to a point, at you (to the left).
    const a = Math.atan2(0.84, 0.55);
    ctx.moveTo(-r * 1.7, 0);
    ctx.lineTo(-r * 0.55, -r * 0.84);
    ctx.arc(0, 0, r, Math.PI + a, Math.PI - a, false);
    ctx.closePath();
  } else if (shape === 'drop') {
    // A heart: the health about to be lost (it read as a map pin when it was a point-down disc).
    ctx.moveTo(0, r * 1.15);
    ctx.bezierCurveTo(-r * 1.5, r * 0.15, -r * 1.25, -r * 1.15, 0, -r * 0.45);
    ctx.bezierCurveTo(r * 1.25, -r * 1.15, r * 1.5, r * 0.15, 0, r * 1.15);
    ctx.closePath();
  } else if (shape === 'shield') {
    ctx.moveTo(-r, -r * 0.9);
    ctx.lineTo(r, -r * 0.9);
    ctx.lineTo(r, r * 0.1);
    ctx.quadraticCurveTo(r * 0.85, r * 0.95, 0, r * 1.25);
    ctx.quadraticCurveTo(-r * 0.85, r * 0.95, -r, r * 0.1);
    ctx.closePath();
  } else if (shape === 'burst') {
    for (let i = 0; i < 16; i++) {
      const a = spin + (i * Math.PI) / 8;
      const d = i % 2 ? r * 0.92 : r * 1.3;
      if (i === 0) ctx.moveTo(Math.cos(a) * d, Math.sin(a) * d); else ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d);
    }
    ctx.closePath();
  } else ctx.arc(0, 0, r, 0, Math.PI * 2);
}

/**
 * An intent's emblem centred at (x, y): `shape` ('blade', 'drop',
 * 'shield', 'burst', 'disc') filled with `fill`, `text` on it. `glow`
 * (0…1) is a bright rim for a blow that matters; `fillTo` (0…1) an arc
 * round a disc showing how far a wait has run.
 */
function drawEmblem(ctx, x, y, r, shape, text, fill, { glow = 0, spin = 0, fillTo = null } = {}) {
  ctx.save();
  ctx.translate(x, y);
  ctx.lineJoin = 'round';
  if (glow > 0) {
    emblemPath(ctx, shape, r * 1.18, spin);
    ctx.fillStyle = `rgba(255,196,160,${(0.3 * glow).toFixed(3)})`;
    ctx.fill();
  }
  emblemPath(ctx, shape, r, spin);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = Math.max(2, r * 0.14);
  ctx.strokeStyle = glow > 0 ? `rgba(255,236,214,${(0.55 + 0.45 * glow).toFixed(3)})` : 'rgba(12,16,14,0.85)';
  ctx.stroke();
  // A thin light line just inside the edge: a struck token, not a flat shape.
  emblemPath(ctx, shape, r * 0.82, spin);
  ctx.lineWidth = Math.max(1, r * 0.06);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.stroke();
  if (fillTo !== null) {
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.22, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.02, fillTo));
    ctx.lineWidth = Math.max(2.5, r * 0.2);
    ctx.strokeStyle = 'rgb(244,214,150)';
    ctx.lineCap = 'round';
    ctx.stroke();
  }
  const px = r * (text.length > 3 ? 0.74 : text.length > 2 ? 0.9 : 1.15);
  ctx.font = `700 ${Math.round(px)}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(2, px * 0.16);
  ctx.strokeStyle = 'rgba(10,14,12,0.55)';
  const ty = r * (shape === 'shield' ? 0.1 : shape === 'drop' ? 0.2 : 0.04);
  ctx.strokeText(text, 0, ty);
  ctx.fillStyle = 'rgb(252,246,236)';
  ctx.fillText(text, 0, ty);
  ctx.restore();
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

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ width: number, height: number, view: object,
 *   tiles: Array<{ q: number, r: number }>, ground: object | null,
 *   enemies: Array<{ id: number, type: string, health: number, maxHealth: number, intent: string | null, damage?: string | null, counter?: string | null, open?: number | null,
 *     pose?: string, heavy?: boolean, weight?: number, wait?: number | null, progress?: number }>,
 *   threat?: { raw: number, taken: number, lethal: boolean, health?: number } | null, recoil?: number, motion?: boolean,
 *   slots?: Array<number | null>, targets: number[], hovered: { q: number, r: number } | null,
 *   previews?: Array<{ id: number, text: string, kills?: boolean }>, aim?: number | null,
 *   fx?: { floats: Array<{ who: number | 'player', text: string, tone: string, p: number, n: number }>,
 *     flashes: Array<{ who: number | 'player', p: number }> } | null }} frame
 *   `ground`: the world tile the battle is fought on (every hex of the picture is drawn as it);
 *   `enemies`: the living enemies; `slots`: which enemy id stands in each place (null: an empty
 *   place), in line order when left out; `targets`: the ids the current choice offers.
 */
export function drawBattle(ctx, frame) {
  const { width, height, view, tiles, ground } = frame;
  const keys = new Set(tiles.map(hexKey));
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
  const figures = spots.map((e) => ({ position: e.at, type: e.type, health: e.health, maxHealth: e.maxHealth, intent: RING[e.intent] ?? 'idle', elite: e.rank ?? null }));
  const t = frame.t ?? 0;
  const motion = !!frame.motion;
  /** A slow beat (0…1…0) for things that should draw the eye. */
  const beat = (rate) => (motion ? 0.5 + 0.5 * Math.sin(t * rate) : 0.6);
  const hovered = frame.hovered && spots.some((e) => hexEquals(e.at, frame.hovered)) ? frame.hovered : null;
  const tileAt = (h) => ({ ...ground, q: h.q, r: h.r });
  if (frame.gl) {
    // The ground and the figures in 3D (every hex is the ground fought on, all in plain view);
    // over them only the marks: rims, rings and health bars. A figure just struck is lit and
    // knocked back a little; an attacker lunges forward and a fallen foe sinks.
    const struck = new Map((frame.fx?.flashes ?? []).map((f) => [f.who, f.p]));
    const lunges = new Map((frame.fxExtra?.lunges ?? []).map((l) => [l.who, l.p]));
    const falls = new Map((frame.fxExtra?.falls ?? []).map((f) => [f.who, f.p]));
    const figures3d = battleFigures((h) => view.heightAt(h) / BASE_HEX_SIZE, LINEUP_PLAYER, spots, struck, { t, motion, lunges, falls });
    frame.gl.draw({ width, height, view, cells: tiles, tileAt, has: () => true, bare: lineupBare, figures: figures3d }, frame.t ?? 0);
    ctx.clearRect(0, 0, width, height);
    if (hovered) {
      ctx.beginPath();
      tracePoly(ctx, view, hovered, 0.9);
      ctx.fillStyle = 'rgba(228,220,198,0.12)';
      ctx.fill();
      ctx.lineWidth = Math.max(1, s * 0.05);
      ctx.strokeStyle = 'rgba(228,220,198,0.5)';
      ctx.stroke();
    }
    drawEnemies(ctx, view, figures, { bodies: false, bars: false });
  } else drawGrid(ctx, {
    width, height, view,
    cells: tiles,
    has: (h) => keys.has(hexKey(h)),
    tileAt,
    sanctuary: null,
    ui: { hovered, selected: null, showCoords: false },
    player: LINEUP_PLAYER,
    enemies: figures,
  });

  // Intents: an emblem over each enemy's head (in 3D, over its model; flat, over its hex).
  const base = emblemBase(s);
  const headOf = (c, top, r) => Math.max(r * 1.4 + 2, c.y - (frame.gl ? s * top * BATTLE_SCALE : s * 0.62) - r * 1.35 - 4);
  for (const e of spots) {
    const c = hexToScreen(view, e.at);
    const top = ENEMY_MODEL_TOP[e.type] ?? 0.9;
    if (e.intent === 'attack' && e.damage) {
      // The more of your health it would take, the larger; a heavy blow beats.
      const r = base * (1 + 0.4 * (e.weight ?? 0)) * (e.heavy ? 1 + 0.07 * (beat(6) - 0.5) : 1);
      drawEmblem(ctx, c.x, headOf(c, top, r), r, 'blade', String(e.damage), e.heavy ? EMBLEM.heavy : EMBLEM.attack, { glow: e.heavy ? 0.4 + 0.6 * beat(6) : 0 });
    } else if (e.intent === 'counter') {
      const r = base * 1.1;
      // What its answer would cost you with the block you hold: all of it (steel), or less; nothing at all is green.
      const taken = e.counterTaken ?? null;
      const covered = taken !== null && taken < Number(e.counter);
      drawEmblem(ctx, c.x, headOf(c, top, r), r, 'shield', `↩${covered ? taken : e.counter ?? ''}`, covered && taken === 0 ? EMBLEM.open : EMBLEM.steel);
    } else if (e.intent === 'wait' && e.pose === 'asleep') {
      drawEmblem(ctx, c.x, headOf(c, top * 0.74, base * 0.9), base * 0.9, 'disc', 'z', 'rgb(84,88,128)');
    } else if (e.intent === 'wait' && e.open) {
      // Off balance: what your blows gain, turning slowly.
      const r = base * (1 + 0.06 * (beat(3) - 0.5));
      drawEmblem(ctx, c.x, headOf(c, top, r * 1.3), r, 'burst', `+${e.open}`, EMBLEM.open, { spin: motion ? t * 0.5 : 0 });
    } else if (e.intent === 'wait') {
      // A wait before a blow: a ring that fills as it runs out, and the turns left.
      const r = base * (0.9 + 0.25 * (e.progress ?? 0));
      drawEmblem(ctx, c.x, headOf(c, top, r * 1.22), r, 'disc', e.wait ? String(e.wait) : '…', EMBLEM.wait, { fillTo: e.wait ? e.progress ?? 0 : null, glow: (e.progress ?? 0) >= 1 ? beat(5) : 0 });
    } else if (e.intent === 'roar') {
      const r = base * (1 + 0.08 * (beat(7) - 0.5));
      drawEmblem(ctx, c.x, headOf(c, top, r * 1.3), r, 'burst', '!', EMBLEM.wait);
    } else if (e.intent === 'guard' || e.intent === 'ward') {
      drawEmblem(ctx, c.x, headOf(c, top, base), base, 'shield', '', EMBLEM.steel);
    }
  }

  // Over your own head: what is coming this turn past the block you hold.
  const you = hexToScreen(view, LINEUP_PLAYER);
  const threat = frame.threat ?? null;
  if (threat && (threat.raw > 0 || threat.lethal)) {
    // (Lethal with nothing getting through: it is not the blows that would kill, a bleed or a counter's answer.)
    const hurt = threat.taken > 0 || threat.lethal;
    const r = base * (hurt ? 1 + 0.4 * Math.min(1, threat.taken / Math.max(1, threat.health ?? threat.taken)) : 1) * (threat.lethal ? 1 + 0.08 * (beat(7) - 0.5) : 1);
    drawEmblem(ctx, you.x, headOf(you, 1.02, r * (hurt ? 1.5 : 1)), r, hurt ? 'drop' : 'shield', !hurt ? '0' : threat.taken > 0 ? `−${threat.taken}` : '!', hurt ? (threat.lethal ? EMBLEM.heavy : EMBLEM.attack) : EMBLEM.safe,
      { glow: threat.lethal ? 0.4 + 0.6 * beat(7) : 0 });
  }
  // Marks sit on the hex's near edge, clear of the plate under it (a tilted hex is shallower on screen).
  const markY = s * (view.kind === 'tilt' ? 0.44 : 0.78);
  // What is shown would be answered by a countering enemy: what its answer would cost you.
  if (frame.recoil > 0) drawLabel(ctx, `↩ −${frame.recoil}`, you.x, you.y + markY, Math.max(12, s * 0.4), 'rgb(244,150,130)');

  // Whom the current choice offers.
  const offered = spots.filter((e) => frame.targets.includes(e.id));
  if (offered.length) {
    ctx.beginPath();
    for (const e of offered) tracePoly(ctx, view, e.at, 0.84);
    ctx.fillStyle = 'rgba(232,200,128,0.16)';
    ctx.fill();
    ctx.lineWidth = Math.max(2, s * 0.08);
    ctx.strokeStyle = 'rgba(232,200,128,0.95)';
    ctx.stroke();
  }
  // The one pointed at: a brighter rim.
  const aimed = frame.aim === null || frame.aim === undefined ? null : spots.find((e) => e.id === frame.aim);
  if (aimed) {
    ctx.beginPath();
    tracePoly(ctx, view, aimed.at, 0.92);
    ctx.lineWidth = Math.max(3, s * 0.12);
    ctx.strokeStyle = 'rgb(250,226,160)';
    ctx.stroke();
  }
  // What is shown (a card, the Attack button) would do to each, from its preview.
  for (const p of frame.previews ?? []) {
    const c = placeOf(p.id);
    if (!c) continue;
    const on = aimed && aimed.id === p.id;
    drawLabel(ctx, p.kills ? `${p.text} ✕` : p.text, c.x, c.y + markY, Math.max(11, s * (on ? 0.42 : 0.34)), p.kills ? 'rgb(250,226,160)' : 'rgb(240,232,214)', on || !aimed ? 1 : 0.7);
  }

  // What just happened: figures lit as they are struck, impact bursts, and numbers that rise and fade.
  const fx = frame.fx;
  if (!fx) return;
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
    if (c) drawBurst(ctx, c.x, c.y, s, b.style, b.p);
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
    const scale = f.heavy ? 0.72 : 0.56;
    const tone = f.heavy && f.tone === 'damage' ? TONES.heavy : (TONES[f.tone] ?? TONES.miss);
    drawLabel(ctx, f.text, x, y, Math.max(f.heavy ? 18 : 14, s * scale) * pop, tone, alpha);
  }
}
