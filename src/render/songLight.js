/**
 * Light on the singing grounds. Shared ink for the field and the sky,
 * the moving air above an encounter, and the brief light of a song.
 */
import { hexToScreen } from './gridView.js';
import { POI_GLYPH_SIZE } from './poiArt.js';
import { SONG_COUNTRIES } from '../data/wildsongs.js';
import { SONG_MARKS } from './songMarks.js';

const TAU = Math.PI * 2;
export const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
const paths = new Map();
export const ink = '#101621';
export const white = '#fffaf0';
export const squash = (v) => v.squash ?? 1;

/** The ground ring and its moving ripple share the same opening. */
export function wonderGap(w, s, gl) {
  return gl && w.known && !w.standing && !w.done && s >= POI_GLYPH_SIZE ? 1.15 * s : 0;
}

export function ring(ctx, x, y, r, flat, colour, width, fill = null, rearGap = 0) {
  ctx.beginPath();
  // The overlay has no depth buffer. Leave the back of the ground ring
  // open where it would otherwise cut across a standing model.
  const start = rearGap ? -Math.acos(Math.min(1, rearGap / r)) : 0;
  ctx.ellipse(x, y, r, r * flat, 0, start, rearGap ? Math.PI - start : TAU);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (width) { ctx.lineWidth = width; ctx.strokeStyle = colour; ctx.stroke(); }
}

export function shape(ctx, pts, colour, width = 0, stroke = ink) {
  ctx.beginPath();
  for (const [x, y] of pts) ctx.lineTo(x, y);
  ctx.closePath();
  if (colour) { ctx.fillStyle = colour; ctx.fill(); }
  if (width) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
}

export function glow(ctx, x, y, r, colour, strength = 1) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, colour);
  g.addColorStop(1, colour + '00');
  ctx.save();
  ctx.globalAlpha *= strength;
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  ctx.restore();
}

export function spark(ctx, x, y, r, colour = white) {
  const d = r * 0.24;
  shape(ctx, [[x, y - 1.5 * r], [x + d, y - d], [x + r, y], [x + d, y + d], [x, y + 1.5 * r], [x - d, y + d], [x - r, y], [x - d, y - d]], colour);
}

export function glyph(ctx, x, y, r, mark) {
  if (!paths.has(mark.path)) paths.set(mark.path, new Path2D(mark.path));
  ctx.save();
  ctx.translate(x - r, y - r);
  ctx.scale(r / 24, r / 24);
  ctx.strokeStyle = mark.light;
  ctx.lineWidth = clamp(38 / r, 1.8, 3.7);
  ctx.stroke(paths.get(mark.path));
  ctx.restore();
}

export function seal(ctx, x, y, r, mark) {
  glow(ctx, x, y, r * 2, mark.light, 0.58);
  ring(ctx, x, y, r + 1.6, 1, ink, 1.7, ink);
  ring(ctx, x, y, r, 1, mark.light, 1.3, mark.shade + '3c');
  glyph(ctx, x, y, r * 0.9, mark);
}

/** Is the landmark close enough to need atmosphere on the sky canvas? */
export function inPicture(view, at, width, height) {
  const c = hexToScreen(view, at);
  const pad = view.size * 3.8;
  return c.x > -pad && c.x < width + pad && c.y > -pad && c.y < height + pad;
}

/** A curtain of light behind the winter arch. Layered ribbons travel
 * independently. Offset waves, rather than alpha flashes, move the fold. */
