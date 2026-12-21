/** One watch at a time. Only issuing an order advances the fight. */
import { hashInts } from '../core/rng.js';

export const FOES = {
  reef: { name: 'Reefstalker', hp: 18, attack: 'Fangs', weak: 'Eye', pattern: [1, 2, 3], power: 2 },
  corsair: { name: 'Ash Corsair', hp: 22, attack: 'Round shot', weak: 'Magazine', pattern: [2, 1, 4], power: 2 },
  eel: { name: 'Stormcaller', hp: 20, attack: 'Lightning', weak: 'Gills', pattern: [3, 1, 2], power: 2 },
  ghost: { name: 'Ghost Galleon', hp: 26, attack: 'Grave fire', weak: 'Lantern', pattern: [4, 2, 3], power: 3 },
  kraken: { name: 'Crown Kraken', hp: 34, attack: 'Tentacles', weak: 'Heart', pattern: [2, 4, 3], power: 3 },
};
export const LANES = 7;
export const STATIONS = ['Helm', 'Guns', 'Bow'];
export const DAMAGE = ['Snared', 'Flooding', 'Broken'];
export const MAX_CREW = 4;
export const maxHull = ship => ship.upgrade === 'oak' ? 24 : 18;
export const wakeWord = n => n >= 100 ? 'Breached' : n >= 70 ? 'Close' : n >= 34 ? 'Stirred' : 'Calm';
export const lanes = b => [b.pos - b.facing, b.pos, b.pos + b.facing];
const inside = n => n >= 0 && n < LANES;
const clamp = n => Math.max(1, Math.min(LANES - 2, n));

function forecast(b) {
  const foe = FOES[b.kind];
  const roll = hashInts(b.seed, b.round);
  const width = foe.pattern[(b.round - 1) % foe.pattern.length];
  b.enemy = clamp(b.pos + (roll % 3) - 1);
  b.weak = b.enemy + (roll >>> 6) % 3 - 1;
  // Lock the salvo before the helm moves. Split shots leave a gap in the middle.
  const spread = width === 2 ? [-1, 1] : width === 4 ? [-2, -1, 1, 2] : width === 3 ? [-1, 0, 1] : [0];
  b.targets = spread.map(d => b.pos + d).filter(inside);
  b.power = foe.power + Number(width === 1) + Math.floor((b.round-1)/6);
  if (b.kind === 'kraken' && b.hp <= foe.hp/2) b.power++;
  if (b.kind === 'eel' && b.round % 3 === 2) b.power += 3;
  b.crew = MAX_CREW;
  b.used = [];
  b.guard = 0;
}

export function engage(kind, seed, rough = false) {
  const b = { kind, seed, rough, hp: FOES[kind].hp, pos: 3, facing: 1, round: 1, shots: 0 };
  forecast(b);
  return b;
}

// Each order supplies its own live preview to both UI and simulator.
export function orders(ship) {
  const b = ship.battle;
  if (!b) return [];
  if (b.breach) return [
    { id: 'cut', label: 'Cut cargo', hint: 'Lose all cargo and escape', cost: 0, disabled: !ship.cargo },
    { id: 'dive', label: 'Run the gauntlet', hint: ship.hull > 6 ? 'Lose 6 hull and escape' : 'Lethal · lose skiff and cargo', cost: 0 },
  ];
  const [helm, guns, bow] = ship.damage;
  const tip = lanes(b)[2];
  const aligned = Math.abs(tip - b.enemy) <= 1;
  const direct = tip === b.weak;
  const spear = (direct ? 6 : 3) + Number(ship.upgrade === 'barb');
  const salvo = 3 * Math.max(0, 3 - Math.abs(b.pos - b.enemy)) + Number(Math.abs(b.weak - b.pos) <= 1);
  const once = id => b.used.includes(id);
  const move = helm ? 2 : 1;
  const list = [
    ['left', '← Port', move, 'Shift left', b.pos === 1],
    ['turn', 'Come about', 1, 'Swap bow & helm'],
    ['right', 'Starboard →', move, 'Shift right', b.pos === LANES - 2],
    ['spear', 'Harpoon', 2, bow ? 'Mend bow' : !aligned ? 'Align bow' : spear + ' hit · Quiet', bow || !aligned, spear],
    ['guns', 'Broadside', 2, guns ? 'Pump first' : !salvo ? 'Align hull' : salvo + ' hit · Thunderous', guns || !salvo, salvo],
    ['chain', 'Chain shot', 2, guns ? 'Pump first' : '2 + stop fire · Loud', guns || !b.targets.length, 2],
    ['guard', 'Brace', 1, 'Block 3 this round'],
    ['repair', 'Damage control', 2, ship.damage.some(Boolean) ? 'Clear all · +2 hull' : '+2 hull',
      !ship.damage.some(Boolean) && ship.hull === maxHull(ship)],
    ['flee', 'Break off', 4, 'Sea tow · lose cargo'],
    ['end', 'End round', 0, 'Take fire'],
    ...STATIONS.map((name,i) => ['fix'+i, 'Mend '+name, 1, DAMAGE[i], !ship.damage[i]]),
  ];
  return list.map(([id, label, cost, hint, blocked, hit]) => {
    const spent = once(id);
    return { id, label, cost, hit, hint: spent ? 'Used' : hint,
      disabled: !!blocked || spent || cost > b.crew };
  });
}

