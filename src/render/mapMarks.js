/**
 * The atlas's landmarks, drawn over the chart: a ring, a device and a name on
 * each one in the picture, and for each one beyond it the same at the edge,
 * with an arrow the way it lies and how many hexes off it is. Where the marks go is decided
 * in ui/bearings.js (landmarkMarks); this lays out their labels and draws.
 */

/** What each kind of landmark is drawn in. */
export const MARK_COLOURS = Object.freeze({
  player: '#ece6d4',
  remains: '#e88470',
  lead: '#f6dea0',
  sanctuary: '#ecd08c',
  pass: '#f0a47c',
  keep: '#f0a47c',
  waystone: '#a9d6cc',
  lookout: '#ecd08c',
  skiff: '#87e0dc',
  door: '#c9b6ee',
  wonder: '#ffdd92',
  refuge: '#add6c8',
  print: '#acf0ff',
  lair: '#ef8f7c',
  place: '#e8dfc8',
});

/** What is tracked, on the chart and on the land. */
export const TRACKED = '#cddce4';

/** Single-stroke devices in a 24 × 24 square, for both chart and directory. */
export const MARK_PATHS = Object.freeze({
  wonder: 'M7 3 4 5Q3 18 12 19Q21 18 20 5L17 3M4 7H20M9 7V15M12 7V18M15 7V15M8 21H16',
  refuge: 'M2 12 12 3 22 12 M5 12V20H19V12 M12 9 9 14 12 17 15 14Z',
  print: 'M12 2V22 M3 7L21 17 M3 17L21 7 M9 4L12 7 15 4 M9 20L12 17 15 20 M4 11L7 9 7 5 M17 5V9L20 11 M17 19V15L20 13 M7 19V15L4 13',
  player: 'M12 2 20 21 12 17 4 21Z M12 3V17',
  sanctuary: 'M3 19H21 M4 16V8L12 3 20 8V16 M9 15Q6 12 12 7Q12 10 15 11T13 16Q11 14 9 15',
  pass: 'M3 21V5M21 21V5M2 5H22M6 20H18M8 16H16M10 12H14M9 2H15',
  keep: 'M5 21V12L3 10V4H7V8H10V4H14V8H17V4H21V10L19 12V21H5M10 21V16Q12 13 14 16V21',
  waystone: 'M9 20 8 6 12 2 16 6 15 20M6 21H18 M12 7 10 11 12 14 14 11Z',
  lair: 'M3 4Q9 7 6 19 M10 2Q16 7 12 22 M17 4Q23 8 18 18',
  door: 'M4 21V10A8 8 0 0 1 20 10V21ZM8 21V10A4 4 0 0 1 16 10V21M11 15V16',
  remains: 'M9 20V17C2 15 2 3 12 3S22 15 15 17V20ZM8 10V12M16 10V12M12 19V21',
  lead: 'M17 10A7 7 0 1 1 3 10 7 7 0 1 1 17 10M15 15 21 21M7 10H13M10 7V13',
  chest: 'M3 20V10Q3 5 8 5H16Q21 5 21 10V20ZM3 11H21M10 11V15H14V11M7 5V11M17 5V11',
  lookout: 'M4 21H20M7 21 9 7H15L17 21M5 7 12 2 19 7ZM12 10V13',
  skiff: 'M2 16H22L18 21H6ZM11 16V3L4 13H11M14 5L20 13H14Z',
  cave: 'M2 19 6 7 13 3 19 8 22 19H16L14 12H10L8 19Z',
  camp: 'M4 21 20 17M4 17 20 21M11 14Q2 12 12 2Q10 8 16 7Q20 12 11 14Z',
  place: 'M12 2 20 12 12 22 4 12ZM12 9 14 12 12 15 10 12Z',
});

/** Try the middle of the country, then higher and lower on the same ground.
 * A tiny view can omit a name rather than print it through a pin or caption. */
export function clearOf(boxes, n, wide, px, width, height) {
  if (n.x < wide / 2 + 4 || n.x > width - wide / 2 - 4) return null;
  const half = px * 0.65;
  for (let step = 0; step < 8; step++) {
    for (const way of [-1, 1]) {
      const y = n.y + way * step * 8;
      if (y < half + 4 || y > height - half - 4) continue;
      if (!boxes.some((b) => Math.abs(b.y - y) < half + b.h / 2 + 2 && Math.abs(b.x - n.x) < (wide + b.w) / 2 + 4)) return y;
    }
  }
  return null;
}

/**
 * The countries' names, spread across their ground as on an old map, under
 * the landmarks' marks: `names` as `[{ x, y, name, hexes, calm }]`, `size`
 * the hexes' size in the picture. A country of which too little is mapped to
 * hold its name is left unnamed; a name steps up or down off the landmarks
 * and their measured captions. A country whose lord has fallen is in gold.
 */
