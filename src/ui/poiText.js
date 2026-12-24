/**
 * Text for points of interest: readout notes, discovery and interaction
 * outcomes, the contextual buttons, and journal entries. Pure; unit tested,
 * and mirrored by the browser check (tools/browser/check-world.mjs).
 */
import { anomalyJournalText } from './anomalyText.js';
import { leadJournalText } from './leadText.js';
import { POI_TYPES } from '../data/pois.js';
import { MASTERY } from '../data/expeditionTuning.js';
import { WILDSONGS } from '../data/wildsongs.js';
import { describeBundle } from './itemText.js';
import { hexDistance, hexToPixel } from '../world/hex.js';
import { DIRECTION_ARROWS, DIRECTION_NAMES } from './gatherText.js';
import { cardPlural } from './craftText.js';
import { EVENTS } from '../data/events.js';
import { prizeOf } from '../systems/events.js';
import { BATTLE_MODIFIERS } from '../data/battleModifiers.js';
import { ENEMY_TYPES } from '../data/enemies.js';
import { countryDef } from '../data/countries.js';
import { theEnemy } from './enemyNames.js';
import { rankedName, THREAT_TEXT, pouchSaid } from './enemyText.js';
import { walkedText, walkedJournalText } from './interiorText.js';

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const lower = (s) => s[0].toLowerCase() + s.slice(1);
const cap = (s) => s[0].toUpperCase() + s.slice(1);

/** Short word for a type, used on buttons: "ruins", "camp", "chest", "shrine", "cave". */
export const TYPE_WORDS = Object.freeze({ ruins: 'ruins', camp: 'camp', chest: 'chest', shrine: 'shrine', cave: 'cave', waystone: 'waystone', anomaly: 'anomaly', pass: 'stair', lair: 'lair', lookout: 'tower' });

/** Nouns for counting uses left, by verb. */
const USE_NOUNS = { Search: ['search', 'searches'], Open: ['opening', 'openings'], Read: ['reading', 'readings'] };

/** "Fallen watchtower (ruins)"; just the name when it already says the type ("Abandoned camp"). */
export function poiName(type, name) {
  // W07: a travel event is named by its title alone (it has no site type).
  if (!POI_TYPES[type]) return name;
  const t = lower(POI_TYPES[type].name);
  return lower(name) === t ? name : `${name} (${t})`;
}

/** What is left: "not yet searched", "2 searches left", "opened". */
function stateText(s) {
  // W09: a waystone is never spent; what matters is whether it is attuned.
  if (s.def.effect === 'waystone') return s.attuned ? 'attuned' : 'not yet attuned';
  // The pass: held by its guardian, or open.
  if (s.def.effect === 'pass') return s.left > 0 ? 'held' : 'open';
  // Heartfall: a field's heart, by how its Heart is now.
  if (s.def.effect === 'anomaly') return s.left <= 0 ? 'its Heart is gone' : s.heart === 'blazing' ? 'its Heart blazes' : s.heart === 'lit' ? 'its Heart is lit' : 'its Heart sleeps';
  // A cave walked (systems/interior.js): how far in, as the journal has it.
  if (s.left <= 0 && s.walked) return `walked: ${walkedText(s.walked, s.poi.type === 'ruins' ? 'ruin' : 'cave')}`;
  if (s.left <= 0) return s.def.done;
  if (s.hall && !s.keeper && s.enters) return 'seal broken · ruins unexplored';
  // (A cave is gone into, not searched from its mouth.)
  if (s.enters) return 'not yet entered';
  if (s.poi.uses === 1) return `not yet ${s.def.done}`;
  const [one, many] = USE_NOUNS[s.def.verb] ?? ['use', 'uses'];
  return `${plural(s.left, one, many)} left`;
}

/**
 * What a site looks like from afar when it holds no event of its own
 * (W05; design §4): one line per type. A chest is never seen from afar.
 */
