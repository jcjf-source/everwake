/**
 * Procedural marks for points of interest, and the ring on POIs the player
 * can use now. Reads state only.
 *
 * Each POI is a glyph on a dark disc in the upper-left of its hex
 * (clear of the player figure at the centre and of resource glyphs in the
 * lower-right): broken pillars (ruins), a tent (camp), a chest, a carved
 * stele with a pale rune (shrine), or a dark arch in rock (cave). The two
 * kinds of landmark (landmarkSites.js) are larger than the rest: a horned
 * skull (a lord's lair) and a tower with a fire on it (a lookout). A POI
 * with uses left carries a small gold glint; a used-up one is drawn dim
 * (an opened chest shows its lid up, a read shrine's rune is dark).
 * Below GLYPH_SIZE hexes POIs are diamonds in their type colour (a lair
 * keeps its horns, a lookout its tower: they are what a map is read by); below
 * POI_MIN_SIZE nothing is drawn.
 */
import { hexToScreen } from './gridView.js';

export const POI_MIN_SIZE = 4;
/** Below this hex size a POI is a diamond; from it, a glyph (or a 3D model where there is WebGL: figurePlace.js). */
export const POI_GLYPH_SIZE = 18;
const GLYPH_SIZE = POI_GLYPH_SIZE;

/** Glyph centre offset within the hex, in units of hex size. */
const OFFSET = { x: -0.42, y: -0.2 };

/** Type colours (diamonds at small zoom, legend keys). */
export const POI_COLOURS = Object.freeze({
  ruins: 'rgb(200,190,164)',
  camp: 'rgb(176,138,92)',
  chest: 'rgb(214,176,96)',
  shrine: 'rgb(160,214,206)',
  cave: 'rgb(132,124,116)',
  waystone: 'rgb(150,170,214)', // W09
  anomaly: 'rgb(206,196,240)', // W11
  pass: 'rgb(236,208,140)',
  lair: 'rgb(232,126,100)',
  lookout: 'rgb(240,206,128)',
});
/** How much larger than the rest a landmark's mark is. */
const LANDMARK_GROW = Object.freeze({ lair: 1.4, lookout: 1.25 });

/** Glyph centre for a POI hex. */
export function poiMarkCentre(view, h) {
  const c = hexToScreen(view, h);
  return { x: c.x + view.size * OFFSET.x, y: c.y + view.size * OFFSET.y };
}

const OUTLINE = 'rgba(24,26,24,0.9)';

function ruins(ctx, c, u, great = false) {
  ctx.beginPath();
  // A great ruin: a broken tower over the columns.
  if (great) ctx.rect(c.x - 0.25 * u, c.y - 1.25 * u, 0.5 * u, 1.8 * u);
  ctx.rect(c.x - 0.95 * u, c.y + 0.55 * u, 1.9 * u, 0.32 * u); // footing
  ctx.rect(c.x - 0.8 * u, c.y - 0.75 * u, 0.36 * u, 1.3 * u); // tall pillar
  ctx.rect(c.x - 0.18 * u, c.y - 0.15 * u, 0.36 * u, 0.7 * u); // broken stump
  ctx.rect(c.x + 0.44 * u, c.y - 0.5 * u, 0.36 * u, 1.05 * u); // pillar
  ctx.rect(c.x - 0.9 * u, c.y - 0.98 * u, 0.95 * u, 0.26 * u); // fallen-off lintel
  ctx.fillStyle = POI_COLOURS.ruins;
  ctx.fill();
  ctx.stroke();
}

