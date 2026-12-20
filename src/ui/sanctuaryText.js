/**
 * The words of the sanctuary as a place (ui/sanctuaryPanel.js): the line on
 * the arrival card, each station's name and the short line under it that
 * says what is ready there, and the stores shown over the scene. Pure.
 */
import { STATIONS } from '../render/sanctuaryScene.js';
import { homeYieldText } from './expeditionText.js';

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** The station's name: "Workbench". */
export const stationName = (id) => STATIONS[id]?.name ?? id;

/**
 * The arrival card's line: how the expedition ended, in one sentence.
 * (The whole of it is at the hearth.)
 */
export function arrivalLine(r) {
  const turns = plural(r.turns ?? 0, 'turn', 'turns');
  if (r.outcome === 'defeated') return `You fell after ${turns}. Your proofs and mastery are safe. Temporary techniques stay behind.`;
  return `You came back after ${turns}, with everything you carried.`;
}

// Quest Insight was credited at the time of the deed. Keep it distinct
// from what the player brought home and from the Ledger's banked amount.
function questRewards(r) {
  return (r?.kept ?? []).filter((k) => k.kind === 'quest' && k.insight > 0);
}

export function arrivalRewards(r, second = 0, third = null) {
  const carry = typeof second === 'number' ? second : (typeof third === 'number' ? third : 0);
  const hearts = typeof second === 'object' ? second : third;
  const h = r?.heart;
  const returned = h && !h.left && !h.lost && hearts?.rows.find((row) => row.kind === h.kind && row.owned);
  const quests = questRewards(r);
  const insight = quests.reduce((sum, q) => sum + q.insight, 0);
  const from = quests.length === 1 && quests[0].id === 'home' ? 'First safe return' : 'From quests';
  const bonus = homeYieldText(r);
  return [
    carry ? `Choose ${plural(carry, 'free technique', 'free techniques')} for your next trip` : '',
    returned ? `Armoury › Hearts · ${returned.name} (${returned.set ? 'active' : 'stored'})\n${returned.text}` : '',
    returned && !h.gained ? `Duplicate Heart · +${h.insight} insight` : '',
    insight ? `${from} · +${insight} insight` : '',
    bonus ? `From your buildings · ${bonus}` : '',
  ].filter(Boolean).join('\n');
}

/**
 * The arrival card's four tiles: how far from home, how near the pass (or the turns), the Wake at its
 * peak, and the insight banked; a tile with a new best takes the place of the third when there is one.
 */
export function arrivalTiles(all, bests, report) {
  const by = (k) => all.find((t) => t.key === k);
  // A short first walk can pay the home quest without earning field Insight.
  // Show what was mapped beside that reward instead of a contradictory "+0".
  const insight = by('insight');
  const last = insight?.count === 0 && questRewards(report).length ? by('mapped') : insight;
  const out = [by('farthest'), by('pass') ?? by('turns'), by('wake'), last].filter(Boolean);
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
    ? { kicker: 'Uncovered', title: 'The workbench', line: 'Raise buildings that reward safe returns, make lasting tools or craft cards for your pouch.' }
    : { kicker: 'Uncovered', title: 'The armoury', line: 'Manage gear, relics and your pouch here. Set an anomaly Heart to gain its power.' }),
});

/**
 * What a station's button says under its name. `v` is the sanctuary's view
 * (main.js), `ready` the counts ui/sanctuaryPanel.js keeps for the badges.
 */
export function stationStatus(id, v, ready = {}) {
  switch (id) {
    case 'tent': return 'Look, background';
    case 'workbench': {
      const parts = [];
      if (ready.build) parts.push(`${ready.build} to build`);
      if (ready.research) parts.push(`${ready.research} to research`);
      if (ready.craft) parts.push(`${ready.craft} to craft`);
      return parts.length ? parts.join(' · ') : 'Nothing ready yet';
    }
    case 'stone': {
      // What insight can do now: upgrades to learn, and techniques to master or hone (the stone keeps mastery).
      const parts = [];
      if (ready.learn) parts.push(`${ready.learn} to learn`);
      if (ready.hone) parts.push(`${ready.hone} to master or hone`);
      return parts.length ? parts.join(' · ') : `${v.insight} insight`;
    }
    case 'armoury': {
      const parts = [`Pouch ${v.pouch?.length ?? 0} of ${v.capacity ?? 0}`];
      const count = v.hearts?.rows.filter((row) => row.owned).length;
      if (count) parts.unshift(plural(count, 'Heart', 'Hearts'));
      if (ready.temper) parts.push(`${ready.temper} to temper`);
      return parts.join(' · ');
    }
    case 'hearth': return 'The full report';
    case 'gate': return `Expedition ${v.next}`;
    default: return '';
  }
}

/**
 * **What your insight holds**, as one line over the Insight stone's lists: the upgrades learned and the
 * techniques mastered and honed for good. So the power insight buys is said in one place, and not only as rows
 * that go once they are bought. '' with nothing yet. (Tempered gear is not counted: a piece's affix levels do
 * not say which were tempered and which it was found with.)
 * `v`: the sanctuary's view (`upgrades`: systems/progression.js upgradeView; `mastery`: systems/deck.js masteryView).
 */
export function insightBought(v) {
  const parts = [];
  for (const u of v.upgrades ?? []) if ((u.level ?? 0) > 0) parts.push(`${u.def?.name ?? u.id} ${u.level}`);
  const mastered = (v.mastery?.mastered ?? []).length;
  const honed = (v.mastery?.mastered ?? []).filter((m) => m.honed).length;
  if (mastered) parts.push(`${mastered} ${mastered === 1 ? 'technique' : 'techniques'} mastered${honed ? `, ${honed} honed for good` : ''}`);
  return parts.length ? `Your insight holds: ${parts.join(' · ')}.` : '';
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

const PASS = {
  dawn: 'Dawn lights the mountains beyond the standing stones.',
  dusk: 'Dusk settles over the stones and the distant tower.',
  moon: 'A crescent moon and the northern lights hang over the pass.',
  rain: 'Rain sweeps across the pass through shafts of sunlight.',
  storm: 'A red storm breaks over the mountains. Wind drives rain past the gate.',
};

/** The painting stays at dusk. The 3D view has the sky of this return. */
export function sceneLabel(toolNames, sky = null) {
  if (sky) {
    const built = toolNames.length ? ` The clearing holds ${toolNames.join(', ')}.` : '';
    return `The Cairn. ${PASS[sky]}${built} Drag to turn or use the station buttons.`;
  }
  const built = toolNames.length ? ` Built here: ${toolNames.join(', ')}.` : '';
  return `The sanctuary: standing stones at dusk.${built}`;
}