function aurora(ctx, c, s, t) {
  ctx.save();
  ctx.translate(c.x, c.y - s * 1.2);
  ctx.scale(s, s);
  for (let i = 0; i < 2; i++) {
    const g = ctx.createLinearGradient(0, -4.4, 0, 0.1);
    const col = i ? '#96fbd8' : '#8cb6ff';
    g.addColorStop(0, col + '00');
    g.addColorStop(0.65, col + '77');
    g.addColorStop(1, col + '0a');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-4.5, -4.4);
    for (let j = 0; j <= 70; j++) {
      const x = (j / 70 - 0.5) * 9;
      const y = -0.99 + Math.cos(x * 1.43 + t * 0.39 + i * 1.7) * 0.47 + Math.sin(x * 0.9 - t * 0.55) * 0.48 - (x * x) * 0.12;
      const edge = clamp((Math.abs(x) - 3) / 1.5, 0, 1);
      ctx.lineTo(x, (y - i * 0.25) * (1 - edge) - 4.4 * edge);
    }
    ctx.lineTo(4.5, -4.4);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** Sky layer only while a living wonder is on screen or a song in effect.
 * A still version sits on the map for players who reduce motion. */
export function drawWonderAir(ctx, view, scene, width, height, t, gl = false) {
  if (!scene) return;
  const s = view.size;
  const flat = squash(view);
  ctx.save();
  for (const w of scene.grounds) {
    if (!w.known || w.done || !inPicture(view, w.at, width, height)) continue;
    const c = hexToScreen(view, w.at);
    const { light, shade } = w.mark;
    if (w.country === 'palereach') aurora(ctx, c, s, t);
    const anchor = w.hind ? hexToScreen(view, w.hind) : c;
    const rate = w.panes ? 0.57 : 0.27;
    const span = w.active ? 1.3 : 2.4;
    const count = s < 16 ? 8 : w.active ? 16 : 32;
    for (let i = 0; i < count; i++) {
      const a = i * 2.4 + t * (i % 2 ? 0.29 : -0.32);
      const u = (i * 0.618 + t * rate) % 1;
      const width = span * (0.5 + 0.07 * (i % 7)) * (1 - u * 0.42);
      const x = anchor.x + Math.cos(a) * width * s;
      const y = anchor.y + (Math.sin(a) * width * flat - u * (span + 0.7)) * s;
      const r = clamp(s * 0.087, 1.8, 4.3) * Math.sin(u * Math.PI);
      if (r < 0.54) continue;
      glow(ctx, x, y, r * 3.3, i % 2 ? light : shade, 0.48);
      if (i % 3 === 0) spark(ctx, x, y, r, light);
      else ring(ctx, x, y, r * 0.58, 1, null, 0, light);
    }
    if (!w.active) {
      const a = (t * 0.24 + 0.32) % 1;
      ctx.globalAlpha = (1 - a) * 0.79;
      ring(ctx, c.x, c.y, (1.28 + 1.36 * a) * s, flat, light, 1.4, null, wonderGap(w, s, gl));
      ctx.globalAlpha = 1;
    }
  }
  if (scene.effects.length) {
    const c = hexToScreen(view, scene.player);
    scene.effects.forEach((country, i) => {
      const a = i * 2.42 + t * 1.42;
      const x = c.x + Math.cos(a) * s * 0.67;
      const y = c.y + (Math.sin(a) * 0.32 - 0.57) * s;
      glow(ctx, x, y, 0.38 * s, SONG_MARKS[country].light, 0.55);
      spark(ctx, x, y, s * 0.115, SONG_MARKS[country].light);
    });
  }
  ctx.restore();
}

/** Each voice brings a little of its own country with it, wherever
 * it is sung. The larger display belongs to the answering ground. */
function flourish(ctx, country, c, s, flat, p, a, light) {
  if (country === 'palereach') aurora(ctx, c, s, p * 4);
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.scale(s, s);
  if (country === 'gloamwood') {
    // Roots fork and open buds as their tips cross the ground.
    ctx.scale(1, flat);
    for (let i = 0; i < 9; i++) {
      ctx.rotate(TAU / 9);
      const d = a * (3.8 + i % 3 * 0.6);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(d * 0.42, 0.7, d * 0.68, -1.05, d, -0.35);
      ctx.strokeStyle = '#a7f49ac9';
      ctx.lineWidth = 0.052;
      ctx.stroke();
      for (const side of [-1, 1]) {
        const tip = [d, side * 0.52 * a - 0.35];
        shape(ctx, [[d * 0.78, -0.44 * a], [d * 0.95, tip[1] - side * 0.34], tip], light);
      }
      glow(ctx, d, -0.35, 0.52, light, 0.78);
      spark(ctx, d, -0.35, 0.17 * a);
    }
  } else if (country === 'barrowdowns') {
    // The buried company raises its swords in salute.
    for (let i = 0; i < 7; i++) {
      const theta = i * TAU / 7 + p * 0.32;
      const y = Math.sin(theta) * flat * 2.6;
      const lift = clamp(p * 5 - (i % 3) * 0.3, 0, 1);
      ctx.save();
      ctx.translate(Math.cos(theta) * 2.6 * a, y * a);
      ctx.scale(a, lift);
      ctx.rotate(0.22 * Math.cos(theta));
      glow(ctx, 0, -0.8, 1.3, '#ceb1ff', 0.64);
      shape(ctx, [[-0.12, -0.53], [-0.08, -1.6], [0, -1.87], [0.08, -1.6], [0.12, -0.53]], '#b5acdcd9', 0.038, white);
      shape(ctx, [[0, -0.53], [0, -1.87], [0.09, -0.53]], white);
      shape(ctx, [[-0.41, -0.58], [0, -0.65], [0.41, -0.58], [0.06, -0.44], [0, 0], [-0.06, -0.44]], '#ffde8a', 0.03);
      spark(ctx, 0, -1.8, 0.14, light);
      ctx.restore();
    }
  } else if (country === 'ashlands') {
    // A shower of star fragments. The tail shortens at impact.
    for (let i = 0; i < 14; i++) {
      const theta = i * 2.4;
      const fall = clamp(p * 2.1 - (i % 6) * 0.14, 0, 1);
      const height = (1 - fall * fall) * 5.8;
      const x = Math.cos(theta) * (2.4 + i % 3) + height * 0.56;
      const y = Math.sin(theta) * flat * 3.2 - height;
      shape(ctx, [[x - 0.11, y], [x + height * 0.54, y - height], [x + 0.12, y]], '#ff894898');
      glow(ctx, x, y, 0.72, '#ff793c', 0.94);
      spark(ctx, x, y, fall === 1 ? 0.23 * (1 - p) : 0.16, '#ffecca');
    }
  } else if (country === 'drownmoor') {
    for (let i = 0; i < 22; i++) {
      const theta = i * 2.4;
      const u = (i * 0.38 + p) % 1;
      const x = Math.cos(theta) * (2 + i % 3) * a + 0.17 * Math.sin(11 * u);
      const y = Math.sin(theta) * flat * 3.2 * a - u * 3;
      const r = Math.sin(Math.PI * u) * (0.09 + (i % 3) * 0.075);
      ring(ctx, x, y, r, 1, light, 0.025, '#38998a57');
      ring(ctx, x - r * 0.32, y - r * 0.42, r * 0.21, 0.74, null, 0, white);
    }
  } else if (country === 'emberwood') {
    for (let i = 0; i < 24; i++) {
      const theta = i * 2.4 + 2.2 * p;
      ctx.save();
      ctx.translate(Math.cos(theta) * (2 + i % 3) * a, Math.sin(theta) * flat * 2.7 * a - (i % 5) * p);
      ctx.rotate(theta + p * (5 + i % 4));
      ctx.scale(0.66 * Math.sin(theta * 2), 1);
      shape(ctx, [[0, -0.32], [0.19, 0.06], [0, 0.28], [-0.22, 0.11]], i % 2 ? '#ff9146' : light);
      shape(ctx, [[0, -0.32], [0.19, 0.06], [0, 0.28]], '#ffda7c');
      ctx.restore();
    }
  }
  ctx.restore();
}

/** A call drifts in from the singer's bearing. An answer lifts its
 * device over the clearing and throws a wave back out through the trees. */
export function drawSongWave(ctx, view, fx, p) {
  const mark = SONG_MARKS[fx.country];
  const c = hexToScreen(view, fx.at);
  const s = Math.max(18, view.size);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (fx.from) {
    const singer = hexToScreen(view, fx.from);
    const dx = singer.x - c.x;
    const dy = singer.y - c.y;
    const length = Math.hypot(dx, dy) || 1;
    const distance = Math.min(length, s * 9);
    for (let i = 0; i < 32; i++) {
      const a = clamp(p * 1.33 - i / 100, 0, 1);
      if (!a || a === 1) continue;
      const along = distance * (1 - a);
      const across = Math.sin(a * 9 + i * 0.17) * (s * 0.57 + i * 0.33);
      const x = c.x + (dx * along - dy * across) / length;
      const y = c.y - s * 0.63 + (dy * along + dx * across) / length;
      const size = (1 - i / 40) * Math.sin(a * Math.PI) * 5;
      glow(ctx, x, y, 4 * size, mark.light, 0.24);
      spark(ctx, x, y, size, mark.light);
    }
  } else {
    const a = 1 - (1 - p) ** 3;
    const spread = fx.learned ? 5.7 : 3.4;
    ctx.globalAlpha = Math.min(1, p * 12, (1 - p) * 2.4);
    for (let i = 0; i < 3; i++) {
      const r = s * (a * spread - i * 0.19);
      if (r > 1) ring(ctx, c.x, c.y, r, squash(view), i === 0 ? white : mark.light + 'b8', i === 0 ? 2 : 1);
    }
    flourish(ctx, fx.country, c, s * (fx.learned ? 1.15 : 0.83), squash(view), p, a, mark.light);
    for (let i = 0; i < (fx.learned ? 28 : 14); i++) {
      const theta = i * 2.4 + a * 0.41;
      const r = s * a * (1 + (i % 9) * spread * 0.1);
      const x = c.x + r * Math.cos(theta);
      const y = c.y + r * Math.sin(theta) * squash(view) - s * p * (1 + (i % 5) * 0.84);
      const size = s * (0.06 + 0.05 * (i % 3)) * (1 - 0.6 * p);
      glow(ctx, x, y, size * 3, mark.light, 0.43);
      if (fx.country === 'palereach' && i % 3 === 0) glyph(ctx, x, y, size * 2.1, mark);
      else spark(ctx, x, y, size, i % 2 ? white : mark.light);
    }
    const y = c.y - s * (1.35 + 1.62 * a);
    glow(ctx, c.x, y, s * 2.4, mark.light, 0.4);
    if (fx.choir) {
      // Six voices take their places, then go out across the land.
      for (const [i, id] of SONG_COUNTRIES.entries()) {
        const turn = TAU * i / SONG_COUNTRIES.length + p * 1.56;
        const d = s * (a * 3.24 + Math.max(0, p - 0.73) * 8);
        const x = c.x + d * Math.cos(turn);
        const y = c.y - s * 0.44 + d * Math.sin(turn) * 0.86;
        seal(ctx, x, y, s * 0.63, SONG_MARKS[id]);
      }
    } else {
      seal(ctx, c.x, y, Math.max(8, s * (fx.learned ? 0.96 : 0.58) * a), mark);
    }
  }
  ctx.restore();
}
