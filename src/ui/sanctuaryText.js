/**
 * The words of the sanctuary as a place (ui/sanctuaryPanel.js): the line on
 * the arrival card, each station's name and the short line under it that
 * says what is ready there, and the stores shown over the scene. Pure.
 */
import { STATIONS } from '../render/sanctuaryScene.js';

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** The station's name: "Workbench". */
export const stationName = (id) => STATIONS[id]?.name ?? id;

/**
 * The arrival card's line: how the expedition ended, in one sentence.
 * (The whole of it is at the hearth.)
 */
export function arrivalLine(r) {
  const turns = plural(r.turns ?? 0, 'turn', 'turns');
  if (r.outcome === 'defeated') return `You fell after ${turns}. What you carried is left where you fell.`;
  return `You came back after ${turns}, with everything you carried.`;
}

/**
 * The arrival card's four tiles: how far from home, how near the pass (or the turns), the Wake at its
 * peak, and the insight banked; a tile with a new best takes the place of the third when there is one.
 */
export function arrivalTiles(all, bests) {
  const by = (k) => all.find((t) => t.key === k);
  const out = [by('farthest'), by('pass') ?? by('turns'), by('wake'), by('insight')].filter(Boolean);
  const best = all.find((t) => bests.has(t.key) && !out.includes(t));
  if (best && out.length >= 3) out[2] = best;
  return out;
}

/** The arrival card in a new game, before the first expedition sets out. */
export function waitingCard() {
  return {
    kicker: 'Expedition 1 · ready',
    title: 'The sanctuary',
    line: 'Every expedition starts among these stones. Choose your look in the tent, then set out from the gate.',
  };
}

/** The card once you have gone on from the arrival: the place itself, and the expedition to come. */
export function homeCard(next) {
  return { kicker: `Before expedition ${next}`, title: 'The sanctuary' };
}

/**
 * What is said while the place answers a return (ui/sanctuaryPanel.js runRite): the insight banked, and a
 * station uncovered (a stone lit is ui/sagaText.js kindleCard). `ms`: how long each part is held, unless hurried.
 */
export const RITE = Object.freeze({
  ms: Object.freeze({ bank: 2600, stone: 3000, station: 3000 }),
  banked: (n) => ({ kicker: 'Banked', title: `+${n} insight`, line: 'What you learned out there rises into the stone. It is yours for good.' }),
  uncovered: (id) => (id === 'workbench'
    ? { kicker: 'Uncovered', title: 'The workbench', line: 'What you carry home can be made into tools that last, and cards for your pouch.' }
    : { kicker: 'Uncovered', title: 'The armoury', line: 'Gear, relics and what you have mastered are kept here between expeditions.' }),
});

/**
 * What a station's button says under its name. `v` is the sanctuary's view
 * (main.js), `ready` the counts ui/sanctuaryPanel.js keeps for the badges.
 */
export function stationStatus(id, v, ready = {}) {
  switch (id) {
    case 'tent': return 'Cloak, lantern, background';
    case 'workbench': {
      const parts = [];
      if (ready.research) parts.push(`${ready.research} to research`);
      if (ready.craft) parts.push(`${ready.craft} to craft`);
      return parts.length ? parts.join(' · ') : 'Nothing ready yet';
    }
    case 'stone': {
      const n = ready.learn ?? 0;
      return `${v.insight} insight${n ? ` · ${n} to learn` : ''}`;
    }
    case 'armoury': {
      const parts = [`Pouch ${v.pouch?.length ?? 0} of ${v.capacity ?? 0}`];
      if (ready.temper) parts.push(`${ready.temper} to temper`);
      return parts.join(' · ');
    }
    case 'hearth': return 'The full report';
    case 'gate': return `Expedition ${v.next}`;
    default: return '';
  }
}

/** The stores over the scene, in order: `[{ key, label, count }]` (materials from the pack; lore read, kept). */
export function storesOf(v) {
  const s = v.stores ?? {};
  return [
    { key: 'wood', label: 'Wood', count: s.wood ?? 0 },
    { key: 'stone', label: 'Stone', count: s.stone ?? 0 },
    { key: 'herbs', label: 'Herbs', count: s.herbs ?? 0 },
    { key: 'lore', label: 'Lore', count: s.lore ?? 0 },
  ];
}

/** The scene's description for a screen reader: the stones, and what has been built there. */
export function sceneLabel(toolNames) {
  return toolNames.length
    ? `The sanctuary: standing stones at dusk. Built here: ${toolNames.join(', ')}.`
    : 'The sanctuary: standing stones at dusk.';
}
