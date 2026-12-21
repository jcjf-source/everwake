import { hashInts } from '../core/rng.js';
import { findPath } from '../world/pathfinding.js';
import { hexDistance, hexRing } from '../world/hex.js';
import { engage, FOES, issue, maxHull, orders } from './naval.js';

export const PORTS = {
  gulls: ['reef', 'Pearl beds', 'A string of pearls glints in a rock pool.'],
  pines: ['corsair', 'Sail loft', 'The roof is gone. Oilskin still shelters the bolts of canvas.'],
  tide: ['eel', 'Whale grave', 'A long rib cage shelters a cache of amber.'],
  steps: ['corsair', 'Salt vault', 'Wax seals still hold on the salt merchants’ chests.'],
  bell: ['ghost', 'Bell tower', 'The clapper is cast from solid silver.'],
  crown: ['kraken', 'Sea arch', 'Below the arch, a golden crown hangs in a net of roots.'],
};
export const FITTINGS = {
  oak: ['Oak ribs', '+6 maximum hull'],
  barb: ['Barbed iron', '+1 harpoon damage'],
  felt: ['Felt wadding', 'Quieter powder'],
};

export function launch() {
  return {
    phase: 'dock', port: 'harbour', hull: 18, damage: [false, false, false], cargo: 0,
    bank: 0, wake: 0, upgrade: null, trip: 1, cleared: [], crown: false, victories: 0,
    dest: null, foot: null, looted: false, storm: false, battle: null, track: null, sheltered: false,
    note: 'The shipwright has one fitting ready. Choose it before you sail.',
  };
}
export const island = (world, id) => world.islands.find(i => i.id === id);

export function course(world, from, to) {
  const berth = id => island(world, id).landing.water;
  return findPath(berth(from), berth(to), { costOf: h => world.isSailable(h) ? 1 : Infinity }).path;
}

// A longer approach via the nearest sheltered water off the direct track.
// A* still has to clear every headland and reef on both legs.
export function approaches(world,s) {
  const direct = course(world,s.port,s.dest);
  const halfway = direct[Math.floor(direct.length/2)];
  const distance = h => Math.min(...direct.map(p => hexDistance(p,h)));
  const lee = hexRing(halfway,6)
    .filter(h => world.isSailable(h) && distance(h) >= 4)
    .sort((a,b) => shelter(b)-shelter(a))[0];
  function shelter(h) {
    const water = world.tileAt(h).sea;
    return (water === 'coastal' ? 20 : water === 'kelp' ? 15 : water === 'open' ? 5 : 0) + distance(h);
  }
  if (!lee) return { direct };
  const opts = { costOf: h => world.isSailable(h) ? 1 : Infinity };
  const first = findPath(direct[0],lee,opts).path;
  const second = findPath(lee,direct.at(-1),opts).path;
  return { direct, flank: first && second ? first.slice(0,-1).concat(second) : null };
}

export function hike(world, s) {
  const port = island(world, s.port);
  const goal = s.looted ? port.landing.land : s.port === 'crown'
    ? world.landmarks.find(p => p.id === 'arch').at : port.centre;
  return findPath(s.foot, goal, { costOf: h => world.tileAt(h)?.island === s.port && world.isWalkable(h) ? 1 : Infinity }).path;
}

const choice = (id, label, hint, disabled = false) => ({ id, label, hint, disabled });
const home = () => choice('harbour', 'Sail home', 'Bank cargo & refit');
const danger = s => s.wake >= 70;
export function voyageOrders(world, s) {
  switch (s.phase) {
    case 'dock': return Object.entries(FITTINGS).map(([id, [name, hint]]) => choice(id, name, hint));
    case 'chart': {
      const ports = Object.entries(PORTS).filter(([id]) => !s.cleared.includes(id))
        .map(([id, [kind]]) => choice(id, island(world, id).name, FOES[kind].name));
      if (s.port !== 'harbour') ports.push(home());
      return ports;
    }
    case 'route': {
      const { direct, flank } = approaches(world,s);
      const options = [choice('direct','Run downwind',(direct.length-1)+' hexes · Quiet')];
      if (flank) options.push(choice('flank','Flank the quarry',(flank.length-1)+' hexes · Loud'));
      return [...options, choice('back','Replot','Choose another port')];
    }
    case 'passage': return [
      choice('quiet', s.storm ? 'Reef sails' : 'Slip past', 'Quiet approach'),
      choice('wreck', 'Salvage wreck', '+2 cargo · Loud' + (s.storm ? ' · −2 hull' : ''), s.storm && s.hull <= 2),
    ];
    case 'battle': return orders(s);
    case 'shore': return [
      choice('land', 'Go ashore', PORTS[s.port][1]),
      choice('chart', 'Stay aboard', 'Plot next course'), home(),
    ];
    case 'walk': {
      const path = hike(world, s);
      if (path.length === 1 && !s.looted) return [
        choice('take', s.port === 'crown' ? 'Take the crown' : 'Load treasure', '+4 cargo · Loud'),
        choice('patch', 'Scavenge timber', 'Quiet · +6 hull & repair'),
      ];
      if (s.looted) return [choice('walk', 'Back to skiff', (path.length - 1) + ' hexes')];
      return [choice('walk','Walk inland',(path.length - 1) + ' hexes'),
        choice('board', 'Return aboard', 'Leave this island')];
    }
    case 'report': return [choice('again', 'Refit skiff', 'Begin another voyage')];
    default: return [];
  }
}

