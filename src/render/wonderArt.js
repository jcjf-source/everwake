/**
 * A second reading of the land. Every playable mark is projected from
 * its real hex, including on steep ground or a turned map. Silhouettes
 * and broken/solid lines carry the same information as colour. Everything
 * needed to play is here in a still frame. The bells also have buttons.
 */
import { hexCorners, hexEquals, hexNeighbors } from '../world/hex.js';
import { hexToScreen } from './gridView.js';
import { hexPolygon } from './tiltView.js';
import { POI_GLYPH_SIZE } from './poiArt.js';
import { SONG_MARKS } from './songMarks.js';
import { clamp, ink, white, squash, ring, shape, glow, spark, glyph, seal, inPicture, wonderGap } from './songLight.js';

export { drawWonderAir } from './songLight.js';

const TAU = Math.PI * 2;

/** A high cliff may cover a low hex in the normal terrain picker.
 * The playable marks are painted above that cliff, so give the middle
 * of each mark its own hit area. The usual step rules still apply. */
export function wonderStepHit(view, w, point) {
  if (!w || w.bells || w.teeth) return null;
  const steps = w.panes ? w.panes.map((p) => p.at) : hexNeighbors(w.at);
  let nearest = null;
  let best = view.size * 0.73;
  for (const h of [w.at, ...steps]) {
    const p = hexToScreen(view, h);
    const d = Math.hypot(point.x - p.x, (point.y - p.y) / squash(view));
    if (d < best) { best = d; nearest = h; }
  }
  return nearest;
}

function pad(ctx, view, at, colour, edge, scale = 0.89, width = 2) {
  const { x, y } = hexToScreen(view, at);
  const pts = view.kind === 'tilt' ? hexPolygon(view, at, view.heightAt(at), scale) : hexCorners(x, y, view.size * scale);
  const poly = pts.map((p) => [p.x, p.y]);
  shape(ctx, poly, colour, width + 2.7, '#11151ace');
  shape(ctx, poly, null, width, edge);
  return poly;
}

function trail(ctx, view, steps, colour, thick = 1.7, dash = []) {
  ctx.save();
  ctx.beginPath();
  for (const h of steps) {
    const p = hexToScreen(view, h);
    ctx.lineTo(p.x, p.y);
  }
  ctx.lineWidth = thick + 2;
  ctx.strokeStyle = '#060c17bf';
  ctx.stroke();
  ctx.setLineDash(dash);
  ctx.lineWidth = thick;
  ctx.strokeStyle = colour;
  ctx.stroke();
  ctx.restore();
}

function antlers(ctx, view, w, player, model, leap, silver = false) {
  const s = view.size;
  const p = hexToScreen(view, w.next);
  const deer = hexToScreen(view, w.hind);
  const on = hexEquals(w.next, player);
  const light = silver ? '#baebff' : w.mark.light;
  const crossing = w.mateNext && hexEquals(w.next, w.mateNext);
  trail(ctx, view, [w.hind, w.next], light, 2.5, [1.2, 6]);
  const from = leap ? hexToScreen(view, silver ? leap.mateFrom : leap.from) : deer;
  const k = leap?.k ?? 1;
  const x = from.x + (deer.x - from.x) * k;
  const y = from.y + (deer.y - from.y) * k;
  const up = s * (leap?.lift ?? 0);
  if (!model && (leap || !hexEquals(w.hind, player))) seal(ctx, x, y - up - 0.3 * s, clamp(s * 0.54, 11, 24), { ...w.mark, light });
  ring(ctx, x, y, s * 0.56 - up * 0.12, squash(view), white + 'ce', 1.5);
  if (leap) {
    for (let i = 1; i <= 8; i++) {
      const t = Math.max(0, k - i * 0.048);
      const dx = (from.x - deer.x) * (k - t);
      const dy = (from.y - deer.y) * (k - t) - s * (0.16 + leap.hop * 3 * t * (1 - t));
      spark(ctx, x + dx, y + dy, (9 - i) * s * 0.011, light);
    }
  }
  // On a turned map the next print can fall just behind her antlers.
  const fill = silver ? '#204666' : '#693504';
  if (!silver || !crossing) pad(ctx, view, w.next, on ? null : fill + (model ? '70' : 'de'), light, 0.93, 2.4);
  if (silver && crossing) ring(ctx, p.x, p.y, s * 0.71, squash(view), white, 2.3);
  glow(ctx, p.x, p.y, s * 1.12, silver ? light : '#ffbe25', 0.45);
  if (!on) {
    ctx.save();
    const lift = model && deer.y > p.y && Math.abs(deer.x - p.x) < s * 0.95 ? 0.29 * s : 0;
    ctx.translate(p.x + (crossing ? s * (silver ? 0.28 : -0.28) : 0), p.y - lift);
    ctx.scale(s * (crossing ? 0.025 : 0.038), s * (crossing ? 0.025 : 0.038));
    ctx.rotate(silver ? -0.37 : 0.37);
    for (const t of [-1, 1]) {
      ctx.save();
      ctx.scale(t, 1);
      shape(ctx, [[1, -10], [5, -7.5], [9, 0], [9, 4.5], [4.5, 7], [1.4, 5]], silver ? light : '#ffef9c', 1, white);
      ring(ctx, 6, 10, 1.35, 1.4, null, 0, light);
      ctx.restore();
    }
    ctx.restore();
  }
}