export const TYPE_HINTS = Object.freeze({
  ruins: 'Broken walls on the skyline.',
  camp: 'Smoke rises from a camp.',
  shrine: 'A pale stone.',
  cave: 'A dark mouth in the rock.',
  waystone: 'A tall stone against the sky.', // W09
  lair: 'A place nothing goes near.',
  lookout: 'A tower against the sky.',
  anomaly: 'A shimmer in the air.', // W11
  pass: 'A stair cut down into the cliff.',
});

/**
 * What a waystone's button does (W09; reach the pass): shown on its place card. Not yet attuned, a touch
 * attunes it and the expedition goes on; attuned, it is held, and a hold lived through ends the expedition.
 */
export const WAYSTONE_ATTUNE = 'Touch the stone to attune it: no fight, and the expedition goes on. Later expeditions can set out from it, and the insight you have earned is made safe from a fall';
export const WAYSTONE_HOLD = `Starting the hold keeps your insight safe from a fall. Survive to return with your pack, refill your pouch and take up to ${MASTERY.returnLimit} unmastered techniques on your next trip.`;

/** The pass, once its guardian has fallen. */
export const OPEN_STAIR = 'The steps wind down to the Drowned Reach.';

/** What each prize mark says (systems/events.js PRIZES). */
export const PRIZE_TEXT = Object.freeze({
  relic: 'a relic', gear: 'gear', deck: 'something for your deck', card: 'a charged card', supplies: 'supplies', materials: 'materials', knowledge: 'something to learn',
});

/**
 * The mark of what event `id` holds (systems/events.js prizeOf), in words:
 * "Holds a relic · a fight", "Holds supplies", "A fight", or null for a
 * place with neither. The best it can pay, not what a given choice will.
 */
export function prizeText(id) {
  const event = EVENTS.byId[id];
  if (!event) return null;
  const { prize, fight } = prizeOf(event, EVENTS.byId);
  if (!prize) return fight ? 'A fight' : null;
  return `Holds ${PRIZE_TEXT[prize]}${fight ? ' · a fight' : ''}`;
}

/** A visited camp's hearth has gone cold. */
export const COLD_HEARTH = 'A cold hearth.';

/**
 * A site's hint (W05): the line from its event (data/events.js `hint`),
 * true but incomplete, or its type's line (TYPE_HINTS), or null (a chest,
 * or a site spent: a used camp shows its cold hearth). `event` is the event
 * recorded for it, if any; `used` whether it has been used up; `familiar`
 * whether the player has opened enough sites of this kind to tell one
 * from another at a distance (systems/pois.js isFamiliar): until then the
 * event's own hint is withheld.
 */
export function siteHint(type, { event = null, used = false, familiar = true } = {}) {
  if (used) return type === 'camp' ? COLD_HEARTH : type === 'pass' ? OPEN_STAIR : null;
  // A kind of site not yet familiar shows only what any of its kind looks like from afar.
  const hint = familiar && event && Object.hasOwn(EVENTS.byId, event) ? EVENTS.byId[event].hint : null;
  return hint ?? TYPE_HINTS[type] ?? null;
}

/** The hint of a POI state (systems/pois.js poiState: `event`, `left`). */
const hintOf = (s) => siteHint(s.poi.type, { event: s.event ?? null, used: s.left <= 0, familiar: s.familiar !== false });

/**
 * "Fallen watchtower (ruins) · 2 searches left · A stair goes down into the
 * dark." (W05: with its hint, when it has one).
 * @param {{ poi: { type: string, name: string, uses: number }, def: object, left: number, event?: string | null }} s POI state (systems/pois.js)
 */
export const describePoi = (s) => [`${poiName(s.poi.type, s.poi.name)}`, guardText(s) ?? sealText(s), needsText(s), masteryText(s), stateText(s), hintOf(s)].filter(Boolean).join(' · ');

/** A keep whose keeper still stands (systems/pois.js `keeper`): "the Iron Keeper holds one of the stair’s seals here"; null for any other site. */
export const sealText = (s) => (s.keeper ? `the ${ENEMY_TYPES[s.keeper].name} holds one of the stair’s seals here` : null);

