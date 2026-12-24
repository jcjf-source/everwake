/**
 * Text for the event panel (W02; design: docs/EXPLORATION_REWORK.md §6):
 * the scene, each option as a button (greyed with what it needs when it
 * can't be taken), and the outcome. Pure; unit tested.
 *
 * Since W03 events happen in the game (systems/sites.js), and an outcome
 * is told from what its effects actually did (`applied`, describeApplied)
 * rather than as written.
 *
 * Since W04 a reward is a pick of 1 of 3 (`pickView`), and relics have
 * names (ui/relicText.js).
 *
 * Tools have names since W13 (data/research.js); any other id without a
 * name is shown by a readable form of it ("filterMask" → "Filter mask").
 */
import { BATTLE_MODIFIERS } from '../data/battleModifiers.js';
import { describeLeadApplied } from './leadText.js';
import { anomalyDef } from '../data/anomalies.js';
import { itemNoun, describeBundle, effectText, weaponBar } from './itemText.js';
import { battleCardDef, cardAs, canHone } from '../data/battleCards.js';
import { ENEMY_TYPES } from '../data/enemies.js';
import { relicDef } from '../data/relics.js';
import { loreDef } from '../data/lore.js';
import { toolDef, PROJECTS } from '../data/research.js';
import { cardTags } from '../data/battleCards.js';
import { describeUses } from './pouchText.js';
import { itemDef, rarityOf } from '../data/items.js';
import { openingOf } from './lootOpening.js';
import { itemIcon, bundleIcon, coinIcon, relicIcon, roomIcon, roomImage, iconImage } from './iconArt.js';
import { catchText, RELIC_RARITY, RELIC_LABEL } from './relicText.js';
import { glyphDef } from '../data/glyphs.js';
import { EVENTS } from '../data/events.js';
import { prizeText } from './poiText.js';
import { MASTERY } from '../data/expeditionTuning.js';
import { wakeAmount } from './wakeText.js';

/** "filterMask" → "Filter mask". */
export function idName(id) {
  const words = String(id).replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase();
  return words[0].toUpperCase() + words.slice(1);
}

/**
 * One unmet need (systems/events.js missingFor) in words:
 * "Rope", "2 wood (you have 1)", "12 health (you have 8)".
 */
export function describeNeed(m) {
  switch (m.kind) {
    case 'items': return `${m.need} ${itemNoun(m.id, m.need)} (you have ${m.have})`;
    case 'minHealth': return `${m.need} health (you have ${m.have})`;
    case 'minWake': return `The Heart sleeps until the land is Restless (Wake ${m.need}; it is ${m.have})`;
    case 'noHeart': return 'You carry a Heart already';
    // The stair's seals (systems/keepers.js): each is broken by beating the keeper of a fallen keep.
    case 'seals': return `${m.need} of the stair’s ${m.of} seals broken (${m.have === 0 ? 'none is' : `${m.have} ${m.have === 1 ? 'is' : 'are'}`}): beat the keepers of the fallen keeps`;
    case 'relic': return relicDef(m.id)?.name ?? idName(m.id);
    case 'tool': return toolDef(m.id)?.short ?? idName(m.id);
    case 'knowledge': return loreDef(m.id)?.title ?? idName(m.id);
    default: return idName(m.id);
  }
}

