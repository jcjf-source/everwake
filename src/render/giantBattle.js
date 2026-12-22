/**
 * The view from the wanderer's boots. Both figures still stand in their
 * battle slots, so a surge, fall or swing moves in the same space as before.
 * Frame the two sets of feet, then fit the taller silhouette between the
 * controls and the top of the picture. The camera starts above the room.
 */
import { hexToPixel, hexesInRange } from '../world/hex.js';
import { BASE_HEX_SIZE as B } from './camera.js';
import { createTiltView, project, terrainHeight } from './tiltView.js';
import { ENEMY_MODEL_TOP } from './figurePlace.js';
import { encounterArt } from './enemyArt.js';
import { WARDEN } from './wardenStage.js';
import { keeperMark } from '../systems/keepers.js';

export const chamberTiles = hexesInRange({ q: 1, r: 0 }, 7);
export const chamberFloor = h => ({ ...h, terrain: 'ruinFloor', elevation: 0.42 });
const floorHeight = () => terrainHeight('ruinFloor');
/** The two outer columns above the controls are free on a phone held sideways. */
export const sidePlates = (width, height) => width >= 550 && height <= 540 && width > height;
const mix = (from, to, k) => from + (to - from) * k;
function ease(a, b, t) {
  const u = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return u * u * (3 - 2 * u);
}

export function giantView(base, player, foe, enemy, top, foot, drop = 1, company = [], near = 0) {
  const { type, pose } = enemy;
  const warden = type === WARDEN;
  const hall = keeperMark(type);
  const captain=encounterArt(type)?.captain;
  if (!warden && !hall && !captain) return base;
  const { width, height } = base;
  const group = company.length > 0;
  const sides = !group && sidePlates(width, height);
  const phone = width <= 630 && !sides;
  const heightAt = warden ? base.heightAt : floorHeight;
  const a = hexToPixel(player, B), b = hexToPixel(foe, B);
  const angle = warden ? -Math.PI / 4 : phone ? -0.907 : -0.673;
  const distance = warden ? 9.5 : phone ? 11.5 : 10.7;
  const span = (b.x - a.x) * Math.cos(angle) - (b.y - a.y) * Math.sin(angle);
  // A hunter may have followed, or a relic may have called up a second giant.
  // Keep the first enemy on its plinth and pan across the whole formation.
  const across = company.reduce((far, at) => {
    const p = hexToPixel(at, B);
    return Math.max(far, (p.x - a.x) * Math.cos(angle) - (p.y - a.y) * Math.sin(angle));
  }, span);
  const fraction = group ? (phone ? 0.715 : 0.53) : sides ? 0.213 : phone ? 0.376 : warden ? 0.243 : 0.319;
  const zoom = Math.min(width * fraction / across, Math.max(72, height * 0.264) / B);
  const offset = group ? (span - across) / 2 + 0.04 * width / zoom : (sides ? 0 : phone ? -0.014 : 0.041) * width / zoom;
  const cam = {
    x: (a.x + b.x) / 2 - offset * Math.cos(angle),
    y: (a.y + b.y) / 2 + offset * Math.sin(angle),
    angle, zoom,
    squash: (heightAt(player) / B + (warden ? 0.473 : 0.159)) / distance,
    perspective: distance * B * zoom / Math.max(height, 320),
  };
  const frame = (camera, line) => {
    const v = createTiltView(camera, width, height, heightAt);
    v.cy += line - project(v, a.x, a.y, heightAt(player)).y;
    return v;
  };
  const low = frame(cam, foot);
  const you = project(low, a.x, a.y, heightAt(player));
  const it = project(low, b.x, b.y, heightAt(foe));
  const room = Math.max(57, it.y - top);
  const fit = hall === 'thorn' ? 0.93 : warden ? 0.938 : 0.971;
  const maxHeight = group ? 1.02 / Math.min(3, company.length + 1) : hall === 'thorn' ? 0.566 : 0.672;
  const figH = Math.min(room * fit, width * maxHeight);
  const playerH = Math.max(17, figH / (warden ? 6.15 : 5.36));
  const rise = warden || captain ? 0 : phone ? 0.083 : 0.176;
  const hero = playerH / (1.12 * low.size * you.s);
  const scale = figH / ((ENEMY_MODEL_TOP[type] ?? encounterArt(type).top) * low.size * it.s * (1 - rise));

  // A raised slab or hammer needs headroom. Pull the camera back, leaving
  // the characters the same size relative to each other and to the hall.
  const lifted = ['windUp', 'attack', 'heavy'].includes(pose);
  const pull = lifted && hall === 'stone' ? (phone ? 0.75 : 0.79) : lifted && hall === 'iron' ? 0.75 : 1;
  const pitch = ease(0.035, 0.83, drop);
  const push = ease(0, 1, drop);
  // Once the controls leave, follow the Warden as it goes down on one knee.
  const line = mix(height * 0.76, mix(foot, height * 0.78, near), pitch);
  const turn = warden ? -0.261 : hall === 'stone' ? 0.173 : -0.427;
  const view = drop === 1 && pull === 1 && !near ? low : frame({
    ...cam, zoom: zoom * mix(warden ? 0.611 : 0.495, pull, push) * (1 + 0.24 * near),
    angle: angle + (1 - pitch) * turn, squash: mix(warden ? 0.441 : 0.412, cam.squash, pitch),
  }, line);
  if (hall) view.lens = { foot: line, convergence: rise * pitch / figH };
  view.giant = {
    type, hall, warden, hero, scale, top, foot: line, angle, drop, sides, group,
    figH: figH * pull, playerH: playerH * pull, at: hexToPixel(foe, 1),
  };
  return view;
}