/** What a keep behind water or mountains asks for while the player lacks it (systems/pois.js `needs`), or null. */
const BARRED = { raft: 'on an island, needs the Raft', picks: 'shut in by mountains, needs the Climbing Picks' };
export const needsText = (s) => (s.needs ? BARRED[s.needs] : null);

/** What a keeper is, told wherever its keep is looked at. */
export const KEEPER_NOTE = 'Two of the three keepers must fall before the cliff stair can be gone down; the third makes its warden weaker.';

/** When all places are taken, a guard can still offer a rank. */
const masteryAction = (guard) => guard.rankOnly ? 'rank up a mastered technique' : 'prove a technique';
export const masteryText = (s) => (s.guard?.masters ? `beat it to ${masteryAction(s.guard)}` : null);

/** Who holds a site, and how the fight reads: "held by a Skeleton (a fair fight)"; null for a site nobody holds. */
/** How a held site's fight reads, with the pouch said beside a dangerous one: "dangerous · 3 charges in your pouch". */
const readsAs = (g) => [THREAT_TEXT[g.threat], pouchSaid(g.threat, g.pouch ?? null)].filter(Boolean).join(' · ');

export function guardText(s) {
  if (!s.guard) return null;
  const name = rankedName(s.guard.type, s.guard.elite);
  // A keeper of the stair's seals is the only one of its kind.
  if (ENEMY_TYPES[s.guard.type].keeper) return `held by the ${name}, keeper of one of the stair’s seals (${readsAs(s.guard)})`;
  // So is a country's lord, which goes by its own name.
  if (ENEMY_TYPES[s.guard.type].lord) return `held by ${name.replace(/^The /, 'the ')} (${readsAs(s.guard)})`;
  return `held by ${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${name} (${readsAs(s.guard)})`;
}

/** The place card's short form of who holds a site: "Adder · a fair fight"; null for a site nobody holds. */
export function guardShort(s) {
  if (!s.guard) return null;
  return `${cap(rankedName(s.guard.type, s.guard.elite))} · ${THREAT_TEXT[s.guard.threat]}`;
}

/** The mastery tag on a held site's card, and what it opens to. */
export const MASTERY_TAG = { text: 'Prove a technique', about: 'Beat the guard to prove a card from your deck. Even if you fall, you can master it at the Sanctuary’s Insight stone. Guards in the Mid Wilds and beyond can hone mastered cards. Only Deep Frontier guards grant second nature.' };
const RANK_TAG = { text: 'Rank up a technique', about: 'All mastery places are taken. Beat the guard to upgrade a mastered technique for free.' };

/** Suffix for a readout about a hex: "" or " · <poi>". */
export const poiNote = (s) => (s ? ` · ${describePoi(s)}` : '');

/** Compass direction from `from` to `to` as a DIRECTIONS index (screen sectors, pointy-top). */
export function compassIndex(from, to) {
  const a = hexToPixel(from, 1);
  const b = hexToPixel(to, 1);
  const deg = (Math.atan2(-(b.y - a.y), b.x - a.x) * 180) / Math.PI; // screen y points down
  return ((Math.round(deg / 60) % 6) + 6) % 6;
}

/** "3 hexes north-east", "1 hex west", or "here". */
export function bearing(from, to) {
  const d = hexDistance(from, to);
  if (d === 0) return 'here';
  return `${plural(d, 'hex', 'hexes')} ${DIRECTION_NAMES[compassIndex(from, to)]}`;
}

/** "3 stone, 1 herbs, 1 healing potion" in item order. */
export const describeFound = (found) => describeBundle(found);

/**
 * Readout for a `discovered` event: "Discovered Fallen watchtower (ruins) ·
 * 3 hexes north-east"; a site sighted from afar (W05): "Sighted …", and
 * either way its hint, when it has one.
 */