function camp(ctx, c, u) {
  ctx.beginPath();
  ctx.moveTo(c.x - 1.0 * u, c.y + 0.75 * u);
  ctx.lineTo(c.x, c.y - 0.85 * u);
  ctx.lineTo(c.x + 1.0 * u, c.y + 0.75 * u);
  ctx.closePath();
  ctx.fillStyle = POI_COLOURS.camp;
  ctx.fill();
  ctx.stroke();
  ctx.beginPath(); // door flap
  ctx.moveTo(c.x - 0.3 * u, c.y + 0.75 * u);
  ctx.lineTo(c.x, c.y - 0.05 * u);
  ctx.lineTo(c.x + 0.3 * u, c.y + 0.75 * u);
  ctx.closePath();
  ctx.fillStyle = 'rgb(54,40,28)';
  ctx.fill();
  ctx.beginPath(); // crossed poles
  ctx.moveTo(c.x - 0.3 * u, c.y - 1.15 * u);
  ctx.lineTo(c.x + 0.12 * u, c.y - 0.6 * u);
  ctx.moveTo(c.x + 0.3 * u, c.y - 1.15 * u);
  ctx.lineTo(c.x - 0.12 * u, c.y - 0.6 * u);
  ctx.stroke();
}

function chest(ctx, c, u, open) {
  ctx.beginPath();
  ctx.rect(c.x - 0.85 * u, c.y - 0.1 * u, 1.7 * u, 0.85 * u);
  ctx.fillStyle = 'rgb(128,88,54)';
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  if (open) {
    // Lid thrown back, dark inside.
    ctx.moveTo(c.x - 0.85 * u, c.y - 0.1 * u);
    ctx.lineTo(c.x + 0.85 * u, c.y - 0.1 * u);
    ctx.lineTo(c.x + 0.65 * u, c.y - 0.85 * u);
    ctx.lineTo(c.x - 0.65 * u, c.y - 0.85 * u);
    ctx.closePath();
    ctx.fillStyle = 'rgb(96,66,42)';
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.rect(c.x - 0.7 * u, c.y - 0.05 * u, 1.4 * u, 0.22 * u);
    ctx.fillStyle = 'rgb(28,20,14)';
    ctx.fill();
    return;
  }
  ctx.moveTo(c.x - 0.85 * u, c.y - 0.1 * u);
  ctx.lineTo(c.x - 0.85 * u, c.y - 0.45 * u);
  ctx.quadraticCurveTo(c.x, c.y - 0.95 * u, c.x + 0.85 * u, c.y - 0.45 * u);
  ctx.lineTo(c.x + 0.85 * u, c.y - 0.1 * u);
  ctx.closePath();
  ctx.fillStyle = 'rgb(150,104,62)';
  ctx.fill();
  ctx.stroke();
  ctx.beginPath(); // hasp
  ctx.rect(c.x - 0.14 * u, c.y - 0.3 * u, 0.28 * u, 0.4 * u);
  ctx.fillStyle = POI_COLOURS.chest;
  ctx.fill();
}

function shrine(ctx, c, u, lit) {
  ctx.beginPath();
  ctx.rect(c.x - 0.8 * u, c.y + 0.55 * u, 1.6 * u, 0.32 * u); // base
  ctx.moveTo(c.x - 0.45 * u, c.y + 0.6 * u);
  ctx.lineTo(c.x - 0.45 * u, c.y - 0.45 * u);
  ctx.arc(c.x, c.y - 0.45 * u, 0.45 * u, Math.PI, 0);
  ctx.lineTo(c.x + 0.45 * u, c.y + 0.6 * u);
  ctx.closePath();
  ctx.fillStyle = 'rgb(146,156,152)';
  ctx.fill();
  ctx.stroke();
  ctx.beginPath(); // rune
  ctx.arc(c.x, c.y - 0.2 * u, 0.2 * u, 0, Math.PI * 2);
  ctx.fillStyle = lit ? POI_COLOURS.shrine : 'rgb(70,78,76)';
  ctx.fill();
}

/** W09: a tall standing stone with a ring cut through it; the ring glows once attuned. */
function waystone(ctx, c, u, attuned) {
  ctx.beginPath();
  ctx.moveTo(c.x - 0.42 * u, c.y + 0.9 * u);
  ctx.lineTo(c.x - 0.36 * u, c.y - 0.8 * u);
  ctx.quadraticCurveTo(c.x, c.y - 1.15 * u, c.x + 0.36 * u, c.y - 0.8 * u);
  ctx.lineTo(c.x + 0.42 * u, c.y + 0.9 * u);
  ctx.closePath();
  ctx.fillStyle = 'rgb(128,134,142)';
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(c.x, c.y - 0.3 * u, 0.2 * u, 0, Math.PI * 2);
  ctx.fillStyle = attuned ? POI_COLOURS.waystone : 'rgb(56,62,70)';
  ctx.fill();
  ctx.lineWidth = Math.max(1, u * 0.1);
  ctx.stroke();
}

