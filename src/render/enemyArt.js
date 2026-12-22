/**
 * Procedural art for enemies: one silhouette per archetype (a lean grey
 * wolf, a heavy brown boar with pale tusks, a bone-white skeleton, a coiled
 * adder, a flock of crows, a bear, a glowing wisp, a warden husk behind its
 * shield), a health
 * bar above it, and an intent ring around its hex:
 *  - amber: hunting you (approach), red: about to strike (attack / charge),
 *    dashed grey: heading back; blue: guarding (battle scenes, G08); none
 *    while it has not noticed you.
 * Below a 14px hex an enemy is a type-coloured token with its ring; below
 * 4px nothing is drawn. Reads state only.
 *
 * Enemies are mobile entities: the caller passes only those on visible hexes
 * (mapMemory.canSee with kind 'mobile').
 */
import { hexCorners } from '../world/hex.js';
import { hexToScreen } from './gridView.js';
import { hexPolygon } from './tiltView.js';

/** Smallest on-screen hex size at which enemies are drawn at all. */
export const ENEMY_MIN_SIZE = 4;

// Opt-in encounter art. These come and go with the campaign module,
// leaving the first land independent of the shoreline models.
const guests=new Map();
export const supplyEnemyArt=(key,art)=>guests.set(key,art);
export const encounterArt=key=>guests.get(key);

/** Body colour per archetype (also the zoomed-out token colour). */
export const ENEMY_COLOURS = Object.freeze({
  wolf: 'rgb(132,140,146)',
  boar: 'rgb(116,82,58)',
  skeleton: 'rgb(222,214,192)',
  hound: 'rgb(58,44,48)', // W10
  adder: 'rgb(122,138,84)',
  crows: 'rgb(42,44,54)',
  bear: 'rgb(84,62,48)',
  wisp: 'rgb(214,226,196)',
  husk: 'rgb(118,128,124)',
  stairWarden: 'rgb(108,124,116)',
  // The keepers of the stair's seals: husks, each in its own colour (iron, stone, briar green).
  ironKeeper: 'rgb(96,104,116)',
  stoneKeeper: 'rgb(150,146,134)',
  thornKeeper: 'rgb(92,120,84)',
  // The countries' beasts and their lords (data/enemies/countryTypes.js).
  rustantler: 'rgb(158,84,44)',
  mirelurk: 'rgb(88,102,62)',
  wight: 'rgb(168,178,186)',
  cinderling: 'rgb(214,98,48)',
  rimewolf: 'rgb(206,226,238)',
  gloamcap: 'rgb(142,112,196)',
  greymane: 'rgb(176,180,182)',
  redHart: 'rgb(206,72,38)',
  oldSallow: 'rgb(104,112,66)',
  barrowKing: 'rgb(196,176,112)',
  kilnheart: 'rgb(232,112,44)',
  oldWinter: 'rgb(222,236,246)',
  paleMoth: 'rgb(214,206,248)',
});

const INTENT_RING = Object.freeze({
  approach: { colour: 'rgba(226,160,82,0.95)', dash: false },
  charge: { colour: 'rgba(222,92,78,0.98)', dash: false },
  attack: { colour: 'rgba(222,92,78,0.98)', dash: false },
  return: { colour: 'rgba(170,176,170,0.7)', dash: true },
  /** Battle scenes (G08): guarding this turn. */
  defend: { colour: 'rgba(120,166,206,0.95)', dash: false },
});

const OUTLINE = 'rgb(20,24,22)';

/** Below this hex size an enemy is a token; from it, a figure (in 3D where there is WebGL: figurePlace.js). */
export const ENEMY_FIGURE_SIZE = 14;

/**
 * @param {Array<{ position: {q:number,r:number}, type: string, health: number, maxHealth: number,
 *   intent: 'idle' | 'approach' | 'charge' | 'attack' | 'return' | 'defend', elite?: string | null }>} enemies
 *   (`elite`: its rank, 'elite' or 'champion', data/elites.js: a gold ring round it and a gold gem over it,
 *   whatever it is doing; a champion has two rings and a crown)
 * @param {{ bodies?: boolean, bars?: boolean, barLift?: ((type: string) => number) | null }} [opts]
 *   `bodies: false` when the figures are drawn in 3D: only the rings, health bars and (below
 *   ENEMY_FIGURE_SIZE) tokens are drawn; `barLift` then gives how high (hex sizes) a figure's
 *   bar stands over its hex, above the model. `bars: false` leaves the bars out (the battle
 *   scene has its own).
 */