export function describeDiscovered(e) {
  const hint = siteHint(e.poi, { event: e.event ?? null, familiar: e.familiar !== false });
  // The pass is known from the first day (systems/pois.js knowPass).
  // So are the keeps of the keepers of its seals (`knowKeeps`).
  const how = e.keep ? 'One of the stair’s seals is kept at' : e.lord ? 'A lord’s lair is marked on your map:' : e.known ? 'The old road ends at' : e.sighted ? 'Sighted' : 'Discovered';
  return [`${how} ${poiName(e.poi, e.name)}`, bearing(e.from, e.at), e.keep ? `Held by the ${ENEMY_TYPES[e.keep].name}` : e.lord ? `Held by ${ENEMY_TYPES[e.lord].name.replace(/^The /, 'the ')}` : null, needsText(e), hint].filter(Boolean).join(' · ');
}

/**
 * Readout for a sighted site the ground to which is not on the map yet
 * (W05): "Sighted Broken chapel (ruins) · A stair goes down into the dark."
 * then the way towards it (or why there is none).
 */
export function describeSightedSite(s, way) {
  return [`Sighted ${poiName(s.poi.type, s.poi.name)}`, sealText(s), needsText(s), hintOf(s), way].filter(Boolean).join(' · ');
}

/** Readout for an `interacted` event. */
export function describeInteracted(e) {
  const def = POI_TYPES[e.poi];
  const verbed = cap(def.done);
  const name = poiName(e.poi, e.name);
  // W09: touching a waystone; the attuning or the hold is told by the events that follow.
  if (e.hold || e.attune) return '';
  // The pass: its scene is opened, and nothing is spent.
  if (e.held || e.poi === 'pass') return `${name}: ${EVENTS.byId[e.event]?.title ?? 'the way is held'}`;
  // W03: a site with an event opens its scene; what it gives is told by the scene (W08: shrines too).
  if (e.event) return `${verbed} ${name}: ${EVENTS.byId[e.event]?.title ?? 'something happened here'}`;
  if (def.effect === 'reveal') {
    const what = e.revealed > 0
      ? `the land around is revealed (${plural(e.revealed, 'hex', 'hexes')} mapped)`
      : 'the land around is already on your map';
    return `${verbed} ${name}: ${what}`;
  }
  const rest = e.left > 0 ? ` · ${plural(e.left, ...(USE_NOUNS[def.verb] ?? ['use', 'uses']))} left` : '';
  const found = describeFound(e.found);
  if (found) return `${verbed} ${name}: found ${found}${rest}`;
  // G12: a card or a blueprint is told by the event that follows; a blueprint with nothing left to learn gives nothing.
  if (e.card || e.blueprint) return `${verbed} ${name}${rest}`;
  return `${verbed} ${name}: found nothing${rest}`;
}

/**
 * Readout for a `sealBroken` event (systems/battleFlow.js): a keeper has fallen, and how the stair stands now:
 * "The Iron Keeper has fallen, and its seal is broken: 1 of 3. One more and the cliff stair can be gone down."
 */
export function describeSealBroken(e) {
  const left = e.needed - e.won;
  const then = left > 0 ? `${left === 1 ? 'One more' : `${left} more`} and the cliff stair can be gone down`
    : e.won >= e.of ? (e.of > e.needed ? 'Every seal is broken: the Stair-warden will come to the fight already failing' : 'The cliff stair can be gone down now')
      : e.won === e.needed ? 'The cliff stair can be gone down now. The last keeper still stands: beat it and the Stair-warden is weaker'
        : 'The cliff stair can be gone down';
  return `The ${ENEMY_TYPES[e.enemy].name} has fallen, and its seal is broken: ${e.won} of ${e.of}. ${then}.${unsealedText(e.opened)}`;
}

/** " The seals no longer hold the Emberwood and the Drownmoor." for the countries a broken seal opens (systems/keepers.js openedBy), or "". */
export function unsealedText(opened = []) {
  const names = opened.map((id) => countryDef(id)?.name.replace(/^The /, 'the ') ?? id);
  if (!names.length) return '';
  const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
  return ` The seals no longer hold ${list}.`;
}