/** What an option still needs, as one line: "Needs Rope and 2 wood (you have 1)", or null. */
export function describeNeeds(missing) {
  if (!missing.length) return null;
  const parts = missing.map(describeNeed);
  const list = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`;
  return `Needs ${list}`;
}

/**
 * The option buttons (systems/events.js optionsOf), in order:
 * `{ index, key, text, risk, need, enabled, label }`. `key` is the number
 * key that takes it (1–4); `need` is set only for an option that can't be
 * taken; `label` is the button's accessible name.
 */
export function optionButtons(options) {
  return options.map((o) => {
    const need = o.available ? null : describeNeeds(o.missing);
    // An option that is sure to fight says the terms of the fight after its risk (systems/events.js sureTerms).
    const risk = [o.risk, ...(o.terms ?? []).map((id) => BATTLE_MODIFIERS[id].name)].filter(Boolean).join(' · ') || null;
    const label = [`${o.index + 1}. ${o.label}`, risk, need].filter(Boolean).join('. ');
    return { index: o.index, key: o.index + 1, text: o.label, risk, need, enabled: o.available, label };
  });
}

/**
 * What kind of thing an option is, for the mark on its button. Only what the
 * option already says of itself, so nothing hidden is given away:
 *  - 'locked': it can't be taken yet;
 *  - 'tool': it asks for something you have (a tool, items, health, knowledge);
 *  - 'fight': every way it can go starts a fight;
 *  - 'leave': it does nothing, however it goes (or only settles the Wake: leaving a site be);
 *  - 'risk': it names a risk;
 *  - 'act': anything else.
 * @param {object} option the event's option (data/events.js)
 * @param {boolean} available
 */
export function optionNature(option, available = true) {
  if (!available) return 'locked';
  // (A lift asks only for the hour and a free hand: it uses nothing, and it is the riskiest thing on the card.)
  if (option.requires && !Object.keys(option.requires).every((k) => k === 'minWake' || k === 'noHeart' || k === 'seals')) return 'tool';
  const outcomes = option.outcomes ?? [];
  if (outcomes.length && outcomes.every((o) => (o.effects ?? []).some((e) => 'battle' in e))) return 'fight';
  if (outcomes.length && outcomes.every((o) => (o.effects ?? []).every((e) => 'settle' in e))) return 'leave';
  return option.risk ? 'risk' : 'act';
}

/** What a `reward` effect's pick is called on an option's chip. */
const POOL_CHIP = Object.freeze({
  satchel: 'Supplies', cache: 'A cache', reliquary: 'A relic', materials: 'Materials',
  technique: 'A technique', hone: 'Hone a card', cut: 'Cut a card', master: 'Prove a technique',
});
const POOL_GLYPH = Object.freeze({ reliquary: 'relic', technique: 'card', hone: 'card', cut: 'card', master: 'learn' });

/**
 * The chips one effect stands for, before they are merged across an
 * option's outcomes: `[{ key, glyph?, icon?, text, tone, n? }]`. `key` says
 * which chips are the same thing in two outcomes (so one can be sure and
 * the other a maybe); `n` is a number to merge by (health, Wake).
 */
function effectChips(effect) {
  const [kind, v] = Object.entries(effect)[0];
  switch (kind) {
    case 'reward': return [{ key: `reward:${v}`, glyph: POOL_GLYPH[v] ?? 'find', text: POOL_CHIP[v] ?? 'A find', tone: 'gain' }];
    case 'items': return Object.entries(v).map(([id, n]) => (n > 0
      ? { key: `item+:${id}`, icon: itemIcon(id), text: bundleText({ [id]: n }).replace(/^/, '+'), tone: 'gain' }
      : { key: `item-:${id}`, icon: itemIcon(id), text: bundleText({ [id]: -n }).replace(/^/, '−'), tone: 'loss' }));
    case 'heal': return [{ key: 'heal', glyph: 'health', n: v, tone: 'gain' }];
    case 'damage': return [{ key: 'damage', glyph: 'health', n: v, tone: 'loss' }];
    case 'wake': return [{ key: v > 0 ? 'wake' : 'settle', n: Math.abs(v), tone: v > 0 ? 'wake' : 'settle' }];
    case 'settle': return [{ key: 'settle', n: 4, tone: 'settle', text: 'The land settles' }];
    case 'battle': return [{ key: 'battle', glyph: 'fight', text: `Fight: ${v.enemies.map((id) => ENEMY_TYPES[id]?.name ?? idName(id)).join(', ')}`, tone: 'fight' }];
    case 'card': return [{ key: `card:${v}`, glyph: 'card', text: battleCardDef(v)?.name ?? idName(v), tone: 'gain' }];
    case 'blueprint': return [{ key: 'blueprint', glyph: 'learn', text: 'A blueprint', tone: 'gain' }];
    case 'teach': return [{ key: 'teach', glyph: 'learn', text: 'A technique, for good', tone: 'gain' }];
    case 'glyph': return [{ key: 'glyph', glyph: 'learn', text: 'A warden’s mark', tone: 'gain' }];
    case 'inscription': return [{ key: 'inscription', glyph: 'learn', text: 'Copy the marks', tone: 'gain' }];
    case 'relic': return [{ key: `relic:${v}`, glyph: 'relic', text: relicDef(v)?.name ?? idName(v), tone: 'gain' }];
    case 'lead': return [{ key: 'lead', glyph: 'map', text: 'A lead', tone: 'gain' }];
    case 'lore': return [{ key: 'lore', glyph: 'learn', text: 'Lore', tone: 'gain' }];
    case 'study': return [{ key: 'study', glyph: 'learn', text: `Learn the ${(anomalyDef(v)?.name ?? idName(v)).toLowerCase()}`, tone: 'gain' }];
    case 'lift': return [{ key: 'lift', glyph: 'relic', text: 'A Heart, for good if you get it home', tone: 'gain' }, { key: 'heartfall', glyph: 'stir', text: 'The field wakes', tone: 'loss' }];
    case 'reveal': return [{ key: 'reveal', glyph: 'map', text: 'Maps the land', tone: 'gain' }];
    case 'pass': return [{ key: 'pass', glyph: 'find', text: 'Opens the way', tone: 'gain' }];
    case 'home': return [{ key: 'home', glyph: 'map', text: 'End this expedition safely', tone: 'gain' }];
    case 'spawn': return [{ key: 'spawn', glyph: 'stir', text: 'Something stirs', tone: 'loss' }];
    case 'chain': return [{ key: 'chain', glyph: 'more', text: v === 'stairDescent' ? 'Walk through the cliff' : 'More to it', tone: 'plain' }];
    default: return [];
  }
}

/** A merged chip's words, from the numbers its outcomes carry (`ns`, at least one). */
function chipWords(c, ns) {
  const lo = Math.min(...ns);
  const hi = Math.max(...ns);
  const span = lo === hi ? `${lo}` : `${lo}–${hi}`;
  switch (c.key) {
    case 'heal': return `+${span} health`;
    case 'damage': return `−${span} health`;
    // The Wake is told in words, never as a number (docs/GAME_DESIGN.md).
    case 'wake': return cap(wakeAmount(hi));
    case 'settle': return c.text ?? (hi >= 4 ? 'The land settles' : 'The land settles a little');
    default: return c.text;
  }
}

/** The order chips are shown in: what you get first, then what it costs. */
const TONE_ORDER = Object.freeze({ gain: 0, fight: 1, loss: 2, wake: 3, settle: 4, plain: 5 });

/**
 * What an option will do, as chips (`{ glyph?, icon?, text, tone, maybe }`),
 * read from its outcomes as written. A chip every outcome shares is sure; one
 * that only some outcomes have is a `maybe`: a gamble shows what may happen,
 * never how likely it is. What a follow-up scene holds is not given away
 * (a `chain` is only "More to it"). At most `max` chips, the sure ones first.
 * @param {object} option the event's option (data/events.js)
 */
export function optionChips(option, max = 4) {
  const outcomes = option.outcomes ?? [];
  if (!outcomes.length) return [];
  const merged = new Map();
  outcomes.forEach((o, i) => {
    const seenHere = new Set();
    for (const e of o.effects ?? []) {
      for (const c of effectChips(e)) {
        const m = merged.get(c.key) ?? { ...c, ns: [], in: new Set() };
        if (c.n !== undefined) {
          // Two of the same in one outcome add up (two Wake effects are one cost).
          if (seenHere.has(c.key)) m.ns[m.ns.length - 1] += c.n; else m.ns.push(c.n);
        }
        m.in.add(i);
        seenHere.add(c.key);
        merged.set(c.key, m);
      }
    }
  });
  return [...merged.values()]
    .map((m) => ({
      glyph: m.glyph ?? (m.key === 'wake' ? 'wake' : m.key === 'settle' ? 'settle' : undefined),
      icon: m.icon, tone: m.tone,
      text: m.ns.length ? chipWords(m, m.ns) : m.text,
      maybe: m.in.size < outcomes.length,
    }))
    .sort((a, b) => (a.maybe - b.maybe) || (TONE_ORDER[a.tone] - TONE_ORDER[b.tone]))
    .slice(0, max)
    .map(({ glyph, icon, ...rest }) => ({ ...rest, ...(glyph ? { glyph } : {}), ...(icon ? { icon } : {}) }));
}

/** The word on an option's left, by its nature (optionNature): what kind of choice it is, before it is read. */
export const NATURE_TAG = Object.freeze({ fight: 'Fight', risk: 'Risky', tool: 'Uses', locked: 'Locked', leave: 'Leave', act: null });

/**
 * The scene: `{ title, text, hint, options }` (options from optionButtons,
 * each with its `nature`: optionNature, its `tag`: NATURE_TAG, and its
 * `chips`: optionChips). `hint` is the event's one-line hint, shown in place
 * of the text when the scene is folded (a kind of site met before).
 */
export function sceneView(event, options) {
  return {
    title: event.title,
    text: event.text,
    hint: event.hint ?? null,
    options: optionButtons(options).map((b) => {
      const option = event.options[b.index] ?? {};
      const nature = optionNature(option, b.enabled);
      const chips = optionChips(option);
      // A leave option's risk line ("The land settles") is said by its chip.
      const risk = nature === 'leave' && chips.length ? null : b.risk;
      const said = chips.map((c) => (c.maybe ? `maybe ${c.text}` : c.text)).join(', ');
      return { ...b, risk, nature, tag: NATURE_TAG[nature], chips, label: said ? `${b.label}. ${said}` : b.label };
    }),
  };
}

/**
 * How an outcome's line reads, for its colour: 'loss' (health lost, things
 * lost, a fall), 'wake' (the land stirs), 'fight', 'gain' (anything found,
 * learned or healed) or 'plain'.
 */
export function lineTone(line) {
  if (/^−\d+ health|^Lost:|You fall|left behind|but you carry one already/.test(line)) return 'loss';
  if (/Wake|the land hears you|Something stirs/.test(line)) return 'wake';
  if (/^A fight:/.test(line)) return 'fight';
  if (/^\+\d+ health|^Found:|^Taken:|^Card:|^Relic:|^Blueprint:|^You learn|joins your deck|is honed|is mapped|in your journal|^A (find|blueprint|technique|lead)|^Lore|^One of the wardens|^Marks/.test(line)) return 'gain';
  return 'plain';
}

/** What each kind of place is called over its scene. */
const PLACE_KICKER = Object.freeze({ travel: 'On the way', spoils: 'After the fight', lead: 'A lead followed' });

/**
 * The line over a scene's title: the kind of place and its name
 * ("Ruins · Fallen watchtower"), or where a scene with no place happens.
 * @param {{ kind: string, typeName?: string | null, name?: string | null }} place
 */
export function placeKicker(place) {
  if (PLACE_KICKER[place.kind]) return PLACE_KICKER[place.kind];
  return [place.typeName, place.name].filter(Boolean).join(' · ') || 'A place';
}

/** Why an option was refused (systems/events.js resolveOption), for the panel's message line. */
export function describeRefused(result) {
  if (result.reason === 'unmet') return `${describeNeeds(result.missing)}.`;
  return 'That isn’t something you can do here.';
}

const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const itemKind = (id) => itemDef(id)?.kind ?? null;

/** describeBundle, with rations read as one ration each ("1 ration"), as ui/campText.js does. */
const bundleText = (bundle) => describeBundle(bundle).replace(/(^|\D)1 rations\b/, '$11 ration');

const signed = (n) => (n > 0 ? `+${n}` : `−${-n}`);

/**
 * One effect as the outcome lists it, or null for one that says nothing on
 * its own (`chain`: the scene goes on). These describe the effect as
 * written; the task that applies it may report what actually happened
 * instead (a heal capped at full health, say).
 */
export function describeEffect(effect) {
  const [kind, v] = Object.entries(effect)[0];
  switch (kind) {
    case 'items': {
      const gained = Object.fromEntries(Object.entries(v).filter(([, n]) => n > 0));
      const lost = Object.fromEntries(Object.entries(v).filter(([, n]) => n < 0).map(([id, n]) => [id, -n]));
      return [bundleText(gained) && `Found: ${bundleText(gained)}`, bundleText(lost) && `Lost: ${bundleText(lost)}`]
        .filter(Boolean).join(' · ') || null;
    }
    case 'heal': return `${signed(v)} health`;
    case 'damage': return `${signed(-v)} health`;
    case 'wake': return `${signed(v)} Wake`;
    case 'reward': return 'A find to choose from';
    case 'battle': return `A fight: ${v.enemies.map((id) => ENEMY_TYPES[id]?.name ?? idName(id)).join(', ')}`;
    case 'card': return `Card: ${battleCardDef(v)?.name ?? idName(v)}`;
    case 'blueprint': return 'A blueprint';
    case 'teach': return 'A technique, learned for good';
    case 'glyph': return 'One of the wardens’ marks, learned';
    case 'inscription': return 'Marks, copied into your journal';
    case 'relic': return `Relic: ${relicDef(v)?.name ?? idName(v)}`;
    case 'lead': return 'A lead, noted in your journal';
    case 'lore': return 'Lore, noted in your journal';
    case 'study': return `You learn how the ${(anomalyDef(v)?.name ?? idName(v)).toLowerCase()} works`;
    case 'lift': return 'You carry the Heart · the field wakes behind you';
    case 'reveal': return 'The land around is mapped';
    case 'pass': return 'The way is opened';
    case 'home': return 'Return home safely';
    case 'spawn': return `Something stirs nearby: ${ENEMY_TYPES[v]?.name.toLowerCase() ?? idName(v).toLowerCase()}`;
    default: return null; // chain
  }
}

/** Text for an outcome with none of its own. */
export const QUIET_OUTCOME = 'You move on.';

/**
 * The outcome (systems/events.js resolveOption result):
 * `{ text, lines, next }`. `lines` say what it did (from `lines` if the
 * caller passes what actually happened, else from the effects as written);
 * `next` is the Continue button: "Fight" when a battle starts (`fight`),
 * "Go on" when the scene chains on. `pick` is the pool of the pick that
 * follows (or true for a find): the way further in and the deck picks say
 * what they are.
 */
export function outcomeView(result, lines = null, { fight = false, pick = false } = {}) {
  const said = lines ?? result.effects.map(describeEffect).filter(Boolean);
  let next = { text: 'Continue', label: 'Continue: leave this place' };
  if (fight) next = { text: 'Fight', label: 'Fight: the battle begins' };
  else if (pick === 'rooms') next = { text: 'Look further in', label: 'Look further in: the place goes on' };
  else if (pick === 'technique') next = { text: 'What you learned', label: 'What you learned: a technique to take from the fight' };
  else if (pick === 'hone' || pick === 'cut') next = { text: 'Choose a card', label: 'Choose a card from your deck' };
  else if (pick === 'sentry') next = { text: 'What they left', label: 'What they left: a swap, a hone or silver' };
  else if (pick === 'master') next = { text: 'Choose mastery', label: 'Prove a technique or rank up a mastered one' };
  else if (pick) next = { text: 'Choose a find', label: 'Choose a find: pick one of what you found' };
  else if (result.chain) next = { text: 'Go on', label: 'Go on: the scene continues' };
  return { text: result.text ?? QUIET_OUTCOME, lines: said, next };
}

const cardName = (id) => battleCardDef(id)?.name ?? idName(id);
const cardLine = (a) => `Card: ${cardName(a.card)}${a.left ? ' (your pouch is full)' : ''}`;
const blueprintLine = (id) => (id ? `Blueprint: ${cardName(id)}` : 'A blueprint, but there is nothing left here you don’t know');
const relicName = (id) => relicDef(id)?.name ?? idName(id);
const relicLine = (a) => {
  if (a.slotted === null) return `The ${relicName(a.relic)}, but you carry one already`;
  return `Relic: ${relicName(a.relic)}${a.slotted ? ' (equipped)' : ' (inactive, all slots full)'}`;
};

/**
 * What one effect did in the game (systems/sites.js `applied`), as a line,
 * or null when there is nothing to say (a fight with no room for it).
 */
export function describeApplied(a) {
  switch (a.kind) {
    case 'items': return describeEffect({ items: a.items });
    case 'heal': return a.amount > 0 ? `${signed(a.amount)} health` : 'You are already at full health';
    case 'damage': return `${signed(-a.amount)} health`;
    case 'reward': return null; // the pick that follows says what it offers
    case 'card': return cardLine(a);
    case 'blueprint': return blueprintLine(a.blueprint);
    case 'teach': return a.technique
      ? `You learn ${cardName(a.technique)}: it can turn up after your fights from now on`
      : 'There is nothing here you don’t already know';
    case 'glyph': {
      const g = a.glyph ? glyphDef(a.glyph) : null;
      return g ? `You learn one of the wardens’ marks: ${g.mark} means “${g.word}”` : 'There is no mark here you don’t already know';
    }
    case 'inscription': return a.already ? 'You have these marks in your journal already' : 'The marks are in your journal';
    case 'room': return a.wake > 0 ? 'You go further in, and the land hears you' : 'You go further in';
    case 'technique': return `${cardName(a.card)} joins your deck for this expedition`;
    // The turn's insightEarned event supplies the amount.
    case 'proofInsight': return `${cardName(a.card)} was already proven. You keep the proof`;
    case 'hone': return `${cardName(a.card)} is honed for this expedition: ${cardAs(a.card, true)?.about ?? ''}`;
    case 'cut': return `You put ${cardName(a.card)} out of your deck`;
    case 'swap': return `${cardName(a.card)} joins your deck and one ${cardName(a.out)} leaves it`;
    case 'silver': return `+${a.silver} silver in the ship’s bank`;
    case 'master':
      // Mastery ranks (systems/deck.js): II is honed for good, III second nature.
      if (a.rank === 2) return `${cardName(a.card)} rises to rank II: it starts honed on every expedition from now on`;
      if (a.rank === 3) return `${cardName(a.card)} rises to rank III, second nature: it no longer takes a place among your mastered techniques, and counts twice towards its disciplines`;
      return `${cardName(a.card)} is proven: master it at the Insight stone for ${MASTERY.cost[battleCardDef(a.card)?.rarity] ?? MASTERY.cost.common} insight to choose your starting copies`;
    case 'relic': return relicLine(a);
    case 'reveal': return a.mapped > 0 ? `The land around is mapped (${a.mapped} ${a.mapped === 1 ? 'hex' : 'hexes'})` : 'The land around is already on your map';
    case 'spawn': return a.at ? describeEffect({ spawn: a.enemy }) : null;
    case 'battle': return a.enemies.length ? describeEffect({ battle: { enemies: a.enemies } }) : null;
    case 'lead': case 'lore': return describeLeadApplied(a); // W12
    case 'pass': return 'The stair is open, for good';
    case 'home': return 'You return to the sanctuary';
    case 'doorLeft': return 'The door is marked on your map: it will wait for you';
    case 'doorShut': return 'The door is marked on your map: it will hear you again on your next expedition';
    case 'skipSpoils': return [a.heal > 0 ? `+${a.heal} health` : null, a.insight > 0 ? `+${a.insight} insight` : null].filter(Boolean).join(', ');
    default: return null;
  }
}

/** The outcome panel's lines for what an outcome did. */
export const appliedLines = (applied) => applied.map(describeApplied).filter(Boolean);

/** Effects whose own events tell them in the readout (`cardFound`, `blueprintLearned`, `battleStarted`, `relicFound`). */
const toldElsewhere = (a) => a.kind === 'card' || a.kind === 'battle' || (a.kind === 'relic' && a.slotted !== null) || (a.kind === 'blueprint' && a.blueprint)
  || (a.kind === 'lore' && !a.already) || (a.kind === 'lead' && a.placed) // W12: loreFound, leadFound
  || (a.kind === 'teach' && a.technique) // techniqueLearned
  || (a.kind === 'master' && (a.proven || a.rank)) // techniqueProven, masteryRanked
  || (a.kind === 'glyph' && a.glyph) || (a.kind === 'inscription' && !a.already) || a.kind === 'room'; // glyphLearned, inscriptionCopied, the Wake

/**
 * The readout for a scene's events (systems/sites.js), or null for any
 * other event: `eventResolved` names the option taken and what it did;
 * `eventContinued` what the rest of it did after a battle won;
 * `eventAbandoned` that the rest was lost; `travelEvent` (W07) that one
 * happened on the way.
 */
export function describeSceneEvent(e) {
  const lines = (applied) => applied.filter((a) => !toldElsewhere(a)).map(describeApplied).filter(Boolean);
  switch (e.type) {
    case 'eventResolved': return [e.label, ...lines(e.applied)].join(' · ');
    case 'eventContinued': return lines(e.applied).join(' · ');
    // (Leaving the way further into a ruin is turning back, not leaving a find behind.)
    case 'rewardPicked': return [
      e.picked ? null : e.pool === 'rooms' ? 'You turn back for the open air'
        : e.applied?.some((a) => a.kind === 'skipSpoils') ? 'You catch your breath' : e.pool === 'cut' ? 'You keep every card' : 'You take nothing',
      ...lines(e.applied),
    ].filter(Boolean).join(' · ');
    case 'eventAbandoned': return e.outcome === 'fled' ? 'You got away, and left the rest behind' : '';
    case 'travelEvent': return `On the way: ${e.title.charAt(0).toLowerCase()}${e.title.slice(1)}`;
    default: return null;
  }
}

// ---------------------------------------------------------------- reward picks (W04)

/** What each pool's pick says above its choices. */
export const POOL_TEXT = Object.freeze({
  satchel: 'A few useful things. Take one.',
  cache: 'A cache someone meant to come back for. Take one thing.',
  reliquary: 'Old things, set aside with care. Take one.',
  materials: 'More than you can carry. Take one bundle.',
  rooms: 'Going further in wakes the land a little more; what lies deeper is better. Choose a way, or leave.',
  technique: 'Take one copy for this expedition only. You can hold one of each technique, or up to three once mastered.',
  hone: 'Hone one card for this expedition: every copy plays better.',
  cut: 'Cut one card for this expedition: what matters comes round sooner.',
  sentry: 'Your land deck is full enough that one more card would only slow it. Take one of these.',
  master: `Once you prove a card, you can master it at the Sanctuary’s Insight stone even if you fall. Mastering it lets you choose 0–${MASTERY.maxCopies} starting copies.`,
});

/** What the trade (a `cut` pick with `trade`) asks first, and what it says above its cards once one is to go. */
export const TRADE_ASK = 'The technique is in your deck, and so is everything you had. You can also cut one card, so the rest come round sooner.';
export const TRADE_TEXT = 'The card you choose leaves your deck for the rest of this expedition.';
/** What a lone beast's spoils say above their choices (a `satchel` pick with `spoils`). */
export const SUPPLIES_TEXT = 'A small fight pays in small things: take one. Packs, guards and elites teach techniques.';

/** The numbers a card's hone changes, read from the card as it is and as it would be. */
const DIFF_FIELDS = Object.freeze([
  ['attack', (d) => d.attack?.bonus, (v) => `${v >= 0 ? '+' : '−'}${Math.abs(v)}`],
  ['hits', (d) => d.attack?.hits, (v) => `${v}`],
  ['block', (d) => d.block, (v) => `${v}`],
  ['Ward', (d) => d.ward, (v) => `${v}`],
  ['Bleed', (d) => d.bleed, (v) => `${v}`],
  ['Burn', (d) => d.burn, (v) => `${v}`],
  ['Expose', (d) => d.expose, (v) => `${v}`],
  ['Stagger', (d) => d.stagger, (v) => `${v}`],
  ['Focus', (d) => d.focus, (v) => `${v}`],
  ['Might', (d) => d.might, (v) => `${v}`],
  ['draw', (d) => d.draw, (v) => `${v}`],
  ['heal', (d) => d.heal, (v) => `${v}`],
  ['next turn block', (d) => d.later?.block, (v) => `${v}`],
  ['energy', (d) => d.cost, (v) => `${v}`],
]);

/**
 * What honing card `id` changes, as "Block 3 → 5 · attack +0 → +1", or null when
 * none of its numbers change (its words do: the caller says the honed text).
 */
export function honeDiff(id) {
  const now = battleCardDef(id);
  const honed = cardAs(id, true);
  if (!now || !honed) return null;
  const parts = [];
  for (const [label, get, fmt] of DIFF_FIELDS) {
    const a = get(now);
    const b = get(honed);
    if (a === b || (a === undefined && b === undefined)) continue;
    // A spell's bonus is its own power, not an attack bonus.
    if (label === 'attack' && now.attack?.spell) { parts.push(`Spell damage ${a ?? 0} → ${b ?? 0}`); continue; }
    const word = label[0].toUpperCase() + label.slice(1);
    parts.push(`${word} ${fmt(a ?? 0)} → ${fmt(b ?? 0)}`);
  }
  return parts.length ? parts.join(' · ') : null;
}

/** The Workshop projects (data/research.js) a material or sample goes into, by name. */
function usedFor(itemId) {
  return Object.values(PROJECTS).filter((p) => p.levels.some((l) => (l.items?.[itemId] ?? 0) > 0)).map((p) => p.name);
}

/**
 * One choice of a pick (systems/rewards.js) as a button:
 * `{ text, detail }`. `ctx` says what the player knows and carries:
 * `{ known(relicId) → bool, charges(cardId) → n, pouchFull: bool }`.
 */
export function choiceText(c, ctx) {
  if (c.items) {
    const ids = Object.keys(c.items);
    // What each thing in it does: +12 health, +3 attack. Materials and samples say what they are for,
    // and how many you would have.
    const plain = (id) => itemKind(id) === 'material' || itemKind(id) === 'sample';
    // (A weapon also says its Attack and its skill: they are what it changes in a fight.)
    // (The thing's name goes before what it does only when the bundle holds more than one thing: the title has said it.)
    const said = ids.filter((id) => !plain(id)).map((id) => `${ids.length > 1 ? `${itemNoun(id)} ` : ''}${effectText(id)}${weaponBar(id) ? ` · ${weaponBar(id).text}` : ''}`);
    for (const id of ids.filter(plain)) {
      const have = ctx.carried?.(id);
      const uses = usedFor(id);
      const bits = [have !== undefined ? `${cap(itemNoun(id, 2))} ${have} → ${have + c.items[id]}` : null, uses.length ? `for ${uses.slice(0, 2).join(', ')}` : null];
      if (bits.some(Boolean)) said.push(bits.filter(Boolean).join(' · '));
    }
    return { text: cap(bundleText(c.items)), detail: said.length ? cap(said.join(' · ')) : null };
  }
  if (c.card) {
    const def = battleCardDef(c.card);
    const uses = describeUses(ctx.charges(c.card));
    return { text: `${def?.name ?? idName(c.card)} · ${uses}`, detail: `${def?.about ?? ''}${ctx.pouchFull ? ' Your pouch is full: you choose what to leave for it.' : ''}`.trim() };
  }
  // A way further in (going deeper): what can be seen of the room from here, and the mark of what it holds.
  // (A tile's title is a heading: no full stop.)
  if (c.room) return { text: (EVENTS.byId[c.room]?.hint ?? 'A way on').replace(/\.$/, ''), detail: prizeText(c.room) };
  if (c.proofInsight) {
    const note = `${cardName(c.proofInsight)} is already proven.`;
    return { text: `+${MASTERY.proofInsight} insight`, note, detail: `${note} Keep your proof and bring the insight home.` };
  }
  if (c.technique) {
    const def = cardAs(c.technique, ctx.honed?.(c.technique));
    // (Its rarity is on its card and its tag's colour: the title says only its name and cost.)
    return { text: `${def?.name ?? idName(c.technique)} · ${def.cost} energy`, detail: def?.about ?? '' };
  }
  if (c.swap) {
    const def = cardAs(c.swap, ctx.honed?.(c.swap));
    return { text: `${def?.name ?? idName(c.swap)} for ${cardName(c.for)}`, detail: `${def?.about ?? ''} One ${cardName(c.for)} leaves your deck.`.trim() };
  }
  if (c.silver) return { text: `+${c.silver} silver`, detail: 'Straight into the ship’s bank.' };
  if (c.hone) {
    const now = battleCardDef(c.hone);
    // Only what changes, in numbers ("Block 5 → 8"); the card shows the rest. A mastered technique
    // keeps the hone: said first, since it is the one that lasts.
    const diff = honeDiff(c.hone) ?? `Honed: ${cardAs(c.hone, true).about}`;
    return { text: `Hone ${now?.name ?? idName(c.hone)}`, detail: `${ctx.mastered?.(c.hone) ? 'For this expedition: the Insight stone hones a mastered technique for good. ' : ''}${diff}` };
  }
  if (c.cut) {
    const def = cardAs(c.cut, ctx.honed?.(c.cut));
    // What it does to the deck, in numbers: its size, and the copies of this card.
    const size = ctx.deckSize?.();
    const copies = ctx.copies?.(c.cut);
    const detail = size !== undefined && copies !== undefined
      ? `Deck ${size} → ${size - 1} · ${def.name} ${copies} → ${copies - 1} ${copies - 1 === 1 ? 'copy' : 'copies'}`
      : `One copy leaves your deck. ${def.about}`;
    return { text: `Cut ${def?.name ?? idName(c.cut)}`, detail };
  }
  if (c.master) {
    const def = battleCardDef(c.master);
    const honed = !!ctx.honed?.(c.master);
    // A rank-up takes effect now. Keep the full card description in the accessible label.
    const rank = ctx.rank?.(c.master) ?? 0;
    if (rank >= 1) {
      const hone = rank === 1 && canHone(c.master);
      const note = hone ? 'Starts honed every expedition.' : 'Frees a place and counts twice toward disciplines.';
      return { text: `${cardName(c.master)} to rank ${rank === 1 ? 'II' : 'III'}`, note, detail: `${note} ${cardAs(c.master, honed || hone || rank >= 2).about}` };
    }
    // Proven techniques already take a place. Second nature takes none.
    const left = ctx.masteryLeft?.();
    const places = left !== undefined ? ` Mastery slots used ${MASTERY.most - left} → ${MASTERY.most - left + 1} of ${MASTERY.most}.` : '';
    const cost = MASTERY.cost[def?.rarity] ?? MASTERY.cost.common;
    return { text: `Prove ${cardName(c.master)}`, note: `Master later for ${cost} insight`, detail: `Master it at the Insight stone for ${cost} insight to choose your starting copies.${places}` };
  }
  const d = relicDef(c.relic);
  return { text: `Relic: ${d?.name ?? idName(c.relic)}`, detail: `${d.upside} Catch: ${catchText(c.relic, ctx.known(c.relic))}` };
}

/** A card's face (ui/cardFace.js) for a pick or the Pack: `kind` its frame, `charges` a charged card's uses. */
export function cardFaceOf(id, { honed = false, kind = null, charges = null } = {}) {
  const def = cardAs(id, honed);
  if (!def) return null;
  const art = def.attack?.spell ? 'spell' : def.attack ? 'attack' : def.heal ? 'heal' : def.block || def.ward || def.doubleBlock ? 'block'
    : def.dodge ? 'dodge' : def.might || def.focus ? 'power' : def.school === 'magic' ? 'spell' : 'trick'; // as battleText.js cardArt
  return { id, title: def.name, cost: def.cost, about: def.about, art, kind: kind ?? (def.kind === 'technique' ? 'technique' : 'gear'), honed, charges, school: def.school ?? null, rarity: def.rarity };
}

const RARITY_ORDER = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
/** A build's name on a technique's tag (data/battleCards.js BUILD_TAGS). */
const BUILD_WORD = Object.freeze({ bleed: 'Bleed', burn: 'Burn', expose: 'Expose', guard: 'Guard', flurry: 'Flurry', spell: 'Spells', control: 'Control', followUp: 'Follow-up' });
/** The rarest piece of gear in a bundle of items, or null if it holds none. */
export function bundleRarity(items) {
  const found = Object.keys(items ?? {}).map(rarityOf).filter(Boolean);
  return found.length ? found.sort((a, b) => RARITY_ORDER.indexOf(b) - RARITY_ORDER.indexOf(a))[0] : null;
}

/**
 * How a choice of a pick is shown, beside its text: `{ kind, tag, card, icon }`.
 * `kind`: 'supplies', 'gear', 'card', 'relic', 'room', 'technique', 'hone',
 * 'cut', 'master' or 'proofInsight'; `tag`: the word over it; `card`: the card's face when
 * the choice is a card (for a hone, the card as it would become), else null;
 * `icon` (not a card): its drawn picture (ui/iconArt.js; SVG markup in a
 * 100 × 100 box): the supplies, the rarest piece of gear, the relic, the room the way on leads to.
 * Gear and relics have `rarity`. A mastery choice has `rankUp`.
 */
export function choiceFace(c, ctx) {
  if (c.proofInsight) return { kind: 'proofInsight', tag: 'Proof kept', card: null, glyph: 'insight' };
  if (c.items) {
    // A choice with gear in it is shown as gear, in the rarity of its rarest piece, and with that piece's picture.
    const rarity = bundleRarity(c.items);
    if (rarity) {
      const piece = Object.keys(c.items).filter((id) => rarityOf(id)).sort((a, b) => RARITY_ORDER.indexOf(rarityOf(b)) - RARITY_ORDER.indexOf(rarityOf(a)))[0];
      return { kind: 'gear', tag: rarity === 'common' ? 'Gear' : `${cap(rarity)} gear`, card: null, rarity, icon: itemIcon(piece), image: iconImage(piece) };
    }
    const ids = Object.keys(c.items).filter((id) => itemIcon(id));
    return { kind: 'supplies', tag: 'Supplies', card: null, icon: bundleIcon(c.items), image: ids.length === 1 ? iconImage(ids[0]) : null };
  }
  if (c.card) return { kind: 'card', tag: 'Charged card', card: cardFaceOf(c.card, { kind: 'charged', charges: ctx.charges?.(c.card) ?? null }) };
  if (c.room) return { kind: 'room', tag: 'A way on', card: null, icon: roomIcon(c.room), image: roomImage(c.room) };
  if (c.technique) {
    // It fits what the deck is becoming: the build it shares most with the techniques you hold.
    const builds = ctx.builds?.() ?? {};
    const fit = cardTags(c.technique).filter((t) => builds[t] > 0).sort((a, b) => builds[b] - builds[a])[0];
    const tag = fit ? `Technique · ${BUILD_WORD[fit] ?? fit} ×${builds[fit]}` : 'Technique';
    return { kind: 'technique', tag, fit: fit ?? null, card: cardFaceOf(c.technique, { honed: !!ctx.honed?.(c.technique) }) };
  }
  if (c.swap) return { kind: 'technique', tag: `Swap · ${cardName(c.for)} leaves`, card: cardFaceOf(c.swap, { honed: !!ctx.honed?.(c.swap) }) };
  if (c.silver) return { kind: 'supplies', tag: 'Silver', card: null, icon: coinIcon };
  if (c.hone) return { kind: 'hone', tag: 'Hone', card: cardFaceOf(c.hone, { honed: true }) };
  if (c.cut) return { kind: 'cut', tag: 'Cut', card: cardFaceOf(c.cut, { honed: !!ctx.honed?.(c.cut) }) };
  if (c.master) {
    const rank = ctx.rank?.(c.master) ?? 0;
    const tag = rank ? `Rank up · ${rank === 1 ? 'I → II' : 'II → III'}` : 'Prove';
    return { kind: 'master', rankUp: rank > 0, tag, card: cardFaceOf(c.master, { honed: !!ctx.honed?.(c.master) || (rank > 0 && canHone(c.master)) }) };
  }
  return { kind: 'relic', tag: RELIC_LABEL, rarity: RELIC_RARITY, card: null, icon: relicIcon(c.relic), image: iconImage(c.relic) ?? iconImage('wardensSeal') };
}

/** A guard can offer proofs, ranks and insight for a technique already proven. */
function masteryPrompt(choices, ctx) {
  const prove = choices.some((c) => c.face.kind === 'master' && !c.face.rankUp);
  const rank = choices.some((c) => c.face.rankUp);
  const insight = choices.some((c) => c.face.kind === 'proofInsight');
  const left = ctx.masteryLeft?.();
  const summary = [
    left !== undefined ? `Mastery slots used · ${MASTERY.most - left}/${MASTERY.most}` : null,
    ctx.proven?.length ? `Already proven · ${ctx.proven.map(cardName).join(', ')}` : null,
  ].filter(Boolean);
  if (insight) return {
    title: prove || rank ? 'Choose a guard reward' : 'Already proven',
    text: 'Bring the insight home to spend it. Your proof is safe even if you fall.',
    summary,
  };
  if (!prove && !rank) return { title: 'Already proven', text: 'These cards are waiting at the Insight stone.', summary };
  return {
    title: prove ? (rank ? 'Prove or rank up' : 'Prove a technique') : 'Rank up a technique',
    text: prove ? POOL_TEXT.master : 'Upgrade a mastered technique for free. The new rank is permanent.',
    summary,
  };
}

/**
 * The pick in front of the player: `{ title, text, choices, skip }`, and `opening` when it is opened
 * with some ceremony (ui/lootOpening.js openingOf).
 * `choices`: `[{ index, key, text, detail, label, face }]` (`key` the number
 * key that takes it; `face`: `choiceFace`); `skip` the button that takes nothing.
 * `ask` (a trade): the question put before the choices are shown, `{ title, text, keep, open }`:
 * `keep` takes nothing, as `skip` does, and `open` brings the choices up.
 */
export function pickView(pick, ctx) {
  const choices = [];
  for (const [index, c] of pick.choices.entries()) {
    // Keep the original action index even if a pending offer went stale.
    if (c.master && ctx.proven?.includes(c.master)) continue;
    if (c.technique && ctx.canTake?.(c.technique) === false || c.swap && ctx.canTake?.(c.swap) === false) continue;
    const key = choices.length + 1;
    const t = choiceText(c, ctx);
    const id = c.technique ?? c.hone ?? c.cut;
    let status = id && (ctx.proven?.includes(id) ? 'Already proven' : ctx.mastered?.(id) ? 'Mastered' : null);
    if (c.technique && ctx.mastered?.(id) && ctx.heldCopies) {
      status = `Mastered · Copy ${ctx.heldCopies(id) + 1}/${MASTERY.maxCopies}`;
    }
    const label = [`${key}. ${t.text}`, status, c.technique && status ? 'Adds a copy for this expedition only' : null, t.detail].filter(Boolean).join('. ');
    choices.push({ index, key, text: t.text, detail: t.note ?? t.detail, label, status, face: choiceFace(c, ctx) });
  }
  if (pick.pool === 'master') {
    const skip = choices.length ? { text: 'Skip', label: 'Skip this mastery reward' } : { text: 'Continue', label: 'Continue' };
    return { ...masteryPrompt(choices, ctx), choices, skip };
  }
  // How it is opened (ui/lootOpening.js): a cache and a reliquary come sealed, and the best of a find comes in last.
  const opening = pick.trade ? null : openingOf(pick.pool, choices.map((c) => c.face));
  // The trade for a technique just taken (systems/sites.js): one of the cards you set out with can make way for it.
  if (pick.trade) {
    return {
      title: 'Cut which card?', text: TRADE_TEXT, choices,
      // Keeping everything is what most want: it is asked first, so a card is only ever cut on purpose.
      ask: {
        title: 'Added to your deck', text: TRADE_ASK,
        keep: { text: 'Keep every card', label: 'Keep every card and go on' },
        open: { text: 'Cut a card…', label: 'Choose a card to cut from your deck' },
      },
      skip: { text: 'Keep every card', label: 'Keep every card and go on' },
    };
  }
  return {
    title: pick.pool === 'rooms' ? 'Further in' : pick.pool === 'technique' ? 'Add a technique' : 'Choose one',
    text: pick.pool === 'technique' && !choices.length ? 'You already hold as many copies of these techniques as you can carry.'
      : pick.spoils ? SUPPLIES_TEXT : POOL_TEXT[pick.pool] ?? 'You can take one.',
    choices,
    ...(opening ? { opening } : {}),
    skip: pick.pool === 'rooms' ? { text: 'Leave', label: 'Leave this place' }
      : pick.pool === 'technique' ? { text: 'Take none · +2 health, +2 insight', label: 'Skip technique to recover 2 health and gain 2 insight' }
      : { text: 'Take nothing', label: 'Take nothing and go on' },
  };
}

/**
 * A charged card found with the pouch full (systems/pouch.js spareOffer), shown as a pick is
 * (`pickView`): the cards carried are the choices, taking one leaves it for the new card, and the
 * skip leaves the new one. `found` is the new card, shown over them: `{ tag, label, detail, card }`.
 */
export function swapView(spare, pouch) {
  const name = battleCardDef(spare.id)?.name ?? idName(spare.id);
  return {
    title: 'Your pouch is full',
    text: `Swap one of your cards for the ${name}, or leave it where it is.`,
    found: {
      tag: 'Found', label: `${name} · ${describeUses(spare.charges)}`, detail: battleCardDef(spare.id)?.about ?? '',
      card: cardFaceOf(spare.id, { kind: 'charged', charges: spare.charges }),
    },
    choices: pouch.map((c, index) => {
      const text = `${battleCardDef(c.id)?.name ?? idName(c.id)} · ${describeUses(c.charges)}`;
      const detail = battleCardDef(c.id)?.about ?? '';
      return {
        index, key: index + 1, text, detail, label: `${index + 1}. Swap ${text} for the ${name}. ${detail}`,
        face: { kind: 'card', tag: 'Swap out', card: cardFaceOf(c.id, { kind: 'charged', charges: c.charges }) },
      };
    }),
    skip: { text: `Leave the ${name}`, label: `Leave the ${name} and keep the cards you have` },
  };
}

/** What a pick taken did, as the outcome panel's lines (`rewardPicked.applied`). */
export function pickedLines(e) {
  if (!e.picked) {
    if (e.applied?.some((a) => a.kind === 'skipSpoils')) return ['You pause to catch your breath and note what worked.', ...appliedLines(e.applied)];
    return ['You take nothing.', ...appliedLines(e.applied)];
  }
  return appliedLines(e.applied).map((line, i) => (i === 0 && e.applied[0].kind === 'items' ? line.replace(/^Found: /, 'Taken: ') : line));
}
