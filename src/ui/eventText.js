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
import { itemNoun, describeBundle, effectText } from './itemText.js';
import { battleCardDef, cardAs, canHone } from '../data/battleCards.js';
import { ENEMY_TYPES } from '../data/enemies.js';
import { relicDef } from '../data/relics.js';
import { loreDef } from '../data/lore.js';
import { toolDef } from '../data/research.js';
import { describeUses } from './pouchText.js';
import { itemDef, rarityOf } from '../data/items.js';
import { itemIcon, bundleIcon, relicIcon, roomIcon } from './iconArt.js';
import { catchText } from './relicText.js';
import { glyphDef } from '../data/glyphs.js';
import { EVENTS } from '../data/events.js';
import { prizeText } from './poiText.js';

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
  if (option.requires) return 'tool';
  const outcomes = option.outcomes ?? [];
  if (outcomes.length && outcomes.every((o) => (o.effects ?? []).some((e) => 'battle' in e))) return 'fight';
  if (outcomes.length && outcomes.every((o) => (o.effects ?? []).every((e) => 'settle' in e))) return 'leave';
  return option.risk ? 'risk' : 'act';
}

/** The scene: `{ title, text, options }` (options from optionButtons, each with its `nature`: optionNature). */
export function sceneView(event, options) {
  return {
    title: event.title,
    text: event.text,
    options: optionButtons(options).map((b) => ({ ...b, nature: optionNature(event.options[b.index] ?? {}, b.enabled) })),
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
    case 'reveal': return 'The land around is mapped';
    case 'pass': return 'The way is opened';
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
  else if (pick === 'master') next = { text: 'Master a technique', label: 'Master a technique: one in your deck, kept for good' };
  else if (pick) next = { text: 'Choose a find', label: 'Choose a find: pick one of what you found' };
  else if (result.chain) next = { text: 'Go on', label: 'Go on: the scene continues' };
  return { text: result.text ?? QUIET_OUTCOME, lines: said, next };
}

const cardName = (id) => battleCardDef(id)?.name ?? idName(id);
const cardLine = (a) => `Card: ${cardName(a.card)}${a.left ? ' (left behind: your pouch is full)' : ''}`;
const blueprintLine = (id) => (id ? `Blueprint: ${cardName(id)}` : 'A blueprint, but there is nothing left here you don’t know');
const relicName = (id) => relicDef(id)?.name ?? idName(id);
const relicLine = (a) => {
  if (a.slotted === null) return `The ${relicName(a.relic)}, but you carry one already`;
  return `Relic: ${relicName(a.relic)}${a.slotted ? ' (slotted)' : ' (carried: both slots are taken)'}`;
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
    case 'hone': return `${cardName(a.card)} is honed${a.kept ? ', for good (you have mastered it)' : ''}: ${cardAs(a.card, true)?.about ?? ''}`;
    case 'cut': return `You put ${cardName(a.card)} out of your deck`;
    case 'master':
      // Mastery ranks (systems/deck.js): II is honed for good, III second nature.
      if (a.rank === 2) return `${cardName(a.card)} rises to rank II: it starts honed on every expedition from now on`;
      if (a.rank === 3) return `${cardName(a.card)} rises to rank III, second nature: it no longer takes a place among your mastered techniques, and counts twice towards its disciplines`;
      return `${cardName(a.card)} is mastered: it starts in your deck${a.honed ? ', honed,' : ''} on every expedition from now on`;
    case 'relic': return relicLine(a);
    case 'reveal': return a.mapped > 0 ? `The land around is mapped (${a.mapped} ${a.mapped === 1 ? 'hex' : 'hexes'})` : 'The land around is already on your map';
    case 'spawn': return a.at ? describeEffect({ spawn: a.enemy }) : null;
    case 'battle': return a.enemies.length ? describeEffect({ battle: { enemies: a.enemies } }) : null;
    case 'lead': case 'lore': return describeLeadApplied(a); // W12
    case 'pass': return 'The stair is open, for good';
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
        : e.applied?.some((a) => a.kind === 'skipSpoils') ? 'You catch your breath' : 'You take nothing',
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
  satchel: 'Inside, a few things worth carrying. You can take one.',
  cache: 'A cache, packed by someone who meant to come back. You can take one thing.',
  reliquary: 'Old things, set aside with care. You can take one.',
  materials: 'Good materials, more than you can carry. You can take one bundle.',
  rooms: 'The place goes on. Going further in wakes the land a little more, and what lies deeper is better kept. Choose a way, or leave.',
  technique: 'The fight taught you something. Take one technique into your deck for this expedition, or none.',
  hone: 'Time and quiet to work on what you know. Hone one card: every copy of it plays better for this expedition. A technique you have mastered keeps its hone for good.',
  cut: 'A lighter deck draws what matters more often. Put one card out of your deck for this expedition, or none.',
  master: 'Master one technique in your deck: it starts in your deck on every expedition from now on. Or raise one you have mastered a rank.',
});

