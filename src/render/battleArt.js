/**
 * The battle scene's arena (G08): the radius-3 hex area drawn with the same
 * hex and terrain renderer as the world map (gridRenderer.js drawGrid),
 * fitted to the canvas at a fixed zoom, with the player, the enemies
 * (enemyArt.js: health bars and intent rings) and the scene's own marks:
 *  - the arena edge (a faint dashed rim on open edge hexes: where you can
 *    flee from);
 *  - each enemy's intent: an arrow to the hex it will close in to, a dashed
 *    red line along a charge, a badge with the damage of an attack or
 *    charge, a small shield for a guard;
 *  - the hexes the current choice offers (a gold rim), and hover.
 * Reads state only.
 */
import { hexCorners, hexKey } from '../world/hex.js';
import { fitView, hexToScreen } from './gridView.js';
import { drawGrid } from './gridRenderer.js';

/** Largest arena hex size (CSS px): the arena never grows beyond this on big screens. */
export const ARENA_MAX_HEX = 46;

/** Enemy intents (systems/battle.js) as the enemy art's rings. */
const RING = Object.freeze({ attack: 'attack', charge: 'charge', move: 'approach', defend: 'defend' });

/** The view that fits the arena `tiles` (`[{ q, r }]`) into a width × height canvas. */
export const arenaView = (tiles, width, height) => fitView(tiles, width, height, { margin: 10, maxSize: ARENA_MAX_HEX });

function tracePoly(ctx, c, r) {
  const pts = hexCorners(c.x, c.y, r);
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < 6; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
}

function drawArrow(ctx, a, b, s, colour) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const from = { x: a.x + ux * s * 0.5, y: a.y + uy * s * 0.5 };
  const to = { x: b.x - ux * s * 0.35, y: b.y - uy * s * 0.35 };
  const head = s * 0.28;
  ctx.lineCap = 'round';
  for (const [w, col] of [[Math.max(3, s * 0.14), 'rgba(12,16,14,0.55)'], [Math.max(1.5, s * 0.07), colour]]) {
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.moveTo(to.x - ux * head - uy * head * 0.7, to.y - uy * head + ux * head * 0.7);
    ctx.lineTo(to.x, to.y);
    ctx.lineTo(to.x - ux * head + uy * head * 0.7, to.y - uy * head - ux * head * 0.7);
    ctx.lineWidth = w;
    ctx.strokeStyle = col;
    ctx.stroke();
  }
}

function drawBadge(ctx, c, s, text, fill) {
  const r = Math.max(7, s * 0.26);
  const x = c.x + s * 0.55;
  const y = c.y - s * 0.55;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(12,16,14,0.8)';
  ctx.stroke();
  ctx.font = `600 ${Math.round(r * 1.2)}px system-ui, -apple-system, "Segoe UI", sans-serif`;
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
 *   tiles: Array<{ q: number, r: number, terrain: string, open: boolean, edge: boolean }>,
 *   tileAt: (h: object) => object, sanctuary: object | null,
 *   player: { q: number, r: number },
 *   enemies: Array<{ at: object, type: string, health: number, maxHealth: number, intent: string | null,
 *     intentTo?: object | null, damage?: number | null, block?: number | null }>,
 *   choices: Array<{ q: number, r: number }>, hovered: { q: number, r: number } | null }} frame
 */
export function drawBattle(ctx, frame) {
  const { width, height, view, tiles } = frame;
  const keys = new Set(tiles.map(hexKey));
  const s = view.size;
  drawGrid(ctx, {
    width, height, view,
    cells: tiles.map((t) => ({ q: t.q, r: t.r })),
    has: (h) => keys.has(hexKey(h)),
    tileAt: frame.tileAt,
    sanctuary: frame.sanctuary && keys.has(hexKey(frame.sanctuary)) ? frame.sanctuary : null,
    ui: { hovered: frame.hovered, selected: null, showCoords: false },
    player: frame.player,
    enemies: frame.enemies.map((e) => ({ position: e.at, type: e.type, health: e.health, maxHealth: e.maxHealth, intent: RING[e.intent] ?? 'idle' })),
  });

  // The arena edge: where you can flee from.
  ctx.beginPath();
  for (const t of tiles) if (t.edge && t.open) tracePoly(ctx, hexToScreen(view, t), s * 0.9);
  ctx.setLineDash([Math.max(2, s * 0.1), Math.max(2, s * 0.12)]);
  ctx.lineWidth = Math.max(1, s * 0.04);
  ctx.strokeStyle = 'rgba(236,230,212,0.32)';
  ctx.stroke();
  ctx.setLineDash([]);

  // Intents.
  for (const e of frame.enemies) {
    const c = hexToScreen(view, e.at);
    if (e.intent === 'move' && e.intentTo) drawArrow(ctx, c, hexToScreen(view, e.intentTo), s, 'rgba(226,160,82,0.95)');
    if (e.intent === 'charge' && e.intentTo) {
      const to = hexToScreen(view, e.intentTo);
      ctx.beginPath();
      ctx.moveTo(c.x, c.y);
      ctx.lineTo(to.x, to.y);
      ctx.setLineDash([Math.max(3, s * 0.16), Math.max(3, s * 0.12)]);
      ctx.lineWidth = Math.max(2, s * 0.08);
      ctx.strokeStyle = 'rgba(222,92,78,0.9)';
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if ((e.intent === 'attack' || e.intent === 'charge') && e.damage) drawBadge(ctx, c, s, String(e.damage), 'rgb(176,58,46)');
    if (e.intent === 'defend') drawShield(ctx, c, s);
  }

  // What the current choice offers.
  if (frame.choices.length) {
    ctx.beginPath();
    for (const h of frame.choices) tracePoly(ctx, hexToScreen(view, h), s * 0.84);
    ctx.fillStyle = 'rgba(232,200,128,0.16)';
    ctx.fill();
    ctx.lineWidth = Math.max(2, s * 0.08);
    ctx.strokeStyle = 'rgba(232,200,128,0.95)';
    ctx.stroke();
  }
}