export function drawEnemies(ctx, view, enemies, { bodies = true, bars = true, barLift = null } = {}) {
  const s = view.size;
  if (enemies.length === 0 || s < ENEMY_MIN_SIZE) return;
  for (const e of enemies) {
    let c = hexToScreen(view, e.position);
    // One that walks (`e.motion`, render/enemyWalk.js) is drawn on its way, its bar with it; its rings lie on the hex it is going to.
    if (e.motion) {
      const a = hexToScreen(view, e.motion.from);
      const b = hexToScreen(view, e.motion.to);
      c = { x: a.x + (b.x - a.x) * e.motion.k, y: a.y + (b.y - a.y) * e.motion.k };
    }
    // Round a 3D figure, the ring lies on the ground (its slab's top); round a drawn one it stands up as the figure does.
    const flat = !bodies && view.kind === 'tilt' ? hexPolygon(view, e.position, view.heightAt(e.position), 0.82) : null;
    if (e.elite) drawEliteRing(ctx, c, s, !bodies && view.kind === 'tilt' ? hexPolygon(view, e.position, view.heightAt(e.position), 0.97) : null);
    if (e.elite === 'champion') drawEliteRing(ctx, c, s, !bodies && view.kind === 'tilt' ? hexPolygon(view, e.position, view.heightAt(e.position), 1.12) : hexCorners(c.x, c.y, s * 1.12));
    drawIntentRing(ctx, c, s, e.intent, flat);
    if (s < ENEMY_FIGURE_SIZE) drawToken(ctx, c, s, e.type);
    else if (!bodies) { /* the 3D figure stands here */ }
    else if (guests.has(e.type)) guests.get(e.type).draw(ctx,c,s);
    else if (e.type === 'wolf') drawWolf(ctx, c, s);
    else if (e.type === 'hound') drawHound(ctx, c, s);
    else if (e.type === 'boar') drawBoar(ctx, c, s);
    else if (e.type === 'adder') drawAdder(ctx, c, s);
    else if (e.type === 'crows') drawCrows(ctx, c, s);
    else if (e.type === 'bear') drawBear(ctx, c, s);
    else if (e.type === 'wisp') drawWisp(ctx, c, s);
    else if (e.type === 'husk') drawHusk(ctx, c, s);
    else if (e.type === 'stairWarden') drawHusk(ctx, { x: c.x, y: c.y - s * 0.16 }, s * 1.5, ENEMY_COLOURS.stairWarden);
    else if (e.type === 'ironKeeper' || e.type === 'stoneKeeper' || e.type === 'thornKeeper') drawHusk(ctx, { x: c.x, y: c.y - s * 0.05 }, s * 1.1, ENEMY_COLOURS[e.type]);
    else drawSkeleton(ctx, c, s);
    const lift = !bodies && barLift && s >= ENEMY_FIGURE_SIZE ? barLift(e.type) : 0.66;
    if (bars && s >= 10) drawHealthBar(ctx, c, s, e.health / e.maxHealth, lift);
    // Over its health bar; a battle scene has no bars here, and says it on the plate.
    if (e.elite === 'champion' && bars) drawCrown(ctx, c.x, c.y - s * (s >= 10 ? lift + 0.24 : 0.78), Math.max(4, s * 0.19));
    else if (e.elite && bars) drawEliteGem(ctx, c.x, c.y - s * (s >= 10 ? lift + 0.2 : 0.74), Math.max(3, s * 0.13));
  }
}

const ELITE_GOLD = 'rgb(240,178,62)';

