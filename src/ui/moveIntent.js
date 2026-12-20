/**
 * What a tap on the map means for movement. Pure; unit tested.
 *
 * Idle:
 *  - your own hex: inspect it (and clear any planned route);
 *  - a walkable neighbour: step there at once;
 *  - a farther walkable hex: plan a route and preview it;
 *  - the previewed destination again: travel the route;
 *  - impassable or unreachable hexes: explain why, nothing moves;
 *  - an unmapped hex (fog of war): select the nearest reachable mapped hex
 *    and preview a route to it (tap again to travel), or explain it is
 *    unexplored if no mapped hex nearer it can be reached; routes cross
 *    mapped hexes only;
 *  - an unmapped hex with a site sighted from afar on it (W05): preview a
 *    route to the mapped hex nearest it (tap the site again to travel), or,
 *    already as near as the map goes, say what it is. The walk goes on in
 *    legs until the site is in reach (W07, nextLegTowards), and tapping it
 *    again after a stop carries on;
 *  - an impassable hex with a resource node: in reach if adjacent, else
 *    preview a route to a hex next to it, or say there is no way to it;
 *  - a hex with an enemy in sight: inspect it and preview a route to a hex
 *    next to it; tap it again to walk there and set on it (beside you
 *    already: the second tap sets on it). Other routes go around enemies
 *    the player can see;
 *  - off the map: clear.
 * While travelling, a tap first stops travel. Tapping yourself, the
 * destination, or empty space only stops; any other hex is then handled as
 * an idle tap (retargeting).
 */
import { hexDistance, hexEquals } from '../world/hex.js';
import { planRoute, planTowards } from '../systems/movement.js';
import { planApproach } from '../systems/gathering.js';

/**
 * @typedef {{ q: number, r: number }} Hex
 * @typedef {{ destination: Hex, path: Hex[], cost: number, target?: Hex, towards?: boolean, hunt?: boolean }} RoutePreview
 *   `target`: a node the route goes next to, or a site it heads for (the route ends at `destination`);
 *   `towards` (W07): it heads for the site `target`, and walks on in legs until it is in reach;
 *   `hunt`: it goes next to the enemy on `target`, to set on it there.
 * @typedef {{ kind: 'clear' }
 *   | { kind: 'here' }
 *   | { kind: 'step', to: Hex }
 *   | { kind: 'preview', preview: RoutePreview }
 *   | { kind: 'travel', preview: RoutePreview }
 *   | { kind: 'impassable', at: Hex }
 *   | { kind: 'unreachable', at: Hex }
 *   | { kind: 'unexplored', at: Hex }
 *   | { kind: 'node', at: Hex }
 *   | { kind: 'approach', preview: RoutePreview }
 *   | { kind: 'blocked', at: Hex }
 *   | { kind: 'enemy', at: Hex, approach: RoutePreview | null }
 *   | { kind: 'attack', at: Hex }
 *   | { kind: 'towards', preview: RoutePreview }
 *   | { kind: 'sighted', at: Hex }} TapAction
 *   Sighted sites (W05): `towards` previews a route to the mapped hex nearest
 *   one (`target` the site; tap it again to travel); `sighted` says what it
 *   is when no mapped hex nearer it can be reached.
 *   Resource nodes on impassable hexes (stone on a mountain, fish in deep
 *   water): `node` it is in reach (inspect; gather with the Gather button);
 *   `approach` preview a route to a hex next to it (tap again to travel);
 *   `blocked` there is no mapped way to get next to it.
 *
 * @param {{ position: Hex, preview: RoutePreview | null, travelling: Hex | null,
 *   travelTarget?: Hex | null, knows?: (h: Hex) => boolean,
 *   nodeAt?: (h: Hex) => unknown, enemyAt?: (h: Hex) => unknown,
 *   stepCost?: (h: Hex) => number, maxReach?: number, selected?: Hex | null }} state
 *   `selected` is the hex the last tap selected (a second tap on an enemy beside you sets on it);
 *   `travelling` is the current destination while a route is being walked,
 *   and `travelTarget` the node it goes next to, if any;
 *   `knows` is map memory's isKnown (omitted: everything is mapped);
 *   `nodeAt` is truthy for a mapped hex with a node that still has gathers;
 *   `enemyAt` is truthy for a hex with an enemy the player can see;
 *   `stepCost` weights routes (systems/wake.js planningCost; omitted: terrain cost);
 *   `sightedAt` is truthy for an unmapped hex with a site sighted on it (W05).
 *   `maxReach` extends sighted-site routing for calls heard from farther away.
 * @param {Hex | null} tapped the map hex under the tap, or null if off the map
 * @returns {{ stop: boolean, action: TapAction | null }} `stop`: stop travel
 *   first; `action`: what to do next (null: nothing more).
 */
export function decideTap(world, state, tapped) {
  if (state.travelling) {
    const onlyStop = !tapped || hexEquals(tapped, state.position) || hexEquals(tapped, state.travelling)
      || (state.travelTarget && hexEquals(tapped, state.travelTarget));
    if (onlyStop) return { stop: true, action: null };
    const action = idleTap(world, { ...state, preview: null, selected: null }, tapped);
    if (action.kind === 'preview' && hexEquals(action.preview.destination, state.travelling)) {
      return { stop: true, action: null };
    }
    return { stop: true, action };
  }
  return { stop: false, action: idleTap(world, state, tapped) };
}

/**
 * The next leg of a walk towards the site at `site` (W07): a route to a
 * hex next to it once its hex is mapped, else to the mapped hex nearest it
 * (planTowards). Null when it is in reach (on it or beside it) or no leg
 * gets nearer. Each leg ends nearer the site than it began, so a walk
 * always ends.
 * @param {{ position: Hex, knows: (h: Hex) => boolean, enemyAt?: ((h: Hex) => unknown) | null,
 *   stepCost?: ((h: Hex) => number) | null, maxReach?: number }} state
 * @returns {RoutePreview | null}
 */
