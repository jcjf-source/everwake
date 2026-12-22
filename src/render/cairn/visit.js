import { HEART_LIGHTS } from '../sanctuaryScene.js';
import { wandererColours } from '../wandererLook.js';
import { sites, plots, tools, at, marks } from './plan.js';
import { skies } from './weather.js';

/** A small presentation snapshot, read from the same visit as the SVG.
 * Nothing here is persisted. Pending deeds only light on their rite. */
function cairnVisit(v, {
  stage = 'home', open = null, shown = [], pendingStones = [], pendingCandles = [],
  look, project = null, portrait = false, cue = null,
} = {}) {
  const equipment = v.armory?.worn ?? [];
  const worn = slot => {
    const def = equipment.find(w => w.slot === slot)?.def;
    return def?.base ?? def?.id ?? '';
  };
  const weapon = worn('weapon'), armour = worn('armor');
  const gear = new Set();
  if (weapon) gear.add(/staff|rod|spear|hook|javelin|maul/i.test(weapon) ? 'staff' : 'blade');
  if (armour) gear.add('armor');
  const offhand = worn('offhand');
  if (offhand) gear.add(['buckler', 'kiteShield'].includes(offhand) ? 'shield' : 'case');
  if (worn('charm')) gear.add('charm');
  const colours = wandererColours(look);
  const band = Math.max(0, Math.min(4, v.banner?.band ?? 0));
  return {
    stage, open, cue, portrait: open === 'tent' && portrait, shown: new Set(shown),
    built: new Set(v.buildings), tools: new Set(v.tools), gear,
    project: project && (Object.hasOwn(plots, project) || Object.hasOwn(tools, project) && v.tools?.includes(project)) ? project : null,
    band: band / 4, sky: skies[band] ?? skies[0],
    lost: stage === 'arrival' && v.report?.outcome === 'defeated',
    fire: .89 + .46 * (v.fire ?? 0), heart: HEART_LIGHTS[v.heart],
    cloak: colours.cloak, lantern: colours.lantern,
    mail: /ringMail|scaleCoat/i.test(armour),
    equipment: equipment.map(w => w.item ?? '').join('|'),
    ranks: new Map((v.upgrades ?? []).map(u => [u.id, u.level])),
    levels: new Map((v.research?.projects ?? []).filter(p => p.def.building).map(p => [p.id, p.level])),
    marks: new Set((v.saga ?? []).filter(s => s.lit && !pendingStones.includes(s.id)).map(s => s.id)),
    candles: new Set((v.candles ?? []).filter(c => c.lit && !pendingCandles.includes(c.country)).map(c => c.country)),
  };
}

// Mesh names double as pick targets. Prop taps open the corresponding
// workbench page. The visible station buttons remain the keyboard path.
function destination(mesh, visit) {
  if (!mesh || visit.stage === 'rite') return null;
  const [kind, key] = mesh.split(':');
  let station = kind, prop = null;
  if (kind === 'build' || kind === 'tool') {
    if (!(kind === 'build' ? visit.built : visit.tools).has(key)) return null;
    station = 'workbench';
    prop = key;
  }
  if (kind === 'mark') station = key === 'warden' ? 'stone' : 'gate';
  if (kind === 'rune') station = 'stone';
  if (kind === 'lamp') {
    if (!visit.candles.has(key)) return null;
    station = 'hearth';
  }
  if (kind === 'heart') {
    if (!visit.heart) return null;
    station = 'armoury';
  }
  if (kind === 'look' || kind === 'gear' || kind === 'wanderer') return visit.shown.has('tent') ? { station: 'tent', prop: null, portrait: true } : null;
  if (!visit.shown.has(station)) return null;
  if (kind === 'lamp') return { station, country: key };
  if (kind === 'mark') return { station, stone: key };
  if (kind === 'rune') return { station, upgrade: key };
  return { station, prop };
}