/** An elite's ring: gold, outside the intent ring, there whether or not it has noticed you. `pts` as for drawIntentRing. */
function drawEliteRing(ctx, c, s, pts = null) {
  pts ??= hexCorners(c.x, c.y, s * 0.97);
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < 6; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.lineWidth = Math.max(3, s * 0.12);
  ctx.strokeStyle = 'rgba(12,16,14,0.55)';
  ctx.stroke();
  ctx.lineWidth = Math.max(1.5, s * 0.06);
  ctx.strokeStyle = ELITE_GOLD;
  ctx.stroke();
  ctx.fillStyle = 'rgba(240,178,62,0.1)';
  ctx.fill();
}

/** A champion's crown: three gold points on a band, of half-width `r` about (x, y), over its health bar. */
function drawCrown(ctx, x, y, r) {
  ctx.beginPath();
  ctx.moveTo(x - r, y + r * 0.55);
  ctx.lineTo(x - r, y - r * 0.45);
  ctx.lineTo(x - r * 0.5, y + r * 0.05);
  ctx.lineTo(x, y - r * 0.75);
  ctx.lineTo(x + r * 0.5, y + r * 0.05);
  ctx.lineTo(x + r, y - r * 0.45);
  ctx.lineTo(x + r, y + r * 0.55);
  ctx.closePath();
  ctx.fillStyle = ELITE_GOLD;
  ctx.fill();
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(1, r * 0.2);
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();
  ctx.fillStyle = 'rgb(196,62,48)';
  ctx.beginPath();
  ctx.arc(x, y + r * 0.2, r * 0.17, 0, Math.PI * 2);
  ctx.fill();
}

/** An elite's gem: a gold diamond of half-height `r` at (x, y), over its health bar. */
function drawEliteGem(ctx, x, y, r) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r * 0.78, y);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r * 0.78, y);
  ctx.closePath();
  ctx.fillStyle = ELITE_GOLD;
  ctx.fill();
  ctx.lineWidth = Math.max(1, r * 0.28);
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x, y - r * 0.55);
  ctx.lineTo(x + r * 0.34, y - r * 0.05);
  ctx.lineTo(x - r * 0.1, y - r * 0.05);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255,244,210,0.85)';
  ctx.fill();
}