/** The jaw is the countdown. Each pull brings another ridge of its
 * skull up through the pool and draws the fangs closer to the player. */
function jaws(ctx, view, w, c, model) {
  const s = view.size;
  const flat = squash(view);
  const danger = w.bite > 0;
  const light = danger ? '#ff9870' : w.mark.light;
  const jaw = 0.68 + w.teeth * 0.4;
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.scale(s, s * flat);
  const pool = ctx.createRadialGradient(0, 0, 0, 0, 0, 3.12);
  pool.addColorStop(0, '#081c2a19');
  pool.addColorStop(0.5, '#062131b3');
  pool.addColorStop(1, '#12818700');
  ring(ctx, 0, 0, 3.12, 1, null, 0, pool);
  for (let j = 1; j <= w.teeth; j++) ring(ctx, 0, 0, 0.68 + j * 0.4, 1, light + '84', 1.3 / s);
  const hide = ctx.createRadialGradient(0, 0, jaw, 0, 0, 2.68);
  hide.addColorStop(0, danger ? '#651f23' : '#08111f');
  hide.addColorStop(0.26, '#0d1b25');
  hide.addColorStop(0.79, '#194548');
  hide.addColorStop(1, '#238a80a8');
  ctx.beginPath();
  ctx.arc(0, 0, jaw, Math.PI, 0, true);
  ctx.bezierCurveTo(jaw + 0.05, -0.36, 2.48, -0.49, 2.58, 0.13);
  ctx.bezierCurveTo(2.5, 1.4, 1.6, 2.48, 0, 2.66);
  ctx.bezierCurveTo(-1.6, 2.48, -2.5, 1.4, -2.58, 0.13);
  ctx.bezierCurveTo(-2.48, -0.49, -jaw - 0.05, -0.36, -jaw, 0);
  ctx.closePath();
  ctx.fillStyle = hide;
  ctx.fill();
  ctx.lineWidth = 1.2 / s;
  ctx.strokeStyle = light;
  ctx.stroke();
  // Wet armour, dorsal spines, and two eyes just above the water.
  for (let i = -6; i <= 6; i++) {
    ctx.save();
    ctx.rotate(i * 0.211);
    const end = i % 2 ? 2.74 : 2.98;
    shape(ctx, [[-0.24, 2.26], [0, end], [0.24, 2.26], [0, 2.05]], '#0e2a33', 0.022, '#6bc0ad');
    shape(ctx, [[0, end], [0.24, 2.26], [0, 2.05]], '#376461');
    if (w.teeth < 3) shape(ctx, [[-0.17, 1.94], [0, 2.36], [0.17, 1.94], [0, 1.78]], '#112e38', 0.022, '#39777b');
    ctx.restore();
  }
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    ctx.translate(jaw + 0.29, 0.18);
    shape(ctx, [[-0.29, 0], [0.02, -0.46], [0.86, -1], [0.38, -0.01], [0.1, 0.47]], '#1f4947', 0.03, light);
    shape(ctx, [[-0.29, 0], [0.86, -1], [0.25, -0.1], [0.1, 0.47]], '#0a2028');
    glow(ctx, 0, 0.13, 0.63, danger ? '#ed441b' : '#ffa533', 0.86);
    ctx.rotate(-0.62);
    ring(ctx, 0, 0.07, 0.25, 0.59, ink, 0.05, danger ? '#ff702a' : '#ffcc5e');
    ring(ctx, 0, 0.07, 0.043, 3.4, null, 0, ink);
    ring(ctx, -0.08, 0.03, 0.04, 0.73, null, 0, white);
    ctx.restore();
  }
  for (let j = -7; j <= 7; j++) {
    ctx.save();
    ctx.rotate(j * 0.195);
    ctx.translate(0, jaw + 0.11);
    const length = Math.abs(j) === 5 ? 0.82 : j % 2 ? 0.51 : 0.36;
    const t = jaw * 0.084;
    const tip = [Math.sign(j) * -0.12, -length];
    shape(ctx, [[-t, 0], [-t * 0.81, -0.17], tip, [t, -0.12], [t, 0]], white, 0.045);
    shape(ctx, [[0, 0], tip, [t, -0.12], [t, 0]], danger ? '#fda15e' : '#8ec5c8');
    ctx.restore();
  }
  ctx.setLineDash([0.44, 0.38, 0.15, 1.24, 0.82, 0.24]);
  ring(ctx, 0, 0.08, 2.83, 1, '#9ce3d8b3', 1.2 / s);
  ring(ctx, 0, 0.08, 3.13, 1, '#8de4dc66', 1 / s);
  ctx.restore();
  if (!model) {
    const chains = w.right != null ? [w.raised, w.right] : [w.raised];
    chains.forEach((raised, i) => {
      const x = c.x + s * (i === 0 ? -1.07 : 1.07);
      const y = c.y - s * (0.68 + 0.92 * raised);
      for (let k = 0; k < 5; k++) ring(ctx, x, y - (0.5 + k * 0.11) * s, (k % 2 ? 0.03 : 0.06) * s, 1.8, '#cfac79', 1.5);
      seal(ctx, x, y, clamp(s * 0.54, 10, 26), w.mark);
    });
  }
}