/** W11: an anomaly's heart: a bright spiral, the same for every kind (it doesn't give the kind away). */
function anomaly(ctx, c, u, live) {
  ctx.beginPath();
  for (let i = 0; i <= 28; i++) {
    const a = i * 0.42;
    const r = u * (0.12 + i * 0.03);
    const x = c.x + Math.cos(a) * r;
    const y = c.y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.lineWidth = Math.max(1.2, u * 0.2);
  ctx.strokeStyle = live ? POI_COLOURS.anomaly : 'rgb(110,104,128)';
  ctx.stroke();
}

function cave(ctx, c, u) {
  ctx.beginPath();
  ctx.moveTo(c.x - 1.05 * u, c.y + 0.8 * u);
  ctx.quadraticCurveTo(c.x - 0.95 * u, c.y - 0.95 * u, c.x, c.y - 0.95 * u);
  ctx.quadraticCurveTo(c.x + 0.95 * u, c.y - 0.95 * u, c.x + 1.05 * u, c.y + 0.8 * u);
  ctx.closePath();
  ctx.fillStyle = POI_COLOURS.cave;
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(c.x - 0.45 * u, c.y + 0.8 * u);
  ctx.lineTo(c.x - 0.45 * u, c.y + 0.1 * u);
  ctx.arc(c.x, c.y + 0.1 * u, 0.45 * u, Math.PI, 0);
  ctx.lineTo(c.x + 0.45 * u, c.y + 0.8 * u);
  ctx.closePath();
  ctx.fillStyle = 'rgb(14,12,12)';
  ctx.fill();
}

/** A lord's lair: a horned skull. */
function lair(ctx, c, u, live) {
  const at = (x, y) => [c.x + x * u, c.y + y * u];
  ctx.beginPath(); // horns
  for (const k of [-1, 1]) {
    ctx.moveTo(...at(0.3 * k, -0.42));
    ctx.quadraticCurveTo(...at(1.12 * k, -0.3), ...at(0.98 * k, -1.16));
    ctx.quadraticCurveTo(...at(1.5 * k, -0.02), ...at(0.46 * k, 0.1));
    ctx.closePath();
  }
  ctx.fillStyle = live ? 'rgb(206,96,74)' : 'rgb(128,100,88)';
  ctx.fill();
  ctx.stroke();
  ctx.beginPath(); // skull
  ctx.moveTo(...at(-0.58, -0.4));
  ctx.quadraticCurveTo(...at(0, -0.74), ...at(0.58, -0.4));
  ctx.lineTo(...at(0.52, 0.18));
  ctx.lineTo(...at(0.24, 0.94));
  ctx.lineTo(...at(-0.24, 0.94));
  ctx.lineTo(...at(-0.52, 0.18));
  ctx.closePath();
  ctx.fillStyle = 'rgb(232,222,198)';
  ctx.fill();
  ctx.stroke();
  ctx.beginPath(); // eyes
  for (const k of [-1, 1]) {
    ctx.moveTo(...at(0.1 * k, 0.12));
    ctx.lineTo(...at(0.42 * k, -0.2));
    ctx.lineTo(...at(0.38 * k, 0.2));
    ctx.closePath();
  }
  ctx.fillStyle = live ? 'rgb(150,30,20)' : 'rgb(40,34,30)';
  ctx.fill();
}

/** A lookout: a tower, broader at its head, and a fire on it. */
function lookout(ctx, c, u, live) {
  const at = (x, y) => [c.x + x * u, c.y + y * u];
  ctx.beginPath();
  for (const [i, p] of [[-0.46, 0.98], [-0.32, -0.12], [-0.6, -0.22], [-0.6, -0.62], [-0.28, -0.62], [-0.28, -0.42], [0.28, -0.42], [0.28, -0.62], [0.6, -0.62], [0.6, -0.22], [0.32, -0.12], [0.46, 0.98]].entries()) {
    if (i) ctx.lineTo(...at(...p)); else ctx.moveTo(...at(...p));
  }
  ctx.closePath();
  ctx.fillStyle = 'rgb(196,186,164)';
  ctx.fill();
  ctx.stroke();
  ctx.beginPath(); // door
  ctx.rect(c.x - 0.15 * u, c.y + 0.48 * u, 0.3 * u, 0.5 * u);
  ctx.fillStyle = 'rgb(34,28,24)';
  ctx.fill();
  ctx.beginPath(); // fire
  ctx.moveTo(...at(0, -1.36));
  ctx.quadraticCurveTo(...at(0.42, -0.8), ...at(0.2, -0.5));
  ctx.lineTo(...at(-0.2, -0.5));
  ctx.quadraticCurveTo(...at(-0.4, -0.84), ...at(0, -1.36));
  ctx.closePath();
  ctx.fillStyle = live ? 'rgb(250,178,78)' : 'rgb(150,132,108)';
  ctx.fill();
  ctx.stroke();
}

/** Small four-point gold glint: something here is still to be found. */
function glint(ctx, x, y, r) {
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r * 0.3, y - r * 0.3);
  ctx.lineTo(x + r, y);
  ctx.lineTo(x + r * 0.3, y + r * 0.3);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r * 0.3, y + r * 0.3);
  ctx.lineTo(x - r, y);
  ctx.lineTo(x - r * 0.3, y - r * 0.3);
  ctx.closePath();
}

