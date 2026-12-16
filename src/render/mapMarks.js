/**
 * The Map dialog's landmarks, drawn over the overview: a ring and a name on
 * each one in the picture, and for each one beyond it an arrow at the edge
 * with its name and how many hexes off it is. Where the marks go is decided
 * in ui/bearings.js (landmarkMarks); this lays out their labels and draws.
 */

/** What each kind of landmark is drawn in. */
export const MARK_COLOURS = Object.freeze({
  player: '#ffedb2',
  remains: '#e5bdff',
  lead: '#b0ebe0',
  sanctuary: '#ecd08c',
  pass: '#f0a47c',
  keep: '#f0a47c',
  waystone: '#a9d6cc',
  lookout: '#ecd08c',
  door: '#c9b6ee',
  lair: '#ef8f7c',
  place: '#e8dfc8',
});

/** Single-stroke devices in a 24 × 24 square, for both chart and directory. */
export const MARK_PATHS = Object.freeze({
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
  const boxes = marks.map(({ x, y }) => ({ x, y, w: 28, h: 28 }));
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

const LABEL_HEIGHT = 21;
const GAP = 18;

/** The words on a mark: its name, and the distance when it is beyond the picture. */
export const markText = (m) => (m.inside || m.distance === null ? m.label : `${m.label} · ${m.distance}`);

/**
 * Where each mark's label goes: its centre, clear of its mark, inside the
 * picture, and moved off any label placed before it. A mark at the edge has
 * its label on the inward side; one in the picture has it to the right, or
 * to the left near the right edge. Pure: `widths[i]` is the measured width
 * of mark i's text.
 * @returns {Array<{ x: number, y: number } | null>}
 */
export function layoutLabels(marks, widths, width, height, rule = null) {
  const placed = rule ? [rule] : [];
  return marks.map((m, i) => {
    const w = widths[i];
    let x;
    let y;
    if (m.inside) {
      x = m.x + GAP + w <= width - 4 ? m.x + GAP + w / 2 : m.x - GAP - w / 2;
      y = m.y;
    } else {
      x = m.x - Math.cos(m.angle) * (GAP + w / 2);
      y = m.y - Math.sin(m.angle) * (GAP + LABEL_HEIGHT / 2);
    }
    x = Math.max(4 + w / 2, Math.min(width - 4 - w / 2, x));
    y = Math.max(4 + LABEL_HEIGHT / 2, Math.min(height - 4 - LABEL_HEIGHT / 2, y));
    // Try either side and then several lines above and below. A crowded
    // chart can omit a caption. The pin and the directory remain available.
    const hits = (cx, cy) => placed.some((b) => Math.abs(b.x - cx) < (b.w + w) / 2 + 9 && Math.abs(b.y - cy) < LABEL_HEIGHT + 2)
      || marks.some((n) => Math.abs(n.x - cx) < w / 2 + GAP - 0.5 && Math.abs(n.y - cy) < LABEL_HEIGHT);
    const sign = y < height / 2 ? 1 : -1;
    for (const shift of [0, 1, -1, 2, -2, 3, -3]) {
      const cy = y + shift * sign * (LABEL_HEIGHT + 2);
      if (cy < 12 || cy > height - 12) continue;
      for (const cx of [x, m.x, 2 * m.x - x]) {
        if (cx < w / 2 + 4 || cx > width - 4 - w / 2 || hits(cx, cy)) continue;
        placed.push({ x: cx, y: cy, w });
        return { x: cx, y: cy };
      }
    }
    return null;
  });
}

/** Inked landmark seals. Return the same hit areas the player sees. */
export function drawMapMarks(ctx, marks, width, height, rule) {
  ctx.save();
  ctx.font = `600 ${width < 480 ? 12 : 13}px "Plus Jakarta Sans", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const texts = marks.map(markText);
  const widths = texts.map((t) => ctx.measureText(t).width);
  const places = layoutLabels(marks, widths, width, height, rule);
  const dark = '#06181c';
  // The important marks claim their captions first and are drawn last.
  for (let i = marks.length - 1; i >= 0; i--) {
    const m = marks[i];
    const colour = m.active ? '#ffe698' : MARK_COLOURS[m.kind] ?? MARK_COLOURS.place;
    const p = places[i];
    if (p) {
      if (Math.abs(p.y - m.y) > 12) {
        ctx.beginPath();
        ctx.moveTo(m.x, m.y);
        ctx.lineTo(p.x, p.y);
        ctx.strokeStyle = '#edddbb70';
        ctx.lineWidth = 0.85;
        ctx.stroke();
      }
      const w = widths[i];
      ctx.fillStyle = m.active ? '#554224f5' : '#06161be6';
      ctx.fillRect(p.x - w / 2 - 4, p.y - 10, w + 8, 20);
      ctx.fillStyle = colour;
      ctx.fillText(texts[i], p.x, p.y);
    }
    ctx.save();
    ctx.translate(m.x, m.y);
    if (m.active || m.kind === 'player') {
      const glow = ctx.createRadialGradient(0, 0, 8, 0, 0, 33);
      glow.addColorStop(0, m.active ? '#ffd274b5' : '#fff3bc8f');
      glow.addColorStop(1, '#efbc4b00');
      ctx.fillStyle = glow;
      ctx.fillRect(-33, -33, 66, 66);
    }
    ctx.fillStyle = dark;
    ctx.lineWidth = m.active ? 2.3 : 1.15;
    ctx.strokeStyle = colour;
    if (m.inside) {
      ctx.beginPath();
      ctx.arc(0, 0, 12.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.translate(-9, -9);
      ctx.scale(0.75, 0.75);
      ctx.lineWidth = 2;
      ctx.stroke(new Path2D(MARK_PATHS[m.kind] ?? MARK_PATHS.place));
    } else {
      ctx.rotate(m.angle);
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.lineTo(-8, -8);
      ctx.lineTo(-4, 0);
      ctx.lineTo(-8, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
  return marks.map((m, i) => ({ ...m, caption: places[i] ? { ...places[i], w: widths[i] } : null }));
}