/** Above the pillars, away from the step targets, their three chimes. */
export function bellPoints(view, at) {
  const c = hexToScreen(view, at);
  const s = view.size;
  return [0, 1, 2].map((note) => ({
    note, x: c.x + (note - 1) * s * 1.45, y: c.y - (note === 1 ? 2.58 : 1.72) * s,
    r: clamp(s * 0.36, 7, 19),
  }));
}

export function bellHit(view, at, p) {
  const hit = bellPoints(view, at).find((b) => Math.hypot(b.x - p.x, b.y - p.y) <= Math.max(12, b.r * 1.45));
  return hit?.note ?? null;
}

function bells(ctx, view, w) {
  // Each stone receives one spark for the last note it returned.
  const lights = ['#ffda77', '#87d9ff', '#f4c6ff'];
  for (const { note: i, x, y, r } of bellPoints(view, w.at)) {
    const note = w.bells.slice(0, w.rung).lastIndexOf(i);
    if (note >= 0) glow(ctx, x, y, r * 2.5, lights[i], 0.9);
    ring(ctx, x, y, r * 1.35, 1, note < 0 ? '#877b99' : lights[i], 1.6, '#141426e6');
    if (i === 0) {
      ring(ctx, x, y, r * 0.56, 1, null, 0, lights[i]);
      for (let j = 0; j < 8; j++) ring(ctx, x + Math.cos(j * TAU / 8) * r * 0.88, y + Math.sin(j * TAU / 8) * r * 0.88, r * 0.11, 1, null, 0, lights[i]);
    } else if (i === 1) {
      ring(ctx, x, y, r * 0.9, 1, null, 0, lights[i]);
      ring(ctx, x + r * 0.37, y - r * 0.18, r * 0.79, 1, null, 0, '#171627');
    } else spark(ctx, x, y, r * 0.8, lights[i]);
  }
}

function glass(ctx, view, w, player) {
  const s = view.size;
  for (const { at, lit, spark: source } of w.panes) {
    const { x, y } = hexToScreen(view, at);
    const on = hexEquals(at, player);
    const edge = w.broken ? '#938d91' : lit ? '#fff5b9' : '#ff9154';
    const pts = pad(ctx, view, at, on ? null : lit ? '#fa6527d9' : '#20182de6', edge, 0.91, 1.9);
    if (on) continue;
    for (let j = 0; j < 6; j += 2) {
      const centre = [x + s * 0.14, y - s * 0.1];
      shape(ctx, [centre, pts[j], pts[j + 1]], lit ? '#ffc34d85' : '#9897ce52');
      shape(ctx, [centre, pts[j], [x, y + s * 0.12]], edge + '72');
    }
    if (source) {
      glow(ctx, x, y, 1.38 * s, '#ffd36f', 0.93);
      ring(ctx, x, y, s * 0.56, squash(view), white, 1.6);
      spark(ctx, x, y, s * 0.46);
    } else if (lit) {
      glow(ctx, x, y, 1.04 * s, '#ffbf47', 0.5);
      spark(ctx, x, y, s * 0.25);
    }
  }
  if (w.home) {
    const p = hexToScreen(view, w.at);
    ring(ctx, p.x, p.y, s * 0.9, squash(view), white, 3);
    glow(ctx, p.x, p.y, s * 1.4, '#ffbf47', 0.7);
  }
}

