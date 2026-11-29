/**
 * The battle scene's picture (G08; no arena since the combat rework): you
 * on the left and the living enemies in a line on the right, on a strip of
 * the ground the fight is on, drawn with the same hex and terrain renderer
 * as the world map (gridRenderer.js drawGrid). Where anyone stands means
 * nothing in the rules (systems/battle.js): the line is only a picture, and
 * a way to tap an enemy.
 *
 * Over the line, each enemy's intent: a badge with the damage of an attack
 * ("2×3" for three hits), a small shield for a guard or a ward, an amber
 * mark for a wait or a roar; and a gold rim on the enemies the current
 * choice offers.
 * Reads state only.
 */
import { hexCorners, hexEquals, hexKey } from '../world/hex.js';
import { fitView, hexToScreen } from './gridView.js';
import { drawGrid } from './gridRenderer.js';

/** Largest hex size (CSS px): the line never grows beyond this on big screens. */
export const LINEUP_MAX_HEX = 46;

/** Enemy intents (systems/battle.js) as the enemy art's rings. */
const RING = Object.freeze({ attack: 'attack', wait: 'approach', guard: 'defend', ward: 'defend', roar: 'approach' });

/** Where the player stands in the picture. */
export const LINEUP_PLAYER = Object.freeze({ q: 0, r: 0 });

/** Where the `i`th living enemy stands in the picture (a gap of one hex from the player). */
export const lineupHex = (i) => ({ q: 2 + i, r: 0 });

/**
 * The picture's hexes for `count` living enemies: the row everyone stands
 * on, and a row of ground above and below it.
 */
export function lineupTiles(count) {
  const last = 2 + Math.max(1, count); // one spare hex past the last enemy
  const out = [];
  for (let q = -1; q <= last; q++) out.push({ q, r: 0 });
  for (let q = 0; q <= last; q++) out.push({ q, r: -1 });
  for (let q = -1; q < last; q++) out.push({ q, r: 1 });
  return out;
}

/** The view that fits the picture's `tiles` into a width × height canvas. */
export const lineupView = (tiles, width, height) => fitView(tiles, width, height, { margin: 10, maxSize: LINEUP_MAX_HEX });

/** The index of the living enemy drawn at hex `h`, or -1. */
export const lineupIndexAt = (h, count) => (h && h.r === 0 && h.q >= 2 && h.q < 2 + count ? h.q - 2 : -1);

function tracePoly(ctx, c, r) {
  const pts = hexCorners(c.x, c.y, r);
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < 6; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
}

function drawBadge(ctx, c, s, text, fill) {
  const r = Math.max(7, s * 0.26) * (text.length > 2 ? 1.25 : 1);
  const x = c.x + s * 0.55;
  const y = c.y - s * 0.55;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(12,16,14,0.8)';
  ctx.stroke();
  ctx.font = `600 ${Math.round(r * (text.length > 2 ? 0.8 : 1.2))}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgb(250,244,232)';
  ctx.fillText(text, x, y + 0.5);
}

function drawShield(ctx, c, s) {
  const w = Math.max(6, s * 0.22);
  const x = c.x + s * 0.55;
  const y = c.y - s * 0.6;
  ctx.beginPath();
  ctx.moveTo(x - w, y - w * 0.8);
  ctx.lineTo(x + w, y - w * 0.8);
  ctx.lineTo(x + w, y);
  ctx.quadraticCurveTo(x + w * 0.8, y + w, x, y + w * 1.3);
  ctx.quadraticCurveTo(x - w * 0.8, y + w, x - w, y);
  ctx.closePath();
  ctx.fillStyle = 'rgb(92,132,168)';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(12,16,14,0.8)';
  ctx.stroke();
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ width: number, height: number, view: object,
 *   tiles: Array<{ q: number, r: number }>, ground: object | null,
 *   enemies: Array<{ id: number, type: string, health: number, maxHealth: number, intent: string | null, damage?: string | null }>,
 *   targets: number[], hovered: { q: number, r: number } | null }} frame
 *   `ground`: the world tile the battle is fought on (every hex of the picture is drawn as it);
 *   `enemies`: the living enemies in line order; `targets`: the ids the current choice offers.
 */
export function drawBattle(ctx, frame) {
  const { width, height, view, tiles, ground } = frame;
  const keys = new Set(tiles.map(hexKey));
  const s = view.size;
  const spots = frame.enemies.map((e, i) => ({ ...e, at: lineupHex(i) }));
  const hovered = frame.hovered && spots.some((e) => hexEquals(e.at, frame.hovered)) ? frame.hovered : null;
  drawGrid(ctx, {
    width, height, view,
    cells: tiles,
    has: (h) => keys.has(hexKey(h)),
    tileAt: (h) => ({ ...ground, q: h.q, r: h.r }),
    sanctuary: null,
    ui: { hovered, selected: null, showCoords: false },
    player: LINEUP_PLAYER,
    enemies: spots.map((e) => ({ position: e.at, type: e.type, health: e.health, maxHealth: e.maxHealth, intent: RING[e.intent] ?? 'idle' })),
  });

  // Intents.
  for (const e of spots) {
    const c = hexToScreen(view, e.at);
    if (e.intent === 'attack' && e.damage) drawBadge(ctx, c, s, String(e.damage), 'rgb(176,58,46)');
    if (e.intent === 'wait') drawBadge(ctx, c, s, '…', 'rgb(176,120,52)');
    if (e.intent === 'roar') drawBadge(ctx, c, s, '!', 'rgb(176,120,52)');
    if (e.intent === 'guard' || e.intent === 'ward') drawShield(ctx, c, s);
  }

  // Whom the current choice offers.
  const offered = spots.filter((e) => frame.targets.includes(e.id));
  if (offered.length) {
    ctx.beginPath();
    for (const e of offered) tracePoly(ctx, hexToScreen(view, e.at), s * 0.84);
    ctx.fillStyle = 'rgba(232,200,128,0.16)';
    ctx.fill();
    ctx.lineWidth = Math.max(2, s * 0.08);
    ctx.strokeStyle = 'rgba(232,200,128,0.95)';
    ctx.stroke();
  }
}