/** `pts`: the ring's corners when it lies on the ground (a 3D figure); else a hexagon round the hex's centre. */
function drawIntentRing(ctx, c, s, intent, pts = null) {
  const ring = INTENT_RING[intent];
  if (!ring) return;
  pts ??= hexCorners(c.x, c.y, s * 0.82);
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < 6; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.setLineDash(ring.dash ? [Math.max(2, s * 0.12), Math.max(2, s * 0.12)] : []);
  ctx.lineWidth = Math.max(3, s * 0.13);
  ctx.strokeStyle = 'rgba(12,16,14,0.5)';
  ctx.stroke();
  ctx.lineWidth = Math.max(1.5, s * 0.07);
  ctx.strokeStyle = ring.colour;
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawToken(ctx, c, s, type) {
  const r = Math.max(2.5, s * 0.38);
  ctx.beginPath();
  if (type === 'wolf' || type === 'hound' || type === 'adder' || type === 'crows') { // wedge
    ctx.moveTo(c.x, c.y - r);
    ctx.lineTo(c.x + r, c.y + r * 0.8);
    ctx.lineTo(c.x - r, c.y + r * 0.8);
    ctx.closePath();
  } else if (type === 'boar' || type === 'bear') { // block
    ctx.rect(c.x - r, c.y - r * 0.75, r * 2, r * 1.5);
  } else { // diamond
    ctx.moveTo(c.x, c.y - r);
    ctx.lineTo(c.x + r * 0.8, c.y);
    ctx.lineTo(c.x, c.y + r);
    ctx.lineTo(c.x - r * 0.8, c.y);
    ctx.closePath();
  }
  ctx.fillStyle = ENEMY_COLOURS[type] ?? guests.get(type)?.colour ?? '#dcc19c';
  ctx.fill();
  ctx.lineWidth = Math.max(1, s * 0.1);
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();
}

function shadow(ctx, x, y, w) {
  ctx.beginPath();
  ctx.ellipse(x, y, w, w * 0.28, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(8,10,9,0.45)';
  ctx.fill();
}

function finish(ctx, s, fill) {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = Math.max(1, s * 0.045);
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();
}

/** A lean wolf in profile facing left: long body, raised pointed ears, low tail. */
function drawWolf(ctx, c, s, colour = ENEMY_COLOURS.wolf) {
  const u = s * 0.5;
  const base = c.y + u * 0.55;
  shadow(ctx, c.x, base, u * 0.75);
  ctx.beginPath();
  ctx.moveTo(c.x - u * 0.82, c.y - u * 0.1); // snout
  ctx.lineTo(c.x - u * 0.52, c.y - u * 0.34);
  ctx.lineTo(c.x - u * 0.46, c.y - u * 0.66); // ear
  ctx.lineTo(c.x - u * 0.32, c.y - u * 0.36);
  ctx.quadraticCurveTo(c.x, c.y - u * 0.38, c.x + u * 0.5, c.y - u * 0.26); // back
  ctx.lineTo(c.x + u * 0.92, c.y - u * 0.02); // tail
  ctx.lineTo(c.x + u * 0.56, c.y + u * 0.02);
  ctx.lineTo(c.x + u * 0.5, base); // hind leg
  ctx.lineTo(c.x + u * 0.34, base);
  ctx.lineTo(c.x + u * 0.3, c.y + u * 0.16);
  ctx.lineTo(c.x - u * 0.24, c.y + u * 0.16);
  ctx.lineTo(c.x - u * 0.3, base); // fore leg
  ctx.lineTo(c.x - u * 0.46, base);
  ctx.lineTo(c.x - u * 0.44, c.y + u * 0.02);
  ctx.lineTo(c.x - u * 0.62, c.y - u * 0.02);
  ctx.closePath();
  finish(ctx, s, colour);
  // Eye.
  ctx.beginPath();
  ctx.arc(c.x - u * 0.5, c.y - u * 0.24, Math.max(0.8, u * 0.05), 0, Math.PI * 2);
  ctx.fillStyle = 'rgb(236,206,120)';
  ctx.fill();
}

/** W10: the Hound: a wolf's shape, bigger and darker, with burning eyes and a ridge of raised hackles. */
function drawHound(ctx, c, s) {
  const big = s * 1.22;
  drawWolf(ctx, c, big, ENEMY_COLOURS.hound);
  const u = big * 0.5;
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const x = c.x - u * 0.28 + i * u * 0.18;
    ctx.moveTo(x, c.y - u * 0.34);
    ctx.lineTo(x + u * 0.06, c.y - u * 0.52);
    ctx.lineTo(x + u * 0.12, c.y - u * 0.32);
  }
  ctx.fillStyle = 'rgb(30,22,24)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(c.x - u * 0.5, c.y - u * 0.24, Math.max(1.2, u * 0.08), 0, Math.PI * 2);
  ctx.fillStyle = 'rgb(236,92,60)';
  ctx.fill();
}

/** A heavy boar facing left: humped back, short legs, pale tusks. */
function drawBoar(ctx, c, s) {
  const u = s * 0.5;
  const base = c.y + u * 0.55;
  shadow(ctx, c.x, base, u * 0.8);
  ctx.beginPath();
  ctx.moveTo(c.x - u * 0.84, c.y + u * 0.06); // snout
  ctx.lineTo(c.x - u * 0.8, c.y - u * 0.18);
  ctx.quadraticCurveTo(c.x - u * 0.4, c.y - u * 0.7, c.x + u * 0.1, c.y - u * 0.56); // hump
  ctx.quadraticCurveTo(c.x + u * 0.7, c.y - u * 0.5, c.x + u * 0.78, c.y);
  ctx.lineTo(c.x + u * 0.66, c.y + u * 0.28);
  ctx.lineTo(c.x + u * 0.6, base);
  ctx.lineTo(c.x + u * 0.38, base);
  ctx.lineTo(c.x + u * 0.36, c.y + u * 0.3);
  ctx.lineTo(c.x - u * 0.3, c.y + u * 0.3);
  ctx.lineTo(c.x - u * 0.34, base);
  ctx.lineTo(c.x - u * 0.56, base);
  ctx.lineTo(c.x - u * 0.56, c.y + u * 0.2);
  ctx.closePath();
  finish(ctx, s, ENEMY_COLOURS.boar);
  // Bristles along the back.
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const x = c.x - u * 0.34 + i * u * 0.2;
    const y = c.y - u * 0.56 + Math.abs(i - 1.3) * u * 0.06;
    ctx.moveTo(x, y);
    ctx.lineTo(x + u * 0.06, y - u * 0.14);
  }
  ctx.lineWidth = Math.max(1, s * 0.04);
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();
  // Tusk.
  ctx.beginPath();
  ctx.moveTo(c.x - u * 0.7, c.y + u * 0.04);
  ctx.quadraticCurveTo(c.x - u * 0.86, c.y - u * 0.1, c.x - u * 0.74, c.y - u * 0.3);
  ctx.lineWidth = Math.max(1.2, s * 0.06);
  ctx.strokeStyle = 'rgb(238,230,208)';
  ctx.stroke();
}

