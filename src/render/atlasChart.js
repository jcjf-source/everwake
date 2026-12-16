/**
 * A chart of the real, bounded hex world. Only mapped cells are painted
 * on it. The concentric lines are measurements in
 * hexes from the traveller, independent of terrain, sight and walkability.
 */
import { DIRECTIONS } from '../world/hex.js';
import { fitView, hexToScreen } from './gridView.js';
import { landmarkMarks } from '../ui/bearings.js';
import { drawMapMarks, drawCountryNames, spreadEdges, TRACKED } from './mapMarks.js';

const ring = (origin, radius) => DIRECTIONS.map(({ q, r }) => ({
  q: origin.q + q * radius, r: origin.r + r * radius,
}));
const ZERO = { q: 0, r: 0 };
/** How far inside the picture the arrow to a landmark beyond it stands. */
const INSET = 24;
/** A site nearer than this to a pin already drawn is a dot: a dozen rings on one another tell nothing apart. */
const CROWD = 25;

/** Fit all six extremes. No world scan is needed to fit the whole realm. */
export function chartView({ realm, radius, known, circles }, width, height) {
  // (Never under INSET: what the view was fitted to would be told as beyond its edge.)
  const margin = Math.min(52, Math.max(INSET + 2, Math.min(width, height) * 0.09));
  const points = realm ? ring(ZERO, radius) : [...known, ...circles.flatMap((c) => ring(c.centre, c.radius))];
  return fitView(points, width, height, { margin, minSize: 0.01, maxSize: 30 });
}