/** A lair or a lookout (`p`: its POI state). */
const isLandmark = (p) => p.poi.type in LANDMARK_GROW;

/** A landmark's mark where hexes are small (`s`): it keeps its shape, on a dark disc ringed in its colour. */
function drawLandmarkMark(ctx, c, s, p) {
  const u = Math.max(4.6, s * 0.4);
  const base = ctx.globalAlpha;
  ctx.globalAlpha = base * (p.left > 0 ? 1 : 0.7);
  ctx.beginPath();
  ctx.arc(c.x, c.y, u * 1.6, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(12,16,14,0.78)';
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = POI_COLOURS[p.poi.type];
  ctx.stroke();
  ctx.lineWidth = 0.6;
  ctx.strokeStyle = OUTLINE;
  (p.poi.type === 'lair' ? lair : lookout)(ctx, c, u, p.left > 0);
  ctx.globalAlpha = base;
}

/** The landmarks among `pois`, for a map too small for any other site (below POI_MIN_SIZE): the Map dialog of a whole land. */
export function drawLandmarks(ctx, view, pois) {
  for (const p of pois) if (isLandmark(p)) drawLandmarkMark(ctx, poiMarkCentre(view, p.at), view.size, p);
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('./gridView.js').GridView} view
 * @param {Array<{ at: {q:number,r:number}, poi: { type: string }, left: number }>} pois POI states (systems/pois.js)
 * @param {{ glint?: boolean, bodies?: boolean, top?: (h: {q:number,r:number}) => {x:number,y:number} }} [opts]
 *   `bodies: false` when the sites are 3D models: from POI_GLYPH_SIZE only the glint is drawn,
 *   just above the model's top (`top`, the screen point there)
 */
export function drawPois(ctx, view, pois, { glint: withGlint = true, bodies = true, top = null } = {}) {
  const s = view.size;
  if (s < POI_MIN_SIZE || pois.length === 0) return;
  const base = ctx.globalAlpha;

  if (!bodies && s >= GLYPH_SIZE) {
    // Attuned waystones cast a soft cool-azure aura over their hex, like the sanctuary's warm hearth glow.
    for (const p of pois) {
      if (p.poi.type !== 'waystone' || !p.attuned) continue;
      const c = hexToScreen(view, p.at);
      const glow = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, s * 1.55);
      glow.addColorStop(0, 'rgba(136,184,248,0.38)');
      glow.addColorStop(0.55, 'rgba(116,160,232,0.14)');
      glow.addColorStop(1, 'rgba(116,160,232,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(c.x, c.y, s * 1.55, 0, Math.PI * 2);
      ctx.fill();
    }
    if (!withGlint) return;
    const r = s * 0.21 * 0.42;
    ctx.beginPath();
    for (const p of pois) {
      if (!(p.left > 0) || p.poi.type === 'waystone' || p.poi.type === 'pass' || p.guard) continue;
      const c = top(p.at);
      glint(ctx, c.x, c.y, r);
    }
    ctx.fillStyle = 'rgb(240,212,140)';
    ctx.fill();
    ctx.lineWidth = Math.max(1, r * 0.25);
    ctx.strokeStyle = 'rgba(24,26,24,0.7)';
    ctx.stroke();
    // Guarded (Mastery-granting) sites wear a warm crimson-gold crest above the glint spot.
    let anyGuard = false;
    ctx.beginPath();
    for (const p of pois) {
      if (!(p.left > 0) || !p.guard) continue;
      anyGuard = true;
      const c = top(p.at);
      const gr = r * 1.35;
      ctx.moveTo(c.x, c.y - gr);
      ctx.lineTo(c.x + gr * 0.85, c.y);
      ctx.lineTo(c.x, c.y + gr);
      ctx.lineTo(c.x - gr * 0.85, c.y);
      ctx.closePath();
    }
    if (anyGuard) {
      ctx.fillStyle = 'rgb(228,118,92)';
      ctx.fill();
      ctx.lineWidth = Math.max(1.2, r * 0.35);
      ctx.strokeStyle = 'rgb(244,218,146)';
      ctx.stroke();
    }
    // Stirred sites (refreshed by landShift on set-out) wear a faint teal halo around the glint.
    let anyStirred = false;
    ctx.beginPath();
    for (const p of pois) {
      if (!(p.left > 0) || !p.stirred) continue;
      anyStirred = true;
      const c = top(p.at);
      ctx.moveTo(c.x + r * 1.9, c.y);
      ctx.arc(c.x, c.y, r * 1.9, 0, Math.PI * 2);
    }
    if (anyStirred) {
      ctx.lineWidth = Math.max(1.2, r * 0.32);
      ctx.strokeStyle = 'rgba(154,224,208,0.85)';
      ctx.stroke();
    }
    return;
  }

  if (s < GLYPH_SIZE) {
    const r = Math.max(3.5, s * 0.36);
    for (const p of pois) {
      const c = poiMarkCentre(view, p.at);
      if (isLandmark(p)) { drawLandmarkMark(ctx, c, s, p); continue; }
      ctx.beginPath();
      ctx.moveTo(c.x, c.y - r);
      ctx.lineTo(c.x + r * 0.8, c.y);
      ctx.lineTo(c.x, c.y + r);
      ctx.lineTo(c.x - r * 0.8, c.y);
      ctx.closePath();
      ctx.globalAlpha = base * (p.left > 0 ? 1 : 0.5);
      ctx.fillStyle = POI_COLOURS[p.poi.type];
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = OUTLINE;
      ctx.stroke();
    }
    ctx.globalAlpha = base;
    return;
  }

  const unit = s * 0.21; // glyph unit
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const p of pois) {
    const c = poiMarkCentre(view, p.at);
    const live = p.left > 0;
    const great = !!p.poi.great;
    const u = unit * (LANDMARK_GROW[p.poi.type] ?? 1);
    // A ruin's glyph grows with its ring (the hexes its walls stand on), up to a great ruin's.
    const grow = p.poi.type === 'ruins' ? 1 + 0.35 * ((p.poi.ring?.length ?? 0) / 6) : 1;
    ctx.beginPath();
    ctx.arc(c.x, c.y, u * 1.35 * (1 + (grow - 1) * 1.16), 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(12,16,14,0.6)';
    ctx.fill();

    ctx.globalAlpha = base * (live ? 1 : 0.55);
    ctx.lineWidth = Math.max(1, u * 0.14);
    ctx.strokeStyle = OUTLINE;
    switch (p.poi.type) {
      case 'ruins': ruins(ctx, c, u * grow, great); break;
      case 'camp': camp(ctx, c, u); break;
      case 'chest': chest(ctx, c, u, !live); break;
      case 'shrine': shrine(ctx, c, u, live); break;
      case 'cave': cave(ctx, c, u); break;
      case 'waystone': waystone(ctx, c, u, !!p.attuned); break;
      case 'anomaly': anomaly(ctx, c, u, live); break;
      case 'pass': pass(ctx, c, u, live); break;
      case 'lair': lair(ctx, c, u, live); break;
      case 'lookout': lookout(ctx, c, u, live); break;
    }
    ctx.globalAlpha = base;
    if (live && withGlint && p.poi.type !== 'waystone' && p.poi.type !== 'pass') {
      if (p.stirred) {
        ctx.beginPath();
        ctx.arc(c.x + u * 1.0, c.y - u * 0.95, u * 0.72, 0, Math.PI * 2);
        ctx.lineWidth = Math.max(1, u * 0.14);
        ctx.strokeStyle = 'rgba(154,224,208,0.85)';
        ctx.stroke();
      }
      ctx.beginPath();
      if (p.guard) {
        const gx = c.x + u * 1.0;
        const gy = c.y - u * 0.95;
        const gr = u * 0.52;
        ctx.moveTo(gx, gy - gr);
        ctx.lineTo(gx + gr * 0.85, gy);
        ctx.lineTo(gx, gy + gr);
        ctx.lineTo(gx - gr * 0.85, gy);
        ctx.closePath();
        ctx.fillStyle = 'rgb(228,118,92)';
        ctx.fill();
        ctx.lineWidth = Math.max(1, u * 0.14);
        ctx.strokeStyle = 'rgb(244,218,146)';
        ctx.stroke();
      } else {
        glint(ctx, c.x + u * 1.0, c.y - u * 0.95, u * 0.42);
        ctx.fillStyle = 'rgb(240,212,140)';
        ctx.fill();
      }
    }
  }
}

/** The pass: a stair climbing between two posts; `held`, a bar of its warden's light across the top. */
function pass(ctx, c, u, held) {
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const w = u * (1.0 - i * 0.16);
    ctx.rect(c.x - w, c.y + u * (0.72 - i * 0.42), w * 2, u * 0.42);
  }
  ctx.fillStyle = POI_COLOURS.cave;
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.rect(c.x - u * 0.62, c.y - u * 1.5, u * 0.22, u * 0.96);
  ctx.rect(c.x + u * 0.4, c.y - u * 1.5, u * 0.22, u * 0.96);
  ctx.fillStyle = POI_COLOURS.ruins;
  ctx.fill();
  ctx.stroke();
  if (held) {
    ctx.beginPath();
    ctx.rect(c.x - u * 0.62, c.y - u * 1.2, u * 1.24, u * 0.2);
    ctx.fillStyle = POI_COLOURS.shrine;
    ctx.fill();
    ctx.stroke();
  }
}