/** A standing skeleton: skull with dark sockets, ribcage, thin limbs. */
function drawSkeleton(ctx, c, s) {
  const u = s * 0.5;
  const base = c.y + u * 0.62;
  shadow(ctx, c.x, base, u * 0.5);
  const bone = ENEMY_COLOURS.skeleton;
  // Limbs and spine.
  ctx.beginPath();
  ctx.moveTo(c.x, c.y - u * 0.34);
  ctx.lineTo(c.x, c.y + u * 0.2);
  ctx.moveTo(c.x, c.y + u * 0.2);
  ctx.lineTo(c.x - u * 0.2, base);
  ctx.moveTo(c.x, c.y + u * 0.2);
  ctx.lineTo(c.x + u * 0.2, base);
  ctx.moveTo(c.x - u * 0.34, c.y - u * 0.26);
  ctx.lineTo(c.x - u * 0.44, c.y + u * 0.2);
  ctx.moveTo(c.x + u * 0.34, c.y - u * 0.26);
  ctx.lineTo(c.x + u * 0.5, c.y + u * 0.12);
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(2.5, s * 0.11);
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();
  ctx.lineWidth = Math.max(1.2, s * 0.06);
  ctx.strokeStyle = bone;
  ctx.stroke();
  // Ribcage.
  ctx.beginPath();
  ctx.ellipse(c.x, c.y - u * 0.1, u * 0.3, u * 0.24, 0, 0, Math.PI * 2);
  finish(ctx, s, bone);
  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const y = c.y - u * 0.2 + i * u * 0.1;
    ctx.moveTo(c.x - u * 0.2, y);
    ctx.lineTo(c.x + u * 0.2, y);
  }
  ctx.lineWidth = Math.max(0.8, s * 0.03);
  ctx.strokeStyle = 'rgb(60,58,52)';
  ctx.stroke();
  // Skull.
  ctx.beginPath();
  ctx.arc(c.x, c.y - u * 0.56, u * 0.22, 0, Math.PI * 2);
  finish(ctx, s, bone);
  ctx.beginPath();
  ctx.arc(c.x - u * 0.08, c.y - u * 0.58, u * 0.06, 0, Math.PI * 2);
  ctx.arc(c.x + u * 0.08, c.y - u * 0.58, u * 0.06, 0, Math.PI * 2);
  ctx.fillStyle = 'rgb(30,22,20)';
  ctx.fill();
}

/** A coiled adder: two loops of body and a raised head facing left. */
function drawAdder(ctx, c, s) {
  const u = s * 0.5;
  const base = c.y + u * 0.5;
  shadow(ctx, c.x, base, u * 0.6);
  const body = () => {
    ctx.beginPath();
    ctx.ellipse(c.x + u * 0.08, c.y + u * 0.3, u * 0.5, u * 0.2, 0, 0, Math.PI * 2);
    ctx.moveTo(c.x + u * 0.36, c.y + u * 0.12);
    ctx.ellipse(c.x + u * 0.04, c.y + u * 0.12, u * 0.32, u * 0.14, 0, 0, Math.PI * 2);
    ctx.moveTo(c.x - u * 0.2, c.y + u * 0.08);
    ctx.quadraticCurveTo(c.x - u * 0.06, c.y - u * 0.4, c.x - u * 0.42, c.y - u * 0.44);
  };
  ctx.lineCap = 'round';
  body();
  ctx.lineWidth = Math.max(3, s * 0.15);
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();
  body();
  ctx.lineWidth = Math.max(1.6, s * 0.09);
  ctx.strokeStyle = ENEMY_COLOURS.adder;
  ctx.stroke();
  // Head.
  ctx.beginPath();
  ctx.ellipse(c.x - u * 0.5, c.y - u * 0.44, u * 0.16, u * 0.1, -0.2, 0, Math.PI * 2);
  finish(ctx, s, ENEMY_COLOURS.adder);
  ctx.beginPath();
  ctx.arc(c.x - u * 0.54, c.y - u * 0.47, Math.max(0.7, u * 0.04), 0, Math.PI * 2);
  ctx.fillStyle = 'rgb(236,206,120)';
  ctx.fill();
}

