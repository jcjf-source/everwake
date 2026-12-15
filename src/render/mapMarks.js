/**
 * The Map dialog's landmarks, drawn over the overview: a ring and a name on
 * each one in the picture, and for each one beyond it an arrow at the edge
 * with its name and how many hexes off it is. Where the marks go is decided
 * in ui/bearings.js (landmarkMarks); this lays out their labels and draws.
 */

/** What each kind of landmark is drawn in. */
export const MARK_COLOURS = Object.freeze({
  sanctuary: '#ecd08c',
  pass: '#f0a47c',
  keep: '#f0a47c',
  waystone: '#a9d6cc',
  lookout: '#ecd08c',
  door: '#c9b6ee',
  lair: '#ef8f7c',
  place: '#e8dfc8',
});

/** How high a name `wide` across and `px` tall goes, near `n`, to miss the marks in the picture and their labels (to the right of each that has one); null where there is no room. */
export function clearOf(marks, n, wide, px) {
  const hit = (y) => marks.some((m) => m.inside && Math.abs(m.y - y) < px * 0.6 + 9 && m.x + (m.label === '' ? 10 : 120) > n.x - wide / 2 && m.x - 8 < n.x + wide / 2);
  for (let step = 0; step < 8; step++) for (const way of [-1, 1]) if (!hit(n.y + way * step * 8)) return n.y + way * step * 8;
  return null;
}

/**
 * The countries' names, spread across their ground as on an old map, under
 * the landmarks' marks: `names` as `[{ x, y, name, hexes, calm }]`, `size`
 * the hexes' size in the picture. A country of which too little is mapped to
 * hold its name is left unnamed; a name steps up or down off the landmarks
 * (`marks`, as drawMapMarks takes them); one whose lord has fallen is in gold.
 */
export function drawCountryNames(ctx, names, size, marks = []) {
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
    const y = clearOf(marks, n, wide, px);
    if (y === null) continue;
    ctx.strokeStyle = 'rgba(8, 12, 11, 0.7)';
    ctx.lineWidth = px * 0.22;
    ctx.strokeText(n.name, n.x, y);
    ctx.fillStyle = n.calm ? 'rgba(236, 208, 140, 0.92)' : 'rgba(240, 232, 212, 0.86)';
    ctx.fillText(n.name, n.x, y);
  }
  ctx.restore();
}

const LABEL_HEIGHT = 16;
const GAP = 11;

/** The words on a mark: its name, and the distance when it is beyond the picture. */
export const markText = (m) => (m.inside || m.distance === null ? m.label : `${m.label} · ${m.distance}`);

/**
 * Where each mark's label goes: its centre, clear of its mark, inside the
 * picture, and moved off any label placed before it. A mark at the edge has
 * its label on the inward side; one in the picture has it to the right, or
 * to the left near the right edge. Pure: `widths[i]` is the measured width
 * of mark i's text.
 * @returns {Array<{ x: number, y: number }>}
 */
export function layoutLabels(marks, widths, width, height) {
  const placed = [];
  return marks.map((m, i) => {
    const w = widths[i];
    let x;
    let y;
    if (m.inside) {
      x = m.x + GAP + w / 2 <= width - 4 ? m.x + GAP + w / 2 : m.x - GAP - w / 2;
      y = m.y;
    } else {
      x = m.x - Math.cos(m.angle) * (GAP + w / 2);
      y = m.y - Math.sin(m.angle) * (GAP + LABEL_HEIGHT / 2);
    }
    x = Math.max(4 + w / 2, Math.min(width - 4 - w / 2, x));
    y = Math.max(4 + LABEL_HEIGHT / 2, Math.min(height - 4 - LABEL_HEIGHT / 2, y));
    // Step away from the labels already down: towards the middle of the picture, a line at a time.
    const step = y < height / 2 ? LABEL_HEIGHT : -LABEL_HEIGHT;
    const hits = (b) => Math.abs(b.x - x) < (b.w + w) / 2 + 4 && Math.abs(b.y - y) < LABEL_HEIGHT;
    for (let tries = 0; tries < 6 && placed.some(hits); tries++) y += step;
    placed.push({ x, y, w });
    return { x, y };
  });
}

/**
 * Draw the marks (ui/bearings.js landmarkMarks) over a map of `width` × `height` CSS pixels.
 * @param {CanvasRenderingContext2D} ctx
 */
export function drawMapMarks(ctx, marks, width, height) {
  if (!marks.length) return;
  ctx.save();
  ctx.font = '600 12px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  const texts = marks.map(markText);
  const places = layoutLabels(marks, texts.map((t) => ctx.measureText(t).width), width, height);
  const dark = 'rgba(8, 12, 11, 0.92)';
  marks.forEach((m, i) => {
    const colour = MARK_COLOURS[m.kind] ?? MARK_COLOURS.place;
    if (m.inside) {
      ctx.beginPath();
      ctx.arc(m.x, m.y, 6.5, 0, Math.PI * 2);
      ctx.strokeStyle = dark;
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.strokeStyle = colour;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    } else {
      // An arrowhead on the edge, pointing the way it lies.
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.rotate(m.angle);
      ctx.beginPath();
      ctx.moveTo(8, 0);
      ctx.lineTo(-6, -6.5);
      ctx.lineTo(-2.5, 0);
      ctx.lineTo(-6, 6.5);
      ctx.closePath();
      ctx.strokeStyle = dark;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = colour;
      ctx.fill();
      ctx.restore();
    }
    ctx.strokeStyle = dark;
    ctx.lineWidth = 3.5;
    ctx.strokeText(texts[i], places[i].x, places[i].y);
    ctx.fillStyle = colour;
    ctx.fillText(texts[i], places[i].x, places[i].y);
  });
  ctx.restore();
}