export function incoming(ship) {
  const b = ship.battle;
  const struck = lanes(b).map(lane => b.targets.includes(lane));
  let guard = b.guard;
  const harm = struck.map(hit => {
    if (!hit) return 0;
    const absorbed = Math.min(guard,b.power);
    guard -= absorbed;
    return b.power-absorbed;
  });
  const flood = Number(ship.damage[1]);
  return { struck, harm, flood, loss: harm.reduce((a,b)=>a+b,flood) };
}

// Mutates only a live ship, never on rejected input. Return the result for the voyage.
export function issue(ship, id) {
  const order = orders(ship).find(o => o.id === id);
  if (!order || order.disabled) return null;
  const b = ship.battle;
  b.crew -= order.cost;
  const report = { id, text: order.label };
  if (['cut', 'dive', 'flee'].includes(id)) {
    if (id === 'dive') ship.hull -= 6;
    else ship.cargo = 0;
    if (b.breach) ship.wake = 45;
    report.outcome = 'escaped';
  } else if (id === 'end') {
    const { harm, loss, flood } = incoming(ship);
    ship.hull -= loss;
    const faults = [];
    harm.forEach((hit, i) => {
      if (hit) {
        ship.damage[i] = true;
        faults.push(STATIONS[i] + ' ' + DAMAGE[i].toLowerCase());
      }
    });
    report.text = [loss ? 'Lost ' + loss + ' hull' + (flood ? ' (1 leak)' : '') : 'Hull safe', ...faults].join(' · ');
    b.round++;
    forecast(b);
  } else {
    if (!['left', 'right', 'turn'].includes(id)) b.used.push(id);
    if (id === 'left') b.pos--;
    if (id === 'right') b.pos++;
    if (id === 'turn') b.facing *= -1;
    if (id === 'guard') b.guard = 3;
    if (id.startsWith('fix')) ship.damage[Number(id.at(-1))] = false;
    if (id === 'repair') {
      ship.damage.fill(false);
      ship.hull = Math.min(maxHull(ship), ship.hull + 2);
    }
    if (id === 'chain' || id === 'guns') {
      const roll = hashInts(b.seed, b.round, ++b.shots);
      ship.wake += (id === 'chain' ? 12 + roll % 10 : 27 + roll % 19)
        + (b.rough ? 6 : 0) - (ship.upgrade === 'felt' ? 7 : 0);
      if (id === 'chain') b.targets = [];
    }
    if (order.hit) {
      b.hp = Math.max(0, b.hp - order.hit);
      report.text += ' · ' + order.hit + ' damage';
      // The deep can steal even a killing blow.
      if (ship.wake >= 100) {
        b.breach = true;
        report.text = 'The Leviathan swallows your quarry. Its jaws turn towards you.';
      } else if (!b.hp) report.outcome = 'won';
    }
  }
  if (ship.hull <= 0) {
    ship.hull = ship.cargo = 0;
    report.outcome = 'sunk';
  }
  if (report.outcome) ship.battle = null;
  return report;
}