/** One crow in flight at (x, y): a body and two swept wings. */
function crow(ctx, x, y, w) {
  ctx.moveTo(x - w, y - w * 0.3);
  ctx.quadraticCurveTo(x - w * 0.4, y - w * 0.55, x, y);
  ctx.quadraticCurveTo(x + w * 0.4, y - w * 0.55, x + w, y - w * 0.3);
  ctx.quadraticCurveTo(x + w * 0.4, y - w * 0.1, x, y + w * 0.32);
  ctx.quadraticCurveTo(x - w * 0.4, y - w * 0.1, x - w, y - w * 0.3);
  ctx.closePath();
}

/** A flock of crows: four dark birds wheeling over the hex. */
function drawCrows(ctx, c, s) {
  const u = s * 0.5;
  shadow(ctx, c.x, c.y + u * 0.55, u * 0.6);
  ctx.beginPath();
  crow(ctx, c.x - u * 0.34, c.y - u * 0.26, u * 0.3);
  crow(ctx, c.x + u * 0.3, c.y - u * 0.4, u * 0.26);
  crow(ctx, c.x + u * 0.1, c.y + u * 0.08, u * 0.34);
  crow(ctx, c.x - u * 0.4, c.y + u * 0.28, u * 0.22);
  finish(ctx, s, ENEMY_COLOURS.crows);
}

/** A bear on all fours facing left: a high shoulder, a heavy head held low, round ears. */
function drawBear(ctx, c, s) {
  const u = s * 0.56;
  const base = c.y + u * 0.52;
  shadow(ctx, c.x, base, u * 0.85);
  ctx.beginPath();
  ctx.moveTo(c.x - u * 0.9, c.y + u * 0.02); // nose
  ctx.lineTo(c.x - u * 0.78, c.y - u * 0.2);
  ctx.quadraticCurveTo(c.x - u * 0.6, c.y - u * 0.42, c.x - u * 0.44, c.y - u * 0.36); // brow
  ctx.quadraticCurveTo(c.x - u * 0.2, c.y - u * 0.78, c.x + u * 0.14, c.y - u * 0.6); // shoulder
  ctx.quadraticCurveTo(c.x + u * 0.8, c.y - u * 0.5, c.x + u * 0.84, c.y + u * 0.04); // rump
  ctx.lineTo(c.x + u * 0.74, base);
  ctx.lineTo(c.x + u * 0.46, base);
  ctx.lineTo(c.x + u * 0.42, c.y + u * 0.26);
  ctx.lineTo(c.x - u * 0.22, c.y + u * 0.26);
  ctx.lineTo(c.x - u * 0.26, base);
  ctx.lineTo(c.x - u * 0.56, base);
  ctx.lineTo(c.x - u * 0.58, c.y + u * 0.2);
  ctx.closePath();
  finish(ctx, s, ENEMY_COLOURS.bear);
  // Ear and eye.
  ctx.beginPath();
  ctx.arc(c.x - u * 0.46, c.y - u * 0.4, u * 0.1, 0, Math.PI * 2);
  finish(ctx, s, ENEMY_COLOURS.bear);
  ctx.beginPath();
  ctx.arc(c.x - u * 0.66, c.y - u * 0.16, Math.max(0.8, u * 0.045), 0, Math.PI * 2);
  ctx.fillStyle = 'rgb(20,16,14)';
  ctx.fill();
}