/** What the trade says above its choices (a `cut` pick with `trade`). */
export const TRADE_TEXT = 'The technique is yours. One of the cards you set out with can make way for it, so your deck changes instead of only growing. Put one out of your deck for this expedition, or keep them all.';
/** What a lone beast's spoils say above their choices (a `satchel` pick with `spoils`). */
export const SUPPLIES_TEXT = 'A small fight pays in small things. You can take one. Packs, guards and the dangerous ones teach you something.';

/**
 * One choice of a pick (systems/rewards.js) as a button:
 * `{ text, detail }`. `ctx` says what the player knows and carries:
 * `{ known(relicId) → bool, charges(cardId) → n, pouchFull: bool }`.
 */
export function choiceText(c, ctx) {
  if (c.items) {
    const ids = Object.keys(c.items);
    // What each thing in it does: +12 health, +3 attack; materials say nothing.
    const said = ids.filter((id) => itemKind(id) !== 'material').map((id) => `${itemNoun(id)} ${effectText(id)}`);
    return { text: cap(bundleText(c.items)), detail: said.length ? cap(said.join(' · ')) : null };
  }
  if (c.card) {
    const def = battleCardDef(c.card);
    const uses = describeUses(ctx.charges(c.card));
    return { text: `${def?.name ?? idName(c.card)} · ${uses}`, detail: `${def?.about ?? ''}${ctx.pouchFull ? ' Your pouch is full: you would leave it.' : ''}`.trim() };
  }
  // A way further in (going deeper): what can be seen of the room from here, and the mark of what it holds.
  if (c.room) return { text: EVENTS.byId[c.room]?.hint ?? 'A way on.', detail: prizeText(c.room) };
  if (c.technique) {
    const def = cardAs(c.technique, ctx.honed?.(c.technique));
    return { text: `${def?.name ?? idName(c.technique)} · ${def.rarity === 'common' ? '' : `${def.rarity} · `}${def.cost} energy`, detail: def?.about ?? '' };
  }
  if (c.hone) {
    const now = battleCardDef(c.hone);
    // A mastered technique keeps the hone: said first, since it is the one that lasts.
    return { text: `Hone ${now?.name ?? idName(c.hone)}`, detail: `${ctx.mastered?.(c.hone) ? 'Mastered: it stays honed for good. ' : ''}Now: ${now.about} Honed: ${cardAs(c.hone, true).about}` };
  }
  if (c.cut) {
    const def = cardAs(c.cut, ctx.honed?.(c.cut));
    return { text: `Cut ${def?.name ?? idName(c.cut)}`, detail: `One copy leaves your deck. ${def.about}` };
  }
  if (c.master) {
    const def = battleCardDef(c.master);
    const honed = !!ctx.honed?.(c.master);
    // One already mastered is ranked up (systems/deck.js): II honed for good, III second nature.
    const rank = ctx.rank?.(c.master) ?? 0;
    if (rank >= 1) {
      const next = rank + 1 === 2 && canHone(c.master) ? 2 : 3;
      return next === 2
        ? { text: `${def?.name ?? idName(c.master)} to rank II`, detail: `It starts honed on every expedition. ${cardAs(c.master, true).about}` }
        : { text: `${def?.name ?? idName(c.master)} to rank III`, detail: `Second nature: it no longer takes a place among your mastered techniques, and counts twice towards its disciplines. ${cardAs(c.master, honed || rank >= 2).about}` };
    }
    return { text: `Master ${def?.name ?? idName(c.master)}${honed ? '+' : ''}`, detail: `It starts in your deck${honed ? ', honed,' : ''} on every expedition. ${cardAs(c.master, honed).about}` };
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
/** The rarest piece of gear in a bundle of items, or null if it holds none. */
export function bundleRarity(items) {
  const found = Object.keys(items ?? {}).map(rarityOf).filter(Boolean);
  return found.length ? found.sort((a, b) => RARITY_ORDER.indexOf(b) - RARITY_ORDER.indexOf(a))[0] : null;
}

/**
 * How a choice of a pick is shown, beside its text: `{ kind, tag, card, icon }`.
 * `kind`: 'supplies', 'gear', 'card', 'relic', 'room', 'technique', 'hone',
 * 'cut' or 'master'; `tag`: the word over it; `card`: the card's face when
 * the choice is a card (for a hone, the card as it would become), else null;
 * `icon` (not a card): its drawn picture (ui/iconArt.js; SVG markup in a
 * 100 × 100 box): the supplies, the rarest piece of gear, the relic, the room the way on leads to.
 * Gear also has `rarity`; a mastery choice `rankUp` (its words say more than its card).
 */
export function choiceFace(c, ctx) {
  if (c.items) {
    // A choice with gear in it is shown as gear, in the rarity of its rarest piece, and with that piece's picture.
    const rarity = bundleRarity(c.items);
    if (rarity) {
      const piece = Object.keys(c.items).filter((id) => rarityOf(id)).sort((a, b) => RARITY_ORDER.indexOf(rarityOf(b)) - RARITY_ORDER.indexOf(rarityOf(a)))[0];
      return { kind: 'gear', tag: rarity === 'common' ? 'Gear' : `${cap(rarity)} gear`, card: null, rarity, icon: itemIcon(piece) };
    }
    return { kind: 'supplies', tag: 'Supplies', card: null, icon: bundleIcon(c.items) };
  }
  if (c.card) return { kind: 'card', tag: 'Charged card', card: cardFaceOf(c.card, { kind: 'charged', charges: ctx.charges?.(c.card) ?? null }) };
  if (c.room) return { kind: 'room', tag: 'A way on', card: null, icon: roomIcon(c.room) };
  if (c.technique) return { kind: 'technique', tag: 'Technique', card: cardFaceOf(c.technique, { honed: !!ctx.honed?.(c.technique) }) };
  if (c.hone) return { kind: 'hone', tag: ctx.mastered?.(c.hone) ? 'Hone for good' : 'Hone', card: cardFaceOf(c.hone, { honed: true }) };
  if (c.cut) return { kind: 'cut', tag: 'Cut', card: cardFaceOf(c.cut, { honed: !!ctx.honed?.(c.cut) }) };
  if (c.master) return { kind: 'master', rankUp: (ctx.rank?.(c.master) ?? 0) >= 1, tag: (ctx.rank?.(c.master) ?? 0) >= 1 ? 'Rank up' : 'Master', card: cardFaceOf(c.master, { honed: !!ctx.honed?.(c.master) || (ctx.rank?.(c.master) ?? 0) >= 1 }) };
  return { kind: 'relic', tag: 'Relic', card: null, icon: relicIcon(c.relic) };
}

/**
 * The pick in front of the player: `{ title, text, choices, skip }`.
 * `choices`: `[{ index, key, text, detail, label, face }]` (`key` the number
 * key that takes it; `face`: `choiceFace`); `skip` the button that takes nothing.
 */
export function pickView(pick, ctx) {
  const choices = pick.choices.map((c, index) => {
    const t = choiceText(c, ctx);
    return {
      index, key: index + 1, text: t.text, detail: t.detail, label: [`${index + 1}. ${t.text}`, t.detail].filter(Boolean).join('. '),
      face: choiceFace(c, ctx),
    };
  });
  // The trade for a technique just taken (systems/sites.js): one of the cards you set out with can make way for it.
  if (pick.trade) {
    return {
      title: 'Make room', text: TRADE_TEXT, choices,
      skip: { text: 'Keep them all', label: 'Keep every card and go on' },
    };
  }
  return {
    title: pick.pool === 'rooms' ? 'Further in' : pick.pool === 'master' ? 'Master a technique' : 'Choose one',
    text: pick.spoils ? SUPPLIES_TEXT : POOL_TEXT[pick.pool] ?? 'You can take one.',
    choices,
    skip: pick.pool === 'rooms' ? { text: 'Leave', label: 'Leave this place' }
      : pick.pool === 'technique' ? { text: 'Skip (+2 HP, +2 insight)', label: 'Skip technique to recover 2 health and gain 2 insight' }
      : { text: 'Take nothing', label: 'Take nothing and go on' },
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