function dock(s, reason) {
  const won = s.crown && s.cargo > 0 && reason !== 'sunk';
  if (won) s.victories++;
  s.bank += s.cargo;
  s.note = (won ? 'The crown is home!' : reason === 'sunk' ? 'The skiff foundered. Fishers brought you home.'
    : reason === 'escaped' ? 'You escaped to Lantern Isle.' : 'Safely moored.') + ' Banked ' + s.cargo + ' cargo.';
  s.phase = 'report';
  s.port = 'harbour';
  s.storm = false;
  s.crown = won;
  s.cargo = 0;
}

function sail(world, s, dest, salvage) {
  const returning = dest === 'harbour';
  const path = returning ? course(world,s.port,dest) : s.track;
  const mid = path[Math.floor(path.length / 2)];
  const deep = world.tileAt(mid).sea === 'deep';
  const seed = hashInts(world.seedNumber, mid.q, mid.r, s.trip);
  s.dest = dest;
  if (salvage) {
    s.cargo += 2;
    if (s.storm) s.hull -= 2;
    s.wake += 16 + seed % 10;
  }
  s.wake = Math.min(99, s.wake + Math.ceil(path.length / 4));
  if (returning && !danger(s)) return dock(s, 'home');
  s.phase = 'battle';
  s.battle = engage(dest === 'harbour' ? 'reef' : PORTS[dest][0], seed, deep || s.storm);
  if (s.sheltered && !returning) s.battle.targets = [];
  s.note = returning ? 'Something followed your Wake home.'
    : s.sheltered ? 'You have the wind. They cannot strike this round.'
    : 'Red lanes strike at round end. Line up the bow with the gold mark.';
  s.track = null;
}

export function command(world, s, id) {
  if (s.phase === 'battle') {
    const report = issue(s, id);
    if (!report) return null;
    s.note = report.text;
    if (report.outcome === 'won') {
      s.cargo += s.dest === 'crown' ? 5 : 2;
      s.port = s.dest;
      s.cleared.push(s.port);
      if (s.port === 'harbour') dock(s, 'home');
      else {
        s.phase = 'shore';
        s.note = 'Victory. ' + island(world, s.port).line;
      }
    } else if (report.outcome) dock(s, report.outcome);
    return report;
  }
  if (!voyageOrders(world, s).some(o => o.id === id && !o.disabled)) return null;
  if (id === 'again') {
    const { bank, victories, trip } = s;
    Object.assign(s, launch(), { bank, victories, trip: trip + 1 });
  } else if (s.phase === 'dock') {
    s.upgrade = id;
    s.hull = maxHull(s);
    s.phase = 'chart';
    s.note = 'Bring the crown back to Lantern Isle. Gull Rock is a good first crossing.';
  } else if (id === 'harbour') {
    sail(world, s, id, false);
  } else if (id === 'back' || id === 'chart' || id === 'board') {
    s.phase = 'chart';
    s.storm = danger(s);
    s.note = 'Press on or bank the haul. A close Wake draws hunters on the return.';
  } else if (s.phase === 'chart') {
    s.dest = id;
    s.phase = 'route';
    s.storm = danger(s) || ['tide', 'bell', 'crown'].includes(id);
    s.note = 'Run straight in or beat around the flank. Flanking stirs the Wake but gives you a free opening round.';
  } else if (s.phase === 'route') {
    s.phase = 'passage';
    s.track = approaches(world,s)[id];
    s.sheltered = id === 'flank';
    if (s.sheltered) s.wake = Math.min(99,s.wake + 12 + hashInts(world.seedNumber,s.trip,s.track.length)%9);
    s.note = s.storm ? 'A wreck pitches in the squall. Powder carries farther in this weather.'
      : 'A merchant wreck drifts across the channel. Her hold lies open.';
  } else if (s.phase === 'passage') {
    sail(world, s, s.dest, id === 'wreck');
  } else if (id === 'land') {
    s.phase = 'walk';
    s.looted = false;
    s.foot = island(world, s.port).landing.land;
    s.note = island(world, s.port).line;
  } else if (id === 'walk') {
    s.foot = hike(world, s).at(-1);
    if (s.looted) {
      s.phase = 'chart';
      s.note = 'Back aboard. Your cargo is only safe once you get home.';
    } else s.note = PORTS[s.port][2];
  } else {
    if (id === 'take') {
      s.cargo += 4;
      s.crown = s.port === 'crown' || s.crown;
      s.wake = Math.min(99, s.wake + 16);
      s.note = 'The sea stirs as you lift the treasure.';
    } else {
      s.hull = Math.min(maxHull(s), s.hull + 6);
      s.damage.fill(false);
      s.note = 'Timber and tar. The skiff is patched.';
    }
    s.looted = true;
  }
  return { id };
}