/** Readout for a `guardianFailing` event (systems/sites.js): every seal broken, the warden starts its fight hurt. */
export const describeGuardianFailing = (e) => `Every seal is broken: the ${ENEMY_TYPES[e.enemy].name} comes to the fight already failing (${e.health} of ${e.maxHealth} health)`;

/** Readout for a `passOpened` event: the guardian has fallen, and the way down is open for good. */
export const describePassOpened = (e) => `${poiName(e.poi, e.name)} is open: its warden has fallen, and the way down is clear`;

/** Why an interaction was refused (no turn passes). */
export function describeInteractRefused(reason, label) {
  switch (reason) {
    case 'tooFar': return `${label} · too far: stand on it or next to it`;
    case 'spent': return `${label} · nothing more to find here`;
    case 'noPoi': return `${label} · nothing to search here`;
    case 'unexplored': return `${label} · not on your map yet`;
    default: return `${label} · cannot do that (${reason})`;
  }
}

/** Button text and accessible name for one option (systems/pois.js interactOptions). */
export function interactButton(o) {
  const where = o.direction === null ? 'here' : DIRECTION_ARROWS[o.direction];
  const whereLong = o.direction === null ? 'here' : `to the ${DIRECTION_NAMES[o.direction]}`;
  if (o.def.effect === 'pass' && o.held) {
    return { text: 'Approach stair', where, label: `Approach ${o.poi.name} ${whereLong}. Watch the Warden before choosing to descend` };
  }
  if (o.def.effect === 'pass') return { text: 'Descend stair', where, label: `Descend the staircase ${whereLong}` };
  if (o.keeper && o.guard) {
    return {
      text: 'Approach gate', where,
      label: `Approach ${o.poi.name} ${whereLong}. Look inside before fighting the ${ENEMY_TYPES[o.keeper].name} (${THREAT_TEXT[o.guard.threat]})`,
    };
  }
  // A held site: the button starts the fight with its guard.
  if (o.guard) {
    const foe = ENEMY_TYPES[o.guard.type];
    return {
      text: `Fight ${foe.lord ? theEnemy(o.guard.type) : lower(foe.name)}`,
      where,
      label: `Fight ${theEnemy(o.guard.type)} that holds ${o.poi.name} ${whereLong} (${THREAT_TEXT[o.guard.threat]})${o.guard.masters ? ` to ${masteryAction(o.guard)}` : ''}`,
    };
  }
  // W09: a waystone is attuned by a touch, and after that held to go home.
  if (o.def.effect === 'waystone') {
    return o.attuned
      ? { text: 'Hold waystone', where, label: `Hold ${o.poi.name} ${whereLong} (attuned): hold it to go home, ending this expedition` }
      : { text: 'Attune waystone', where, label: `Attune ${o.poi.name} ${whereLong}: no fight, the expedition goes on, and later ones can set out from it` };
  }
  // A cave or a ruin is walked into (systems/interior.js): nothing of it is used until a chamber inside is opened.
  const verb = o.enters ? 'Enter' : o.def.verb;
  return {
    text: `${verb} ${TYPE_WORDS[o.poi.type]}`,
    where,
    label: `${verb} ${o.poi.name} ${whereLong} (${stateText(o)})`,
  };
}

/**
 * The place card (ui/hud.js): what the HUD shows of the site in reach, above its one main button.
 * `{ kicker, title, lines: [{ kind: 'guard' | 'terms' | 'mastery' | 'state' | 'hold' | 'hint' | 'prize', text, about? }], threat }`: the kind of
 * place and where it is ("Ruins · to the east"), its name, then who holds it and how the fight reads
 * ("Adder · a fair fight"), what is left of it, for a waystone what its button does (attune or hold), and its hint.
 * A line with `about` is a tag: its name on the card, its rules on a hover, a tap or focus. A held site's
 * terms of battle and what beating it is worth are tags, and it shows no hint:
 * the card says what the fight is, and the rest is a tap away. `threat` (systems/threat.js) is the guard's
 * reading, or null for a site nobody holds.
 */