export function nextLegTowards(world, { position, knows, enemyAt = null, stepCost = null, maxReach }, site) {
  if (hexDistance(position, site) <= 1) return null;
  const leg = knows(site)
    ? planApproach(world, position, site, { knows, stepCost })
    : (() => { const w = planTowards(world, position, site, { knows, avoid: enemyAt, stepCost, maxReach }); return w.status === 'ok' ? w : null; })();
  if (!leg || leg.path.length === 0 || (enemyAt && leg.path.some((h) => enemyAt(h)))) return null;
  return { destination: leg.destination, target: { q: site.q, r: site.r }, towards: true, path: leg.path, cost: leg.cost };
}

/**
 * A tap on an enemy in sight: inspect it, with a route to a hex next to it
 * (`approach`, null if there is none or it is already beside you). Tapped
 * again: walk that route (`travel`, its preview marked `hunt`; the fight
 * starts on arrival), or, beside you and already selected, set on it.
 * A site's guard is fought from its site: the route goes into reach of the
 * site (on it or beside it), and `attack` there means the site's fight.
 */
function enemyTap(world, { position, preview, knows, enemyAt, stepCost, selected }, tapped) {
  // A site's guard (a hunt's lord, a keeper…) is fought from its site: the way goes into reach of that.
  const site = enemyAt(tapped)?.site ?? null;
  const goal = site ?? tapped;
  if (site ? hexDistance(site, position) <= 1 : hexDistance(tapped, position) === 1) {
    return selected && hexEquals(selected, tapped) ? { kind: 'attack', at: tapped } : { kind: 'enemy', at: tapped, approach: null };
  }
  // (Its site's ground not mapped yet: up beside the guard first; the walk goes on into reach as it comes into view, main.js.)
  const near = planApproach(world, position, goal, { knows, stepCost, avoid: enemyAt })
    ?? (site ? planApproach(world, position, tapped, { knows, stepCost, avoid: enemyAt }) : null);
  if (!near) return { kind: 'enemy', at: tapped, approach: null };
  const next = { destination: near.destination, target: { q: tapped.q, r: tapped.r }, hunt: true, path: near.path, cost: near.cost };
  if (preview?.hunt && preview.target && hexEquals(preview.target, tapped)) return { kind: 'travel', preview: next };
  return { kind: 'enemy', at: tapped, approach: next };
}

function idleTap(world, { position, preview, knows = null, nodeAt = null, enemyAt = null, stepCost = null, sightedAt = null, maxReach, selected = null }, tapped) {
  if (!tapped || !world.has(tapped)) return { kind: 'clear' };
  if (hexEquals(tapped, position)) return { kind: 'here' };
  // W07: the site a stopped walk was heading for: tap it again to walk on.
  if (knows && preview?.towards && preview.target && hexEquals(preview.target, tapped)) {
    const leg = nextLegTowards(world, { position, knows, enemyAt, stepCost, maxReach }, tapped);
    if (leg) return { kind: 'travel', preview: leg };
  }
  // W05: a site sighted from afar, its ground not mapped yet: head for it.
  if (knows && !knows(tapped) && sightedAt && sightedAt(tapped)) {
    const way = planTowards(world, position, tapped, { knows, avoid: enemyAt, stepCost, maxReach });
    if (way.status !== 'ok') return { kind: 'sighted', at: tapped };
    const next = { destination: way.destination, target: tapped, towards: true, path: way.path, cost: way.cost };
    const confirm = preview && preview.target && hexEquals(preview.target, tapped);
    return { kind: confirm ? 'travel' : 'towards', preview: next };
  }
  if (knows && !knows(tapped)) {
    const way = planTowards(world, position, tapped, {
      knows, avoid: enemyAt, stepCost, maxReach: Infinity, preferNearest: true,
    });
    if (way.status === 'ok') {
      const next = { destination: way.destination, path: way.path, cost: way.cost };
      const confirm = preview && !preview.target && hexEquals(preview.destination, way.destination);
      return { kind: confirm ? 'travel' : 'preview', preview: next };
    }
    return { kind: 'unexplored', at: tapped };
  }
  if (enemyAt && enemyAt(tapped)) return enemyTap(world, { position, preview, knows, enemyAt, stepCost, selected }, tapped);
  // A node on a hex nobody can stand on is gathered from next to it.
  if (nodeAt && !world.isWalkable(tapped) && nodeAt(tapped)) {
    if (hexDistance(tapped, position) === 1) return { kind: 'node', at: tapped };
    const near = planApproach(world, position, tapped, { knows, stepCost });
    if (!near) return { kind: 'blocked', at: tapped };
    const next = { destination: near.destination, target: tapped, path: near.path, cost: near.cost };
    const confirm = preview && preview.target && hexEquals(preview.target, tapped);
    return { kind: confirm ? 'travel' : 'approach', preview: next };
  }
  if (hexDistance(tapped, position) === 1) {
    return world.isWalkable(tapped) ? { kind: 'step', to: tapped } : { kind: 'impassable', at: tapped };
  }
  const route = planRoute(world, position, tapped, { knows, avoid: enemyAt, stepCost });
  if (route.status === 'impassable') return { kind: 'impassable', at: tapped };
  if (route.status !== 'ok') return { kind: 'unreachable', at: tapped };
  const next = { destination: tapped, path: route.path, cost: route.cost };
  const confirm = preview && hexEquals(preview.destination, tapped);
  return { kind: confirm ? 'travel' : 'preview', preview: next };
}
