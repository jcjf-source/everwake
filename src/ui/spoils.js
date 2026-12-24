/**
 * The spoils of a fight, held up: what a fight that was won left that the
 * wanderer keeps (a lord's trophy above all; a relic, such as the Hound's;
 * gear it dropped), and how each is shown. This decides what is shown, in
 * which words and when; ui/spoilsPanel.js shows it, css/loot.css draws it
 * and audio/sfx.js sounds it.
 *
 * A title over the map (ui/momentCard.js) passes by itself, and after a
 * fight it passed behind the pick that follows, unseen. Spoils do not pass:
 * each is held up, alone, until it is taken (`TAKE`), and then goes to the
 * Pack. They come before the pick a fight pays, one at a time, the greatest
 * first.
 *
 * They stand on the fanfare ladder (ui/lootOpening.js): gear on the rung of
 * its rarity, a relic as an epic, a trophy at the top (legendary, and
 * `crown`: it is the one thing that is kept through every death). The light
 * round it climbs the rungs to its own (`climb`), then it rises (`revealAt`)
 * with its sound, and can be taken (`readyAt`). A tap before that skips the
 * climb and takes nothing. With reduced motion it is simply there.
 *
 * Pure; unit tested.
 */
import { TROPHIES, trophyDef } from '../data/trophies.js';
import { ENEMY_TYPES } from '../data/enemies.js';
import { COUNTRIES } from '../data/countries.js';
import { relicDef } from '../data/relics.js';
import { itemDef, rarityOf, slotOf } from '../data/items.js';
import { relicName, catchText, RELIC_RARITY, RELIC_LABEL } from './relicText.js';
import { bonusText, describeBundle, SLOT_NAMES } from './itemText.js';
import { FANFARE, LADDER, REVEAL, SEAL_TAP_SOUND, climbOf } from './lootOpening.js';

/** The button that takes what is held up. */
export const TAKE = 'Take';
/** What the Pack's list of trophies is called (ui/inventoryPanel.js). */
export const TROPHIES_HEADING = 'Trophies · always active';

/** After it has risen, how long before it can be taken (ms): long enough to be seen, and for a second tap not to take it unread. */
export const TAKE_AFTER = 420;
/** Taken: how long it flies to the Pack (ms), and when the next is shown or the map is given back (css/loot.css agrees). */
export const FLY_MS = 520;
export const TAKEN_MS = 950;
/** How long the Pack's button stays lit once something has landed in it (ms; css/loot.css `spoils-got`). */
export const GOT_MS = 1500;

const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const rank = (tier) => Math.max(0, FANFARE.indexOf(tier));
const KIND_ORDER = Object.freeze(['trophy', 'relic', 'gear']);

/** A lord's trophy, from its `lordSlain` event (systems/lords.js). */
export function trophySpoil(e) {
  const t = TROPHIES[e.enemy];
  const lords = e.won && e.of ? ` · ${e.won} of ${e.of} lords` : '';
  return {
    kind: 'trophy', id: e.enemy, tier: 'legendary', crown: true,
    kicker: `${ENEMY_TYPES[e.enemy]?.name ?? 'A lord'} has fallen`,
    rank: 'Trophy · always active · no slot needed',
    title: t?.name ?? e.enemy,
    line: t?.about ?? '',
    also: `${e.insight ? `+${e.insight} insight, banked` : ''}${e.insight ? lords : lords.slice(3)}`,
  };
}

/**
 * A relic, from its `relicFound` event (systems/relics.js).
 * @param {{ relic: string, slotted?: boolean }} e
 * @param {{ known?: boolean, hound?: boolean, victory?: boolean }} [ctx] `known`: its catch is known; `hound`: the Hound left it
 */
export function relicSpoil(e, { known = false, hound = false, victory = false } = {}) {
  return {
    kind: 'relic', id: e.relic, tier: RELIC_RARITY, crown: false,
    kicker: hound ? 'The Hound is dead' : victory ? 'After the fight' : 'Relic found',
    rank: RELIC_LABEL,
    title: relicName(e.relic),
    line: relicDef(e.relic) ? `${relicDef(e.relic).upside} Catch: ${catchText(e.relic, known)}` : '',
    also: e.slotted ? 'Automatically equipped and active' : 'Inactive. All slots full. Swap relics in your Pack.',
  };
}

/** A piece of gear, as ui/gearNews.js gearGained tells it (`{ id, name, rarity, count }`). */
export function gearSpoil(g) {
  const rarity = FANFARE.includes(g.rarity) ? g.rarity : rarityOf(g.id) ?? 'common';
  const slot = SLOT_NAMES[slotOf(g.id)] ?? null;
  return {
    kind: 'gear', id: g.id, tier: rarity, crown: false,
    kicker: 'After the fight',
    rank: `${rarity === 'common' ? 'Gear' : `${cap(rarity)} gear`}${slot ? ` · ${slot}` : ''}`,
    title: `${g.name ?? itemDef(g.id)?.name ?? g.id}${g.count > 1 ? ` ×${g.count}` : ''}`,
    line: cap(bonusText(g.id)),
    also: 'In your pack',
  };
}

/** What a wonder left (systems/wonders.js wonderGift), from its `wonderAnswered` event: a piece of gear, held up. */
export function wonderGiftSpoil(e) {
  return { ...gearSpoil({ id: e.gift, name: itemDef(e.gift).name, rarity: rarityOf(e.gift), count: 1 }), kicker: `${e.name} leaves something` };
}