function footprints(ctx, view, w, player) {
  const s = view.size;
  const { light } = w.mark;
  if (w.trail.length > 1) trail(ctx, view, w.trail, white, 2.1, [3, 6]);
  for (const h of w.seals) {
    const { x, y } = hexToScreen(view, h);
    const on = hexEquals(player, h) || hexEquals(w.twin, h) || (w.elder && hexEquals(w.elder, h));
    pad(ctx, view, h, on ? null : '#133554dc', light, 0.9, 2);
    if (!on) glyph(ctx, x, y, s * 0.55, w.mark);
    else ring(ctx, x, y, 0.6 * s, squash(view), white, 1.5);
  }
  if (w.next) {
    const { x, y } = hexToScreen(view, w.next);
    ctx.setLineDash([3, 4]);
    ring(ctx, x, y, s * 0.69, squash(view), white, 1.8);
    ctx.setLineDash([]);
  }
  // The second traveller is translucent. Set it beside the player if
  // they stop in the same place so that both silhouettes remain legible.
  for (const at of [w.twin, w.elder].filter(Boolean)) {
    const older = at === w.elder;
    const p = hexToScreen(view, at);
    const share = hexEquals(player, at) || (older && hexEquals(w.twin, at));
    const x = p.x + (share ? s * (older ? -0.6 : 0.6) : 0);
    glow(ctx, x, p.y - s * 0.45, s, older ? '#baa6ff' : light, 0.68);
    ctx.save();
    ctx.translate(x, p.y);
    if (older ? w.waking : w.forming) ctx.globalAlpha *= 0.68;
    ctx.scale(s, s);
    shape(ctx, [[-0.32, 0], [-0.23, -0.47], [-0.175, -0.78], [-0.07, -0.95], [0.09, -0.98], [0.27, -0.64], [0.21, -0.49], [0.32, -0.11], [0.1, 0.03], [-0.11, -0.1]], older ? '#ad9fffbf' : '#a0e6ffbe', 0.045, white);
    shape(ctx, [[-0.11, -0.6], [0.035, -0.84], [0.16, -0.61], [0.04, -0.5]], '#235471');
    ctx.restore();
  }
  if (w.arrival) {
    const p = hexToScreen(view, w.arrival.at);
    const x = p.x + 0.59 * s;
    const y = p.y - 0.46 * s;
    const r = clamp(s * 0.28, 9, 15);
    glow(ctx, x, y, r * 2, light, 0.72);
    ring(ctx, x, y, r, 1, white, 1.3, '#164269');
    ctx.save();
    ctx.font = `bold ${r * 1.31}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = white;
    ctx.fillText(String(w.arrival.beats), x, y + 0.5);
    ctx.restore();
  }
}

function caps(ctx, view, w, player) {
  const s = view.size;
  const points = w.caps.map((b) => b.at);
  if (w.crossed) {
    for (let i = 0; i < 3; i++) trail(ctx, view, [points[i], points[i + 3]], '#f8ef8e', 2, [4, 4]);
  } else trail(ctx, view, [...points, points[0]], '#b0e58e', 2.4);
  for (const { at, lit } of w.caps) {
    const { x, y } = hexToScreen(view, at);
    const edge = lit ? '#e9ffa5' : '#c499f2';
    if (lit) glow(ctx, x, y, s * 1.3, w.mark.light, 0.64);
    ring(ctx, x, y, s * 0.75, squash(view), '#0e1723', 4.2);
    const on = hexEquals(player, at);
    if (!lit) ctx.setLineDash([3, 3]);
    ring(ctx, x, y, s * 0.75, squash(view), edge, 2, on ? null : lit ? '#334d31ea' : '#191532ee');
    ctx.setLineDash([]);
    ctx.save();
    ctx.translate(x + (on ? 0.47 * s : 0), y + 0.09 * s);
    const k = on ? s * 0.62 : s;
    ctx.scale(k, k);
    shape(ctx, [[-0.105, -0.1], [-0.15, 0.21], [0.13, 0.21], [0.08, -0.1]], lit ? '#ffefb9' : '#826795', 0.04);
    shape(ctx, [[-0.46, -0.06], [-0.3, -0.3], [-0.12, -0.46], [0.14, -0.47], [0.34, -0.32], [0.48, -0.055], [0.26, 0.03], [-0.28, 0.02]], lit ? '#98df6d' : '#563d73', 0.052, edge);
    if (lit) {
      spark(ctx, 0, -0.21, 0.142);
      spark(ctx, 0.27, -0.56, 0.09);
    } else {
      ring(ctx, 0, -0.21, 0.11, 1, edge, 0.047);
    }
    ctx.restore();
  }
}

export function drawWonderGrounds(ctx, view, scene, { width, height, gl = false, hind = null }) {
  if (!scene) return false;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const s = view.size;
  const flat = squash(view);
  let alive = !!scene.effects.length;
  for (const w of scene.grounds) {
    if (!inPicture(view, w.at, width, height)) continue;
    const c = hexToScreen(view, w.at);
    const model = gl && w.known && s >= POI_GLYPH_SIZE;
    const { light } = w.mark;
    if (!w.done && w.known) alive = true;
    if (!w.active) {
      const extent = w.done ? 0.61 : w.known ? 1.27 : 0.63;
      const r = Math.max(7, s * extent);
      const gap = wonderGap(w, s, gl);
      ring(ctx, c.x, c.y, r, flat, '#1618289f', 3.6, null, gap);
      ring(ctx, c.x, c.y, r, flat, w.done ? '#b9ead7' : light, 1.5, null, gap);
      if (!w.done) {
        for (let i = 0; i < (gap ? 4 : 6); i++) spark(ctx, c.x + r * Math.cos(i * TAU / 6), c.y + r * flat * Math.sin(i * TAU / 6), clamp(s * 0.13, 1.5, 5), light);
      }
      const big = w.known && !model;
      const radius = clamp(s * (big ? 0.74 : 0.43), 10, big ? 38 : 21);
      // Leave the chain, antlers and crown visible even at the minimum badge size.
      const lift = model ? s * (w.standing ? 2.23 : 3.32) + radius : w.standing ? 1.85 * s : 0.78 * s;
      if (!w.done) {
        if (!model) {
          const shaft = ctx.createLinearGradient(c.x, c.y - s * 3, c.x, c.y);
          shaft.addColorStop(0, light + '00');
          shaft.addColorStop(1, light + 'bf');
          ctx.fillStyle = shaft;
          ctx.fillRect(c.x - 1.6, c.y - s * 3, 3.2, s * 3);
        }
        seal(ctx, c.x, c.y - lift, radius, w.mark);
      } else if (!w.standing) {
        const y = c.y - s * (model ? 1.56 : 0.44);
        ring(ctx, c.x, y, 9, 1, '#ade4d9', 1.4, ink);
        shape(ctx, [[c.x - 5, y + 1], [c.x, y - 4], [c.x + 5, y + 1], [c.x, y - 1]], '#bbf2e2');
        spark(ctx, c.x, y + 3, 1.7, white);
      }
      continue;
    }

    if (!w.standing) {
      ring(ctx, c.x, c.y, s * 0.68, flat, light, 2.1);
      if (w.hind) {
        // A clearing, distinct from both the running hinds and their prints.
        ring(ctx, c.x, c.y, s * 0.5, flat, white, 1.4, '#38231588');
        for (let i = 0; i < 6; i++) {
          const a = TAU * i / 6;
          spark(ctx, c.x + s * 0.5 * Math.cos(a), c.y + s * 0.5 * flat * Math.sin(a), s * 0.09, light);
        }
      } else if (!model) seal(ctx, c.x, c.y, clamp(s * 0.44, 8, 20), w.mark);
    }
    if (w.hind) antlers(ctx, view, w, scene.player, model, hind);
    if (w.mate) antlers(ctx, view, { ...w, hind: w.mate, next: w.mateNext, mateNext: w.next }, scene.player, model, hind, true);
    if (w.teeth) jaws(ctx, view, w, c, model);
    if (w.bells) bells(ctx, view, w);
    if (w.panes) glass(ctx, view, w, scene.player);
    if (w.seals) footprints(ctx, view, w, scene.player);
    if (w.caps) caps(ctx, view, w, scene.player);
  }

  if (scene.print) {
    const p = hexToScreen(view, scene.print);
    const ice = SONG_MARKS.palereach;
    if (!hexEquals(scene.player, scene.print)) seal(ctx, p.x, p.y, clamp(0.54 * s, 9, 24), ice);
    ring(ctx, p.x, p.y, s * 0.8, flat, ice.light, 2.3);
  }
  if (scene.effects.length) {
    const p = hexToScreen(view, scene.player);
    scene.effects.forEach((id, i) => {
      ring(ctx, p.x, p.y, s * (0.46 + 0.12 * i), flat, SONG_MARKS[id].light, 1.7);
    });
  }
  ctx.restore();
  return alive;
}