export function placeCard(o) {
  const where = o.direction === null || o.direction === undefined ? 'here' : `to the ${DIRECTION_NAMES[o.direction]}`;
  const guard = guardShort(o);
  const lines = [];
  if (guard) {
    lines.push({ kind: 'guard', text: guard });
    // What the place does to the fight (data/battleModifiers.js).
    for (const id of o.guard.terms ?? []) lines.push({ kind: 'terms', text: BATTLE_MODIFIERS[id].name, about: BATTLE_MODIFIERS[id].about });
    if (o.guard.masters) lines.push({ kind: 'mastery', ...(o.guard.rankOnly ? RANK_TAG : MASTERY_TAG) });
    if (o.guard.proofInsight) lines.push({ kind: 'mastery', text: `+${o.guard.proofInsight} insight option`, about: 'You carry a technique you’ve already proven. You can take insight as your guard reward and keep the proof.' });
  // (A held site's own state waits until it is yours to use.)
  } else lines.push({ kind: 'state', text: cap(stateText(o)) });
  // W09: what the stone's button does: attune it (the expedition goes on), or hold it (won, the expedition ends).
  if (!guard && o.def.effect === 'waystone') lines.push({ kind: 'hold', text: o.attuned ? WAYSTONE_HOLD : WAYSTONE_ATTUNE });
  const hint = guard ? null : hintOf(o);
  if (hint) lines.push({ kind: 'hint', text: hint });
  // The mark of what it holds (ui/eventText.js prizeText), once its kind is familiar enough to read, and while it is unspent.
  const prize = o.familiar !== false && o.event && o.left > 0 ? prizeText(o.event) : null;
  if (prize) lines.push({ kind: 'prize', text: prize });
  return { kicker: `${o.def.name} · ${where}`, title: o.poi.name, lines, threat: o.guard?.threat ?? null };
}

/** "Turn 13" for a journal entry's turn (W06: days and day parts are gone). */
export const journalWhen = (turn) => `Turn ${turn}`;

/** A journal entry's line (no bearing: the journal is read from anywhere; where its place lies is the panel's to say). */
export function journalText(e) {
  if (e.type === 'songHeard') return `Heard ${e.name} · marked in the Atlas`;
  if (e.type === 'wonderAnswered') return `${e.name} · ${e.gained ? (WILDSONGS[e.country]?.song ?? 'Wildsong') + (e.rank === 2 ? ' II' : '') + ' · ' : ''}shelter from the Wakestorm`;
  if (e.type === 'anomalyStudied') return anomalyJournalText(e); // W11
  const lead = leadJournalText(e); // W12
  if (lead !== null) return lead;
  if (e.type === 'interacted' && e.attune) return `Attuned ${poiName(e.poi, e.name)}`;
  if (e.type === 'passOpened') return `Opened ${poiName(e.poi, e.name)}: its warden has fallen`;
  if (e.type === 'interiorWalked') return walkedJournalText(e, poiName(e.poi, e.name));
  if (e.type === 'discovered') return `${e.known ? 'Known from the first day:' : e.sighted ? 'Sighted' : 'Discovered'} ${poiName(e.poi, e.name)}${e.keep ? `, where the ${ENEMY_TYPES[e.keep].name} keeps one of the stair’s seals` : ''}`;
  if (e.type === 'blueprintLearned') return `Learned to make ${cardPlural(e.blueprint)} at ${poiName(e.poi, e.name)}`;
  return describeInteracted(e);
}

/** Journal dialog summary: "3 places discovered · 1 explored". */
export function describeJournalSummary(entries) {
  const found = new Set();
  const used = new Set();
  for (const e of entries) {
    if (e.type === 'discovered' || e.type === 'songHeard') found.add(`${e.at.q},${e.at.r}`);
    else if (e.type === 'interacted' || e.type === 'wonderAnswered') used.add(`${e.at.q},${e.at.r}`);
  }
  if (found.size === 0) return 'Nothing recorded yet. Explore to discover places.';
  return `${plural(found.size, 'place', 'places')} discovered · ${used.size} explored`;
}