/** Show the Wolf Stones' actual haul once, on the relic reveal or in the scene if the teeth are already carried. */
export function wolfStonesOutcome(events) {
  const scene = events.find((e) => e.type === 'eventResolved' && e.event === 'lairWolfStones');
  if (!scene) return null;
  const reveal = events.some((e) => e.type === 'relicFound');
  const taken = describeBundle(scene.found);
  const left = describeBundle(events.find((e) => e.type === 'packFull')?.left ?? {});
  const lines = [!reveal && `You already carry ${relicName('twinFang')}`, taken && `+${taken}`, left && `${left} left behind`].filter(Boolean);
  return { reveal, text: scene.text, lines };
}

/**
 * Every new relic and wonder's gift, plus trophies and gear from victories, the greatest first. The supplies it left are told under the first (`more`).
 * @param {Array<{ type: string }>} events the turn's events
 * @param {{ gear?: Array<{ id: string, name: string, rarity: string, count: number }>, relics?: Array<{id: string, slotted: boolean}>, relicKnown?: (id: string) => boolean }} [ctx]
 *   `gear`: the gear the turn brought (ui/gearNews.js gearGained); `relicKnown`: is a relic's catch known
 * @returns {Array<{ kind: 'trophy' | 'relic' | 'gear', id: string, tier: string, crown: boolean, kicker: string, rank: string,
 *   title: string, line: string, also: string, more?: string }>}
 */
export function spoilsOf(events, { gear = [], relics = [], relicKnown = () => false } = {}) {
  const ended = events.find((e) => e.type === 'battleEnded');
  const victory = ended?.outcome === 'won';
  const hound = events.some((e) => e.type === 'houndSlain');
  const out = [];
  for (const e of events) {
    if (victory && e.type === 'lordSlain' && TROPHIES[e.enemy]) out.push(trophySpoil(e));
    else if (e.type === 'wonderAnswered' && e.gift && itemDef(e.gift)) out.push(wonderGiftSpoil(e));
    else if (e.type === 'relicFound' && e.poi !== 'remains' && relicDef(e.relic)) {
      const spoil = relicSpoil(e, { victory, known: relicKnown(e.relic), hound: hound && e.from === 'hound' });
      const active = relics.filter((r) => r.slotted).map((r) => relicName(r.id));
      if (active.length) spoil.also += `\nEquipped · ${active.join(' + ')}`;
      out.push(spoil);
    }
  }
  if (!victory) {
    const scene = out.length && wolfStonesOutcome(events);
    if (scene) out[0].more = [scene.text, ...scene.lines].join(' · ');
    return out;
  }
  // Gear chosen from a pick has been looked at already: only what simply came.
  // (A wonder's gift is held up as its own.)
  const gifts = new Set(events.filter((e) => e.type === 'wonderAnswered' && e.gift).map((e) => e.gift));
  if (!events.some((e) => e.type === 'rewardPicked')) for (const g of gear) if (!gifts.has(g.id)) out.push(gearSpoil(g));
  out.sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || rank(b.tier) - rank(a.tier));
  if (out.length) {
    const rest = Object.fromEntries(Object.entries(ended.loot ?? {}).filter(([id]) => !slotOf(id)));
    const more = describeBundle(rest);
    if (more) out[0] = { ...out[0], more: `Also taken: ${more}` };
  }
  return out;
}

/** A spoil of `kind` to look at with no fight (main.js `everwakeSpoils`): the trophy of lord `id`, relic `id`, or the piece of gear `id`; null if there is none. */
export function sampleSpoil(kind, id) {
  if (kind === 'trophy') return TROPHIES[id] ? trophySpoil({ enemy: id, insight: 40, won: 1, of: COUNTRIES.length }) : null;
  if (kind === 'relic') return relicDef(id) ? relicSpoil({ relic: id, slotted: true }, { hound: true }) : null;
  if (kind === 'gear') return rarityOf(id) ? gearSpoil({ id, name: itemDef(id).name, rarity: rarityOf(id), count: 1 }) : null;
  return null;
}

/**
 * When a spoil is shown: the light's climb, its rising, and its sounds.
 * @param {{ tier: string, kind: string }} spoil
 * @param {{ motion?: boolean }} [opts] `motion` false: it is simply there (reduced motion)
 * @returns {{ tier: string, climb: Array<{ tier: string, at: number }>, revealAt: number, readyAt: number,
 *   sounds: Array<{ name: string, at: number }> }} times in ms from when it is put up
 */
export function beatOf(spoil, { motion = true } = {}) {
  const tier = FANFARE.includes(spoil.tier) ? spoil.tier : 'common';
  const { climb, climbMs } = motion ? climbOf(tier) : { climb: [], climbMs: 0 };
  const sounds = [];
  for (let i = 1; i < climb.length; i++) sounds.push({ name: SEAL_TAP_SOUND, at: climb[i].at });
  // Gear has its own sound (audio/sfx.js `gear`), under its rarity's.
  if (spoil.kind === 'gear') sounds.push({ name: 'gear', at: climbMs });
  const sting = LADDER[tier].sting;
  if (sting) sounds.push({ name: sting, at: climbMs + (spoil.kind === 'gear' ? 120 : 0) });
  return { tier, climb, revealAt: climbMs, readyAt: climbMs + (motion ? REVEAL.rise + TAKE_AFTER : TAKE_AFTER), sounds };
}

/**
 * The Pack's rows of trophies, in the order they were won: `[{ id, name, about, isNew }]`.
 * @param {string[]} held the lords' types (`game.progress.trophies`)
 * @param {(id: string) => boolean} [isNew] won since the Pack was last looked at
 */
export function trophyRows(held, isNew = () => false) {
  return (held ?? []).filter((id) => trophyDef(id)?.name).map((id) => ({ id, name: trophyDef(id).name, about: trophyDef(id).about, isNew: !!isNew(id) }));
}