/** Yaw in radians. Keep the arch and tent fronts legible when zooming. */
function framing(visit, motion = true) {
  if (visit.stage === 'rite') {
    const cue = motion && visit.cue;
    if (cue === 'bank') return { centre: [-.76, .95, .2], zoom: 1.68, yaw: -.06, pitch: .34 };
    if (cue === 'candle') return { centre: [-1.91, .74, .76], zoom: 2.63, yaw: .16, pitch: .36 };
    if (Object.hasOwn(marks, cue)) {
      const [x, y, z, h, yaw] = marks[cue];
      return { centre: [x * .86, y + h * .44, z * .86], zoom: 2.06, yaw: yaw * .45, pitch: .31 };
    }
    if (Object.hasOwn(sites, cue)) {
      return { centre: sites[cue].centre, zoom: 1.65, yaw: sites[cue].yaw * .35, pitch: .33 };
    }
    return { centre: [0, .08, 0], zoom: 1, yaw: 0, pitch: .389 };
  }
  if (visit.portrait) return { centre: [1.34, .895, .171], zoom: 5.01, yaw: -.261, pitch: .19 };
  if (visit.open === 'workbench' && visit.project) {
    if (tools[visit.project]) {
      const [x, y, z] = tools[visit.project];
      return { centre: [x, y + .25, z], zoom: 3.4, yaw: x < 0 ? .37 : -.32, pitch: .392 };
    }
    const [x, y, z] = plots[visit.project].at;
    return { centre: [x * .63, y + .62, z - .84], zoom: 1.86, yaw: x < 0 ? .14 : -.16, pitch: .54 };
  }
  const place = sites[visit.open];
  if (!place) return { centre: [0, .071, 0], zoom: 1, yaw: 0, pitch: .389 };
  const yaw = { hearth: .05, stone: .18, gate: 0, armoury: -.235, workbench: .188, tent: .53 };
  return { centre: place.centre, zoom: place.zoom, yaw: yaw[visit.open], pitch: visit.open === 'gate' ? .276 : .345 };
}

// The pass is much farther away than the island. Keep translation inside the
// painted margins, including at the extremes of a drag in a close-up.
function horizonTransform({ centre, zoom, yaw, pitch }) {
  const x = Math.max(-5, Math.min(5, yaw * 4.3 - centre[0] * .32));
  const scale = 1 + Math.max(0, Math.log(zoom)) * .065;
  // The top bleed covers 2.2% of the image at rest. Scaling around the
  // middle supplies extra room to look up when approaching the gate.
  const limit = Math.min(4, 2.2 + (scale - 1) * 50);
  const y = Math.max(-2, Math.min(limit, 1.35 + (.389 - pitch) * 10 + centre[1] * .32));
  return `translate3d(${x.toFixed(2)}%, ${y.toFixed(2)}%, 0) scale(${scale.toFixed(3)})`;
}

// Only actual changes in the game trigger effects. Reopening a save, previewing
// another site or clicking an unaffordable action cannot replay one.
function celebration(previous, next) {
  if (!previous) return null;
  const earned = (a, b) => [...a].find(key => !b.has(key));
  if (next.stage === 'rite') {
    const id = earned(next.marks, previous.marks);
    if (marks[id]) {
      const [x, y, z, h] = marks[id];
      return { at: [x, y + .25 * h, z + .23], size: .5 };
    }
  }
  if (!next.open || previous.open !== next.open) return null;
  if (next.open === 'workbench') {
    const plot = earned(next.built, previous.built);
    if (plots[plot]) return { at: plots[plot].at, size: 1, building: plot };
    const improved = [...next.levels].find(([id, n]) => n > (previous.levels.get(id) ?? 0))?.[0];
    if (plots[improved]) return { at: plots[improved].at, size: .8 };
    const tool = earned(next.tools, previous.tools);
    if (tools[tool]) return { at: tools[tool], size: .44 };
  }
  if (next.open === 'stone' && [...next.ranks].some(([id, n]) => n > (previous.ranks.get(id) ?? 0))) {
    return { at: at(sites.stone, 0, .59, .4), size: .46, frost: true };
  }
  if (next.open === 'armoury' && next.equipment !== previous.equipment) {
    return { at: at(sites.armoury, -.28, .73, 1.17), size: .62 };
  }
  return null;
}

export { cairnVisit, destination, framing, horizonTransform, celebration };