/** Keep the architecture fixed while the eye moves past it. */
export function chamberBackdrop(view, ground) {
  const { hall, at, angle } = view.giant;
  const figures = [];
  const ca = Math.cos(angle), sa = Math.sin(angle);
  const add = (key, x, y, z, scale, extra = {}) => figures.push({
    key, x: at.x + ca * x + sa * z, z: at.y - sa * x + ca * z,
    y: ground + y, turn: angle, veil: 0, lit: 1, bright: 1, ghost: false, scale, ...extra,
  });
  const size = view.width < 630 ? 1.89 : 1.68;
  const center = view.width < 630 ? -0.53 : -0.359;
  const tint = [0.361, 0.385, 0.449];
  add(`hall:${hall}:inside`, center, -size * 0.319, -0.481, size, { tint: [0.595, 0.608, 0.67] });
  for (let i = -4; i <= 3; i++) {
    const x = i * 3.56;
    add(hall === 'stone' ? 'ruinsAshlarWall' : 'ruinsCloisterArcade', x, -0.69, -6.577, 3.6, { sy: 1.71, tint });
    add('ruinsAshlarPillar', x + 0.8, -0.71, -6.065, 2.71, { sy: 1.94, tint });
  }
  const color = hall === 'stone' ? 0xfcca85 : hall === 'thorn' ? 0xe1ac71 : 0xff802f;
  for (const side of [-1, 1]) {
    add('ruinBrazier', center + side * 3.821, -0.183, -2.19, 2.158, { light: { color, power: 4.96, y: 1.71, reach: 5.6 } });
  }
  return { figures, clearings: [] };
}

export function dressGiants(figures, giant) {
  const { hero, scale, hall, drop } = giant;
  for (const f of figures) {
    const player = f.key === 'player';
    if (!player && f.key !== giant.type) {
      f.scale = hero * 1.2;
      continue;
    }
    f.scale = player ? hero : scale;
    f.bright *= player ? 1.376 : hall === 'thorn' ? 1.626 : 1.157;
    if (player || !hall) continue;
    if (hall === 'thorn') f.turn += 0.52;
    if (drop < 1) {
      const k = ease(0.22, 0.77, drop);
      f.stance = mix(hall === 'stone' ? -0.71 : 0, f.stance ?? 0, k);
      f.snap = true;
    }
  }
}

/** The silhouette extends far above the ground hit area at this angle. */
export function onGiant(view, foot, x, y) {
  const { hall, figH } = view.giant;
  const reach = Math.max(32, figH * (hall === 'thorn' ? 0.53 : 0.43));
  return Math.abs(x - foot.x) <= reach && y >= foot.y - figH * 1.22 && y <= foot.y + 14;
}

export function shadeChamber(ctx, { width, height, giant }) {
  const y = giant.foot;
  const floor = ctx.createLinearGradient(0, y - 2, 0, y + height * 0.285);
  floor.addColorStop(0, 'rgba(10,12,17,0)');
  floor.addColorStop(0.31, 'rgba(10,12,17,0.68)');
  floor.addColorStop(0.82, 'rgba(10,12,17,0.975)');
  floor.addColorStop(1, '#0a0c11');
  ctx.fillStyle = floor;
  ctx.fillRect(0, y - 2, width, height);
  const edge = ctx.createRadialGradient(width * 0.538, y * 0.51, width * 0.109, width * 0.5, y * 0.51, width * 0.584);
  edge.addColorStop(0, 'rgba(0,0,0,0)');
  edge.addColorStop(1, 'rgba(0,0,0,0.49)');
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, width, height);
}