/** A wisp: a pale core in a soft glow, with a thin tail curling down. */
function drawWisp(ctx, c, s) {
  const u = s * 0.5;
  const y = c.y - u * 0.12;
  const glow = ctx.createRadialGradient(c.x, y, 0, c.x, y, u * 0.8);
  glow.addColorStop(0, 'rgba(226,240,206,0.7)');
  glow.addColorStop(1, 'rgba(226,240,206,0)');
  ctx.beginPath();
  ctx.arc(c.x, y, u * 0.8, 0, Math.PI * 2);
  ctx.fillStyle = glow;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(c.x - u * 0.2, y + u * 0.1);
  ctx.quadraticCurveTo(c.x - u * 0.1, y + u * 0.5, c.x + u * 0.12, y + u * 0.72);
  ctx.quadraticCurveTo(c.x + u * 0.06, y + u * 0.4, c.x + u * 0.2, y + u * 0.1);
  ctx.closePath();
  finish(ctx, s, ENEMY_COLOURS.wisp);
  ctx.beginPath();
  ctx.arc(c.x, y, u * 0.26, 0, Math.PI * 2);
  finish(ctx, s, 'rgb(244,250,232)');
}

/** A warden husk: a hunched figure in a hooded mail coat, behind a tall shield. */
function drawHusk(ctx, c, s, coat = ENEMY_COLOURS.husk) {
  const u = s * 0.5;
  const base = c.y + u * 0.62;
  shadow(ctx, c.x, base, u * 0.6);
  // The coat.
  ctx.beginPath();
  ctx.moveTo(c.x - u * 0.1, c.y - u * 0.7);
  ctx.quadraticCurveTo(c.x + u * 0.34, c.y - u * 0.66, c.x + u * 0.36, c.y - u * 0.2);
  ctx.lineTo(c.x + u * 0.46, base);
  ctx.lineTo(c.x - u * 0.3, base);
  ctx.lineTo(c.x - u * 0.34, c.y - u * 0.3);
  ctx.quadraticCurveTo(c.x - u * 0.36, c.y - u * 0.62, c.x - u * 0.1, c.y - u * 0.7);
  ctx.closePath();
  finish(ctx, s, coat);
  // The dark of the hood.
  ctx.beginPath();
  ctx.ellipse(c.x - u * 0.06, c.y - u * 0.4, u * 0.16, u * 0.18, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgb(22,26,26)';
  ctx.fill();
  // The shield, held to the left.
  ctx.beginPath();
  ctx.moveTo(c.x - u * 0.62, c.y - u * 0.24);
  ctx.lineTo(c.x - u * 0.14, c.y - u * 0.24);
  ctx.lineTo(c.x - u * 0.14, c.y + u * 0.2);
  ctx.quadraticCurveTo(c.x - u * 0.2, c.y + u * 0.5, c.x - u * 0.38, c.y + u * 0.6);
  ctx.quadraticCurveTo(c.x - u * 0.56, c.y + u * 0.5, c.x - u * 0.62, c.y + u * 0.2);
  ctx.closePath();
  finish(ctx, s, 'rgb(86,98,104)');
  ctx.beginPath();
  ctx.moveTo(c.x - u * 0.38, c.y - u * 0.16);
  ctx.lineTo(c.x - u * 0.38, c.y + u * 0.46);
  ctx.lineWidth = Math.max(0.8, s * 0.03);
  ctx.strokeStyle = 'rgb(168,150,96)';
  ctx.stroke();
}

/** A slim bar above the figure: dark track, muted red fill. */
/** `lift`: how far above the hex's centre the bar stands, in hex sizes. */
function drawHealthBar(ctx, c, s, fraction, lift = 0.66) {
  const w = s * 0.8;
  const h = Math.max(2, s * 0.08);
  const x = c.x - w / 2;
  const y = c.y - s * lift;
  ctx.fillStyle = 'rgba(12,16,14,0.8)';
  ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = 'rgb(196,84,70)';
  ctx.fillRect(x, y, w * Math.max(0, Math.min(1, fraction)), h);
}
