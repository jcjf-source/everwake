/**
 * The figures of what answers to the wanderer inside a cave or a ruin
 * beside its rooms (systems/mechanisms.js): a ruin's gates, its winch and
 * the strongbox behind the bars; a cave's sleeping beast and what it lies
 * on. Laid out for render/figurePlace.js `interiorFigures`, which draws the
 * rest. Pure, so it can be tested without WebGL.
 */
import { hexWorld } from './figurePlace.js';

/** A beast asleep: its figure let down onto its belly, head low (its guard's pose), sunk so its legs are under it. */
const ASLEEP = Object.freeze({
  wolf: Object.freeze({ stance: -1, sy: 0.72, sx: 1.04, sink: 0.11, top: 0.5, scale: 1.18 }),
  boar: Object.freeze({ stance: -1, sy: 0.72, sx: 1.04, sink: 0.1, top: 0.52, scale: 1.15 }),
  bear: Object.freeze({ stance: -1, sy: 0.64, sx: 1.06, sink: 0.14, top: 0.58, scale: 1.05 }),
});
/** Towards `to` from `from`, in world units: one hex's width is √3. */
const toward = (from, to) => {
  const a = hexWorld(from);
  const b = hexWorld(to);
  const d = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  return { x: (b.x - a.x) / d, z: (b.z - a.z) / d };
};

/**
 * @param {{ layout: object, works?: ReturnType<import('../systems/mechanisms.js').mechanismsOf> }} scene
 * @param {{ groundY: (h) => number, seen: (h) => boolean, veilOf: (h) => number }} at the ground's height at a hex, whether the hex has been seen, and how far it is veiled
 * @returns {Array<object>} figures (render/figurePlace.js Figure)
 */
export function mechanismFigures({ layout, works }, { groundY, seen, veilOf }) {
  if (!works) return [];
  const out = [];
  const stands = (h) => layout.tileAt(h)?.terrain !== 'ruinWall'; // (not under rubble: systems/collapse.js)

  // A gate stands in its doorway, on the edge between the room it shuts and the court it is seen from.
  for (const g of works.gates) {
    if (!seen(g.at) || !stands(g.at)) continue;
    const c = hexWorld(g.at);
    const way = toward(layout.court, g.at);
    out.push({
      key: works.raised ? 'gateRaised' : 'gateShut', x: c.x - way.x * 0.8, y: groundY(g.at), z: c.z - way.z * 0.8, turn: Math.atan2(way.x, way.z),
      veil: veilOf(g.at), lit: 0.6, bright: works.raised ? 0.95 : 1.15, ghost: false,
    });
  }

  // The strongbox, lit so that it shows between the bars.
  for (const n of layout.nooks) {
    if (n.kind !== 'strongbox' || !seen(n.at) || !layout.isWalkable(n.at)) continue;
    const c = hexWorld(n.at);
    const way = toward(layout.court, n.at);
    const taken = works.strongboxTaken;
    out.push({
      key: 'cellShelf', x: c.x + way.x * 0.47, y: groundY(n.at), z: c.z + way.z * 0.47, turn: Math.atan2(-way.x, -way.z),
      veil: veilOf(n.at), lit: taken ? 0 : 1, bright: taken ? 0.64 : 1, ghost: false,
    });
    out.push({
      key: taken ? 'chestOpen' : 'chest', x: c.x + way.x * 0.15, y: groundY(n.at), z: c.z + way.z * 0.15, turn: 0, veil: veilOf(n.at), lit: taken ? 0 : 0.9, bright: taken ? 0.6 : 1.1, ghost: false, scale: 0.95,
      ...(taken ? {} : { light: { color: 0xf0c870, power: 1.5, reach: 2.2, y: 0.4, pulse: 'breathe' } }),
    });
  }

  // The winch, against the far wall of its room.
  const w = works.winch;
  if (w && seen(w.at) && stands(w.at)) {
    const c = hexWorld(w.at);
    const way = toward(layout.court, w.at);
    out.push({
      key: works.raised ? 'winchWound' : 'winch', x: c.x + way.x * 0.42, y: groundY(w.at), z: c.z + way.z * 0.42, turn: Math.atan2(-way.x, -way.z),
      veil: veilOf(w.at), lit: works.raised ? 0.2 : 0.9, bright: works.raised ? 0.8 : 1.1, ghost: false,
      ...(works.raised ? {} : { light: { color: 0xffc37a, power: 1.2, reach: 1.8, y: 0.55, pulse: 'breathe' } }),
    });
  }

  // The sleeper, side on, and what it lies on before it.
  const s = works.sleeper;
  if (s && seen(s.at) && layout.isWalkable(s.at)) {
    const c = hexWorld(s.at);
    const y = groundY(s.at);
    const veil = veilOf(s.at);
    const way = toward(s.from, s.at);
    if (s.state === 'asleep') {
      const a = ASLEEP[s.beast];
      const x = c.x + way.x * 0.2;
      const z = c.z + way.z * 0.2 - 0.12;
      const turn = way.x > 0.2 ? Math.PI + 0.3 : -0.3; // (its head towards the way in)
      out.push({ key: s.beast, x, y: y - a.sink, z, turn, veil, lit: 0.3, bright: 1.15, ghost: false, stance: a.stance, sy: a.sy, sx: a.sx, scale: a.scale, tint: [1, 1.02, 1.1] });
      out.push({ key: 'sleepMark', x: x + (way.x > 0.2 ? -0.3 : 0.3), y: y + a.top, z, turn: 0, veil, lit: 1, bright: 1.1, ghost: false });
    }
    if (s.find) {
      const chest = s.beast === 'bear';
      out.push({
        key: chest ? 'chest' : 'salvageStash', x: c.x + (way.x > 0.2 ? -0.22 : 0.22), y, z: c.z + 0.46, // (before it, clear of its flank)
        turn: 0.2, veil, lit: 0.9, bright: 1.1, ghost: false, scale: chest ? 0.62 : 0.95,
        light: { color: 0xf0c870, power: 0.9, reach: 1.5, y: 0.35, pulse: 'breathe' },
      });
    }
  }
  return out;
}