function traceRing(ctx, project, origin, radius) {
  ctx.beginPath();
  for (const h of ring(origin, radius)) {
    const p = project(h);
    ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
}

function drawRule(ctx, view, width, height, marks) {
  const unit = Math.sqrt(3) * view.size;
  const steps = [1, 2, 5, 10, 20, 50, 100].filter((n) => n * unit < Math.min(106, width * 0.23)).pop() ?? 1;
  const y = height - 12;
  const half = unit * steps / 2;
  const pad = Math.max(half, 26);
  const x = [pad + 14, width - pad - 14, width / 2].find((cx) =>
    !marks.some((m) => m.y > y - 30 && Math.abs(m.x - cx) < pad + 16));
  if (x == null || height < 160 || width < 140) return null;
  ctx.save();
  ctx.font = '500 11px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#d2d8de';
  ctx.fillText(`${steps} ${steps === 1 ? 'hex' : 'hexes'}`, x, y - 6);
  ctx.beginPath();
  ctx.moveTo(x - half, y);
  ctx.lineTo(x + half, y);
  for (const tick of [-half, 0, half]) {
    ctx.moveTo(x + tick, y - 3);
    ctx.lineTo(x + tick, y + 3);
  }
  ctx.lineWidth = 1;
  ctx.strokeStyle = '#9db4c0';
  ctx.stroke();
  ctx.restore();
  return { x, y: y - 6, w: pad * 2, h: 24 };
}

/**
 * The marks for the traveller and the places, the most important first: it is
 * the order in which they take their captions (and the edge, for those beyond
 * the picture). What is tracked, the traveller, the pass, the sanctuary, then
 * the other landmarks, nearest first: those beyond the picture before those in
 * it, whose ground can be told by where it is. Sites in the picture come last, and are
 * `minor`: they go without a caption where there is no room beside them, and where
 * they crowd, only the nearest of them is a pin and the rest are dots (`dot`).
 */
export function chartMarks(view, width, height, { places, target, position }) {
  const here = places.find((p) => !p.distance);
  const list = places.filter((p) => p.distance > 0 && p.id !== target?.id);
  list.unshift({ kind: 'player', at: position, label: here ? `You · ${here.label}` : 'You' });
  if (target) list.unshift(target);
  const marks = landmarkMarks(list, (h) => hexToScreen(view, h), width, height, { from: position, inset: INSET });
  marks.forEach((m, i) => {
    m.place = list[i];
    m.active = !!target && list[i].id === target.id;
    m.minor = m.inside && !m.active && list[i].group === 'sites';
  });
  const first = ['player', 'pass', 'sanctuary'];
  const rank = (m) => (m.active ? -1 : m.minor ? 5 : first.includes(m.kind) ? first.indexOf(m.kind) : m.inside ? 4 : 3);
  marks.sort((a, b) => rank(a) - rank(b));
  spreadEdges(marks, width, height, INSET);
  const pins = [];
  for (const m of marks) {
    m.dot = m.minor && pins.some((p) => Math.hypot(p.x - m.x, p.y - m.y) < CROWD);
    if (!m.dot) pins.push(m);
  }
  return marks;
}

export function drawAtlasChart(ctx, view, width, height, { realm, radius, position, places, target, names, lookouts }) {
  const at = (h) => hexToScreen(view, h);
  const me = at(position);
  ctx.save();
  ctx.globalCompositeOperation = 'destination-over';
  if (realm) {
    // The outer rule and ticks belong to the last hex in the world.
    traceRing(ctx, at, ZERO, radius + 2.4);
    ctx.strokeStyle = 'rgba(157, 180, 192, 0.24)';
    ctx.lineWidth = 1;
    ctx.stroke();
    traceRing(ctx, at, ZERO, radius + 0.5);
    ctx.strokeStyle = 'rgba(157, 180, 192, 0.6)';
    ctx.lineWidth = 1.35;
    ctx.stroke();
    ctx.clip();
    const ink = ctx.createRadialGradient(me.x, me.y, 0, me.x, me.y, Math.max(width, height));
    ink.addColorStop(0, 'rgba(157, 180, 192, 0.16)');
    ink.addColorStop(1, 'rgba(157, 180, 192, 0.05)');
    ctx.fillStyle = ink;
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = 'rgba(157, 180, 192, 0.2)';
    ctx.setLineDash([3, 5]);
    ctx.lineWidth = 0.9;
    for (let r = 20; r <= radius * 2; r += 20) {
      traceRing(ctx, at, position, r);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.lineWidth = 0.65;
    for (let i = 0; i < 24; i++) {
      ctx.beginPath();
      ctx.moveTo(me.x, me.y);
      ctx.lineTo(me.x + Math.cos(i * Math.PI / 12) * width * 2, me.y + Math.sin(i * Math.PI / 12) * height * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
  const marks = chartMarks(view, width, height, { places, target, position });
  if (target) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(me.x, me.y);
    const to = at(target.at);
    ctx.lineTo(to.x, to.y);
    ctx.setLineDash([5, 5]);
    ctx.lineWidth = 2;
    ctx.strokeStyle = TRACKED;
    ctx.stroke();
    ctx.restore();
  }
  const rule = drawRule(ctx, view, width, height, marks);
  const pins = drawMapMarks(ctx, marks, width, height, rule);
  drawCountryNames(ctx, names, view.size, [...pins, ...lookouts], width, height, rule);
  return pins;
}

/** Prefer the nearest pin on touch. Labels are touch targets too. */
export function chartHit(p, marks) {
  let hit = null;
  let best = 20;
  for (const m of marks) {
    const d = Math.hypot(m.x - p.x, m.y - p.y);
    if (d < best) { hit = m; best = d; }
  }
  if (!hit) hit = marks.find(({ caption: c }) => c && Math.abs(c.x - p.x) <= c.w / 2 + 4 && Math.abs(c.y - p.y) <= 12);
  return hit?.place ?? null;
}

/** Show the destination on the terrain only when the hex itself is charted. */
export function drawBeacon(ctx, view, place) {
  if (!place.mapped) return;
  const { x, y } = hexToScreen(view, place.at);
  const radius = Math.max(9, view.size * 0.76);
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.ellipse(0, 0, radius, radius * (view.squash ?? 1), 0, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(12, 16, 14, 0.6)';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.strokeStyle = TRACKED;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}