export function drawCountryNames(ctx, names, size, marks, width, height, rule) {
  const boxes = marks.map(({ x, y, dot }) => (dot ? { x, y, w: 8, h: 8 } : { x, y, w: 28, h: 28 }));
  for (const { caption } of marks) if (caption) boxes.push({ ...caption, w: caption.w + 8, h: 20 });
  if (rule) boxes.push(rule);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  for (const n of names) {
    const across = Math.sqrt(n.hexes) * 1.7 * size;
    const px = Math.max(13, Math.min(30, across / (n.name.length * 0.62)));
    ctx.font = `italic 600 ${px.toFixed(1)}px Georgia, "Times New Roman", serif`;
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${(px * 0.12).toFixed(1)}px`;
    const wide = ctx.measureText(n.name).width;
    if (wide > Math.max(110, across * 1.6)) continue;
    const y = clearOf(boxes, n, wide, px, width, height);
    if (y === null) continue;
    boxes.push({ x: n.x, y, w: wide, h: px * 1.3 });
    ctx.strokeStyle = 'rgba(8, 12, 11, 0.7)';
    ctx.lineWidth = px * 0.22;
    ctx.strokeText(n.name, n.x, y);
    ctx.fillStyle = n.calm ? 'rgba(236, 208, 140, 0.92)' : 'rgba(240, 232, 212, 0.86)';
    ctx.fillText(n.name, n.x, y);
  }
  ctx.restore();
}

/** A label's height, the room kept over and under it, and the room a mark takes up and down. */
const LABEL_HEIGHT = 14;
const LEADING = 4;
const MARK_ROOM = 19;
const GAP = 18;

/** What a crossed line counts for, in px of distance from the mark, as the nearest room for its label is looked for. */
const CROSSED = 28;

/** A landmark in the picture does without its name rather than have it further off than this. */
const FAR = 64;

/** A label further up or down from its mark than this reads as beside it no more. */
const BESIDE = 12;

/** A label `w` wide at `p` that is not right beside its mark `m` is tied to it by a line: where that line meets the label, or null. */
function tieEnd(m, p, w) {
  const x = Math.max(p.x - w / 2, Math.min(p.x + w / 2, m.x));
  if (Math.abs(p.y - m.y) > BESIDE) return { x, y: p.y + Math.sign(m.y - p.y) * 7 };
  return Math.abs(x - m.x) > GAP + 6 ? { x, y: p.y } : null;
}

/** Do the lines `a` and `b` (`{ x1, y1, x2, y2 }`) cross? */
export function linesCross(a, b) {
  const side = (l, x, y) => Math.sign((l.x2 - l.x1) * (y - l.y1) - (l.y2 - l.y1) * (x - l.x1));
  return side(a, b.x1, b.y1) * side(a, b.x2, b.y2) < 0 && side(b, a.x1, a.y1) * side(b, a.x2, a.y2) < 0;
}

/** The words on a mark: its name, and the distance when it is beyond the picture. */
export const markText = (m) => (m.inside || m.distance === null ? m.label : `${m.label} · ${m.distance}`);

/** How far apart the marks along the edge stand, and how far from a pin. */
const EDGE_GAP = 27;

/**
 * Move the marks of landmarks beyond the picture along its edge until none is
 * on another mark: two in much the same direction would be one. The first
 * keeps its place. Each arrow still points the way its landmark lies. Changes
 * and returns `marks` (ui/bearings.js landmarkMarks, with the same `inset`).
 */
export function spreadEdges(marks, width, height, inset) {
  const w = width - inset * 2;
  const h = height - inset * 2;
  const round = 2 * (w + h);
  // The edge as one line, clockwise from the top left.
  const at = (along) => {
    const d = ((along % round) + round) % round;
    if (d <= w) return { x: inset + d, y: inset };
    if (d <= w + h) return { x: inset + w, y: inset + d - w };
    if (d <= w * 2 + h) return { x: inset + w * 2 + h - d, y: inset + h };
    return { x: inset, y: inset + round - d };
  };
  const along = ({ x, y }) => {
    const sides = [[y - inset, x - inset], [inset + w - x, w + y - inset], [inset + h - y, w * 2 + h + inset - x], [x - inset, round + inset - y]];
    return sides.reduce((a, b) => (Math.abs(b[0]) < Math.abs(a[0]) ? b : a))[1];
  };
  const taken = marks.filter((m) => m.inside);
  for (const m of marks) {
    if (m.inside) continue;
    const start = along(m);
    for (let off = 0; off <= round / 2; off += 3) {
      const free = [at(start + off), at(start - off)].find((p) => !taken.some((n) => Math.hypot(n.x - p.x, n.y - p.y) < EDGE_GAP));
      if (!free) continue;
      Object.assign(m, free);
      break;
    }
    taken.push(m);
  }
  return marks;
}

/**
 * Where each mark's label goes: its centre, clear of every mark, inside the
 * picture, and off any label placed before it. A mark at the edge has its
 * label on the inward side; one in the picture has it to the right, or to
 * the left near the right edge. Where that is taken it goes to the nearest room
 * there is. A `minor` mark's goes a few lines up or down at most: it does
 * without (null) rather than far from its pin. So does any when the chart is full,
 * but for one beyond the picture: that says its distance alone if there is room for it
 * (`short`), for an arrow with no word to it points at nothing. A dot has no label.
 * Pure: `widths[i]` is the measured width of mark i's text, `shorts[i]` of its distance.
 * @returns {Array<{ x: number, y: number, short?: boolean } | null>}
 */
export function layoutLabels(marks, widths, width, height, rule = null, shorts = null) {
  const placed = rule ? [rule] : [];
  /** The lines that tie labels to their marks so far: none may cross another, or run under a later label. */
  const ties = [];
  const layOut = (m, w) => {
    // An arrow on the top or the bottom edge has its label under or over it.
    const upright = !m.inside && Math.min(m.y, height - m.y) < Math.min(m.x, width - m.x);
    const right = m.inside ? m.x + GAP + w <= width - 4 : m.x < width / 2;
    const x = Math.max(4 + w / 2, Math.min(width - 4 - w / 2, m.x + (right ? 1 : -1) * (GAP + w / 2)));
    const y = Math.max(12, Math.min(height - 12, m.y));
    const free = (cx, cy) => cy >= 12 && cy <= height - 12 && cx >= w / 2 + 4 && cx <= width - 4 - w / 2
      && !placed.some((b) => Math.abs(b.x - cx) < (b.w + w) / 2 + 9 && Math.abs(b.y - cy) < (b.h + LABEL_HEIGHT) / 2 + LEADING)
      && !marks.some((n) => Math.abs(n.x - cx) < w / 2 + (n.dot ? 5 : GAP - 0.5) && Math.abs(n.y - cy) < (n.dot ? 10 : MARK_ROOM));
    /** Would it lie over the line of a label placed before it, or its own line cross one? */
    const crosses = (cx, cy) => {
      const end = tieEnd(m, { x: cx, y: cy }, w);
      const mine = [-5, 5].map((d) => ({ x1: cx - w / 2, y1: cy + d, x2: cx + w / 2, y2: cy + d }));
      if (end) mine.push({ x1: m.x, y1: m.y, x2: end.x, y2: end.y });
      return ties.some((t) => mine.some((l) => linesCross(t, l)));
    };
    /** Would it read as another mark's: right beside that one, or tied to its own by a line over a mark or a label? */
    const misread = (cx, cy) => {
      const end = tieEnd(m, { x: cx, y: cy }, w);
      if (!end) return false;
      if (marks.some((n) => n !== m && !n.dot && Math.abs(n.y - cy) < BESIDE && Math.abs(n.x - cx) < w / 2 + GAP * 2)) return true;
      const dx = end.x - m.x;
      const dy = end.y - m.y;
      for (let k = 0; k < 1; k += 0.1) {
        if (placed.some((b) => Math.abs(b.x - m.x - dx * k) < b.w / 2 && Math.abs(b.y - m.y - dy * k) < 8)) return true;
      }
      return marks.some((n) => {
        if (n === m || n.dot) return false;
        const k = Math.max(0, Math.min(1, ((n.x - m.x) * dx + (n.y - m.y) * dy) / (dx * dx + dy * dy)));
        return Math.hypot(m.x + dx * k - n.x, m.y + dy * k - n.y) < 12;
      });
    };
    const put = (cx, cy) => {
      placed.push({ x: cx, y: cy, w, h: LABEL_HEIGHT });
      const end = tieEnd(m, { x: cx, y: cy }, w);
      if (end) ties.push({ x1: m.x, y1: m.y, x2: end.x, y2: end.y });
      return { x: cx, y: cy };
    };
    const over = Math.max(4 + w / 2, Math.min(width - 4 - w / 2, m.x));
    const sign = y < height / 2 ? 1 : -1;
    if (upright && free(over, y + sign * (MARK_ROOM + LEADING)) && !misread(over, y + sign * (MARK_ROOM + LEADING))) {
      return put(over, y + sign * (MARK_ROOM + LEADING));
    }
    for (const shift of m.minor ? [0, 1, -1, 2, -2, 3, -3] : [0]) {
      const cy = y + shift * sign * (MARK_ROOM + LEADING);
      for (const cx of [x, over, 2 * m.x - x]) if (free(cx, cy) && !misread(cx, cy) && !crosses(cx, cy)) return put(cx, cy);
    }
    if (m.minor) return null;
    let best = null;
    for (let cy = 12; cy <= height - 12; cy += 4) {
      for (let cx = w / 2 + 4; cx <= width - 4 - w / 2; cx += 8) {
        const off = Math.hypot(Math.max(0, Math.abs(cx - m.x) - w / 2), cy - m.y);
        if ((best && off >= best.off) || !free(cx, cy)) continue;
        // (A crossed line is worth going a little further to avoid, not to the other side of the chart.)
        const far = off + (misread(cx, cy) ? width : 0) + (crosses(cx, cy) ? CROSSED : 0);
        if (!best || far < best.off) best = { x: cx, y: cy, off: far, away: off };
      }
    }
    // (In the picture its pin stands on its ground, and the list beside the chart names it.)
    if (!best || (m.inside && !m.active && best.away > FAR)) return null;
    return put(best.x, best.y);
  };
  return marks.map((m, i) => {
    if (m.dot) return null;
    const full = layOut(m, widths[i]);
    if (full || m.inside || !shorts) return full;
    const short = layOut(m, shorts[i]);
    return short && { ...short, short: true };
  });
}

/** Draw the marks (atlasChart.js chartMarks). Return the same hit areas the player sees. */
export function drawMapMarks(ctx, marks, width, height, rule) {
  ctx.save();
  ctx.font = '600 12px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const texts = marks.map(markText);
  const widths = texts.map((t) => ctx.measureText(t).width);
  const shorts = marks.map((m) => String(m.distance ?? ''));
  const places = layoutLabels(marks, widths, width, height, rule, shorts.map((t) => ctx.measureText(t).width));
  places.forEach((p, i) => { if (p?.short) { texts[i] = shorts[i]; widths[i] = ctx.measureText(shorts[i]).width; } });
  const dark = 'rgba(8, 12, 11, 0.92)';
  const colourOf = (m) => (m.active ? TRACKED : MARK_COLOURS[m.kind] ?? MARK_COLOURS.place);
  // A label that had to move off its mark is tied to it by a thin line, under all the marks.
  marks.forEach((m, i) => {
    const p = places[i];
    const end = p && tieEnd(m, p, widths[i]);
    if (!end) return;
    ctx.beginPath();
    ctx.moveTo(m.x, m.y);
    ctx.lineTo(end.x, end.y);
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = colourOf(m);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.globalAlpha = 1;
  });
  // The important marks claim their captions first and are drawn last.
  for (let i = marks.length - 1; i >= 0; i--) {
    const m = marks[i];
    const colour = colourOf(m);
    ctx.save();
    ctx.translate(m.x, m.y);
    if (m.dot) {
      ctx.beginPath();
      ctx.arc(0, 0, 3, 0, Math.PI * 2);
      ctx.strokeStyle = dark;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = colour;
      ctx.fill();
      ctx.restore();
      continue;
    }
    if (!m.inside) {
      // An arrowhead on the edge, pointing the way it lies.
      ctx.save();
      ctx.rotate(m.angle);
      ctx.beginPath();
      ctx.moveTo(21, 0);
      ctx.lineTo(11, -8);
      ctx.lineTo(11, 8);
      ctx.closePath();
      ctx.strokeStyle = dark;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = colour;
      ctx.fill();
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(0, 0, m.inside ? 12 : 11, 0, Math.PI * 2);
    ctx.strokeStyle = dark;
    ctx.lineWidth = m.active ? 6 : 4;
    ctx.stroke();
    ctx.fillStyle = dark;
    ctx.fill();
    ctx.strokeStyle = colour;
    ctx.lineWidth = m.active ? 2.8 : 1.6;
    ctx.stroke();
    ctx.scale(0.7, 0.7);
    ctx.translate(-12, -12);
    ctx.lineWidth = 2;
    ctx.stroke(new Path2D(MARK_PATHS[m.kind] ?? MARK_PATHS.place));
    ctx.restore();
    const p = places[i];
    if (!p) continue;
    ctx.strokeStyle = dark;
    ctx.lineWidth = 3.5;
    ctx.strokeText(texts[i], p.x, p.y);
    ctx.fillStyle = colour;
    ctx.fillText(texts[i], p.x, p.y);
  }
  ctx.restore();
  return marks.map((m, i) => ({ ...m, caption: places[i] ? { ...places[i], w: widths[i] } : null }));
}