/**
 * Sites sighted from afar whose ground is still unknown (W05): pinned in
 * the fog as a silhouette. A dashed ring round the place, and its glyph
 * faded with no glint, over the dark the fog leaves (nothing of the land
 * around is drawn, so nothing hidden can be read from it).
 * @param {Array<{ at: {q:number,r:number}, poi: { type: string }, left: number }>} sites POI states
 */
export function drawSightedPois(ctx, view, sites) {
  const s = view.size;
  if (s < POI_MIN_SIZE || sites.length === 0) return;
  const u = Math.max(s * 0.21, 3.2);
  ctx.save();
  // The pin: a dashed ring round the glyph.
  ctx.beginPath();
  for (const p of sites) {
    const c = poiMarkCentre(view, p.at);
    const r = s < GLYPH_SIZE ? Math.max(5, s * 0.5) : u * 1.75;
    ctx.moveTo(c.x + r, c.y);
    ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
  }
  ctx.setLineDash([Math.max(2, s * 0.12), Math.max(2, s * 0.1)]);
  ctx.lineWidth = Math.max(1, s * 0.045);
  ctx.strokeStyle = 'rgba(222,212,186,0.75)';
  ctx.stroke();
  ctx.setLineDash([]);
  // The glyph, faded and without its glint.
  ctx.globalAlpha = 0.8;
  drawPois(ctx, view, sites.map((p) => ({ ...p, left: 0 })), { glint: false });
  ctx.restore();
}
